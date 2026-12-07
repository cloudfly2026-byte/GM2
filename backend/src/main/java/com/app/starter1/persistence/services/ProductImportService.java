package com.app.starter1.persistence.services;

import com.app.starter1.dto.ProductImportRequest;
import com.app.starter1.dto.ProductImportResponse;
import com.app.starter1.dto.ProductImportRowRequest;
import com.app.starter1.dto.ProductImportRowResult;
import com.app.starter1.persistence.entity.*;
import com.app.starter1.persistence.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class ProductImportService {

    public static final int MAX_ROWS = 1000;

    private static final DateTimeFormatter ISO_STRICT = DateTimeFormatter.ofPattern("uuuu-MM-dd")
            .withResolverStyle(ResolverStyle.STRICT);
    private static final DateTimeFormatter DMY_STRICT = DateTimeFormatter.ofPattern("dd/MM/uuuu")
            .withResolverStyle(ResolverStyle.STRICT);

    private static final Set<String> IGNORED_IDENTIFIERS = Set.of(
            "", "0", "no aplica", "no registra", "n/a", "na", "nt", "s/n", "sn", "-", "sin serie", "sin placa"
    );

    private final ProductRepository productRepository;
    private final CustomerRepository customerRepository;
    private final ContratoRepository contratoRepository;
    private final TypeDeviceRepository typeDeviceRepository;
    private final UserRepository userRepository;
    private final ProductService productService;

    private final Map<String, ProductImportResponse> idempotencyCache = new ConcurrentHashMap<>();

    @Autowired
    public ProductImportService(
            ProductRepository productRepository,
            CustomerRepository customerRepository,
            ContratoRepository contratoRepository,
            TypeDeviceRepository typeDeviceRepository,
            UserRepository userRepository,
            ProductService productService
    ) {
        this.productRepository = productRepository;
        this.customerRepository = customerRepository;
        this.contratoRepository = contratoRepository;
        this.typeDeviceRepository = typeDeviceRepository;
        this.userRepository = userRepository;
        this.productService = productService;
    }

    public ProductImportResponse validate(ProductImportRequest request, String username) {
        return process(request, username, true);
    }

    public ProductImportResponse commit(ProductImportRequest request, String username) {
        String key = request != null && isNotBlank(request.getIdempotencyKey())
                ? username + ":" + request.getIdempotencyKey().trim()
                : null;

        if (key != null && idempotencyCache.containsKey(key)) {
            ProductImportResponse cached = idempotencyCache.get(key);
            return ProductImportResponse.builder()
                    .idempotencyKey(cached.getIdempotencyKey())
                    .dryRun(false)
                    .replayed(true)
                    .totalRows(cached.getTotalRows())
                    .validCount(cached.getValidCount())
                    .updateCount(cached.getUpdateCount())
                    .unchangedCount(cached.getUnchangedCount())
                    .errorCount(cached.getErrorCount())
                    .excludedCount(cached.getExcludedCount())
                    .createdCount(cached.getCreatedCount())
                    .updatedCount(cached.getUpdatedCount())
                    .failedCount(cached.getFailedCount())
                    .rows(cached.getRows())
                    .build();
        }

        ProductImportResponse response = process(request, username, false);

        if (key != null) {
            if (idempotencyCache.size() > 500) {
                idempotencyCache.clear();
            }
            idempotencyCache.put(key, response);
        }

        return response;
    }

    private ProductImportResponse process(ProductImportRequest request, String username, boolean dryRun) {
        if (request == null || request.getRows() == null) {
            throw new IllegalArgumentException("La solicitud de importación no contiene filas.");
        }
        if (request.getRows().size() > MAX_ROWS) {
            throw new IllegalArgumentException("El archivo excede el máximo permitido de " + MAX_ROWS + " filas.");
        }

        UserEntity actingUser = userRepository.findUserEntityByUsername(username)
                .orElseThrow(() -> new IllegalArgumentException("Usuario autenticado no encontrado."));

        boolean canChooseAnyCustomer = hasRole(actingUser, RoleEnum.SUPERADMIN)
                || hasRole(actingUser, RoleEnum.BIOMEDICAL);
        Long ownCustomerId = actingUser.getCustomer() != null ? actingUser.getCustomer().getId() : null;

        List<Customer> allCustomers = customerRepository.findAll();
        Map<Long, Customer> customerById = new HashMap<>();
        Map<String, Customer> customerByName = new HashMap<>();
        for (Customer c : allCustomers) {
            if (c.getId() != null) customerById.put(c.getId(), c);
            if (c.getName() != null) customerByName.put(normalize(c.getName()), c);
        }

        List<TypeDevice> allTypes = typeDeviceRepository.findAll();
        Map<Long, TypeDevice> typeById = new HashMap<>();
        Map<String, TypeDevice> typeByName = new HashMap<>();
        for (TypeDevice t : allTypes) {
            if (t.getId() != null) typeById.put(t.getId(), t);
            if (t.getTypeDevice() != null) typeByName.put(normalize(t.getTypeDevice()), t);
        }

        Map<Long, Boolean> hasContratoCache = new HashMap<>();
        Map<Long, Map<String, Product>> dbSerialMapByCustomer = new HashMap<>();
        Map<Long, Map<String, Product>> dbPlateMapByCustomer = new HashMap<>();
        Map<String, Integer> batchSerialSeen = new HashMap<>();
        Map<String, Integer> batchPlateSeen = new HashMap<>();

        List<ProductImportRowResult> results = new ArrayList<>();
        int validCount = 0;
        int updateCount = 0;
        int unchangedCount = 0;
        int errorCount = 0;
        int excludedCount = 0;
        int createdCount = 0;
        int updatedCount = 0;
        int failedCount = 0;

        int index = 0;
        for (ProductImportRowRequest row : request.getRows()) {
            index++;
            int rowNumber = row.getRowNumber() != null ? row.getRowNumber() : index;

            if (row.isExcluded()) {
                excludedCount++;
                results.add(ProductImportRowResult.builder()
                        .rowNumber(rowNumber)
                        .status("EXCLUDED")
                        .action("SKIP")
                        .build());
                continue;
            }

            Map<String, String> errors = new LinkedHashMap<>();
            Map<String, Object> normalized = new LinkedHashMap<>();

            // 1. Cliente y permisos (CA19)
            Long resolvedCustomerId = resolveCustomerId(
                    row.getCustomer(),
                    request.getDefaultCustomerId(),
                    canChooseAnyCustomer,
                    ownCustomerId,
                    customerById,
                    customerByName,
                    errors
            );

            if (resolvedCustomerId != null) {
                normalized.put("customer", resolvedCustomerId);
                boolean hasContrato = hasContratoCache.computeIfAbsent(
                        resolvedCustomerId,
                        cid -> contratoRepository.findByClienteId(cid).isPresent()
                );
                if (!hasContrato) {
                    errors.put("customer", "El cliente seleccionado no tiene un contrato activo asociado.");
                }
            }

            // 2. Primero detectar coincidencia con producto existente en BD o duplicado dentro del archivo
            Product matchedExisting = null;
            if (resolvedCustomerId != null) {
                loadCustomerExistingMaps(resolvedCustomerId, dbSerialMapByCustomer, dbPlateMapByCustomer);
                String normSerial = normalize(row.getProductCode());
                String normPlate = normalize(row.getLicensePlate());

                if (!IGNORED_IDENTIFIERS.contains(normSerial)) {
                    String batchKey = resolvedCustomerId + "|S|" + normSerial;
                    if (batchSerialSeen.containsKey(batchKey)) {
                        errors.put("productCode", "Serie duplicada en el archivo (fila " + batchSerialSeen.get(batchKey) + ").");
                    } else {
                        batchSerialSeen.put(batchKey, rowNumber);
                        matchedExisting = dbSerialMapByCustomer.get(resolvedCustomerId).get(normSerial);
                    }
                } else if (!IGNORED_IDENTIFIERS.contains(normPlate)) {
                    String batchKey = resolvedCustomerId + "|P|" + normPlate;
                    if (batchPlateSeen.containsKey(batchKey)) {
                        errors.put("licensePlate", "Placa duplicada en el archivo (fila " + batchPlateSeen.get(batchKey) + ").");
                    } else {
                        batchPlateSeen.put(batchKey, rowNumber);
                        matchedExisting = dbPlateMapByCustomer.get(resolvedCustomerId).get(normPlate);
                    }
                }
            }

            boolean isCreate = (matchedExisting == null);

            // 3. Validaciones obligatorias del formulario de productos (en CREATE exige el dato en el Excel; en UPDATE exige que el producto resultante cumpla todos los obligatorios)
            requireEffectiveText(row.getProductName(), matchedExisting != null ? matchedExisting.getProductName() : null, "productName", "El nombre es obligatorio.", errors);
            requireEffectiveText(row.getBrand(), matchedExisting != null ? matchedExisting.getBrand() : null, "brand", "La marca es obligatoria.", errors);
            requireEffectiveText(row.getModel(), matchedExisting != null ? matchedExisting.getModel() : null, "model", "El modelo es obligatorio.", errors);
            requireEffectiveText(row.getProductCode(), matchedExisting != null ? matchedExisting.getProductCode() : null, "productCode", "El número de serie es obligatorio.", errors);
            requireEffectiveText(row.getLicensePlate(), matchedExisting != null ? matchedExisting.getLicensePlate() : null, "licensePlate", "La placa es obligatoria.", errors);
            requireEffectiveText(row.getLocation(), matchedExisting != null ? matchedExisting.getLocation() : null, "location", "La sede es obligatoria.", errors);
            requireEffectiveText(row.getPlacement(), matchedExisting != null ? matchedExisting.getPlacement() : null, "placement", "La ubicación es obligatoria.", errors);
            requireEffectiveText(row.getInvimaRegister(), matchedExisting != null ? matchedExisting.getInvimaRegister() : null, "invimaRegister", "El registro Invima es obligatorio.", errors);
            requireEffectiveText(row.getOrigin(), matchedExisting != null ? matchedExisting.getOrigin() : null, "origin", "La clasificación del riesgo es obligatoria.", errors);
            requireEffectiveText(row.getVoltage(), matchedExisting != null ? matchedExisting.getVoltage() : null, "voltage", "El voltaje es obligatorio.", errors);
            requireEffectiveText(row.getPower(), matchedExisting != null ? matchedExisting.getPower() : null, "power", "La potencia es obligatoria.", errors);
            requireEffectiveText(row.getFrequency(), matchedExisting != null ? matchedExisting.getFrequency() : null, "frequency", "La frecuencia es obligatoria.", errors);
            requireEffectiveText(row.getAmperage(), matchedExisting != null ? matchedExisting.getAmperage() : null, "amperage", "Los amperios son obligatorios.", errors);
            requireEffectiveText(row.getSupplier(), matchedExisting != null ? matchedExisting.getSupplier() : null, "supplier", "El proveedor es obligatorio.", errors);
            requireEffectiveText(row.getWarranty(), matchedExisting != null ? matchedExisting.getWarranty() : null, "warranty", "La garantía es obligatoria.", errors);
            requireEffectiveText(row.getManual(), matchedExisting != null ? matchedExisting.getManual() : null, "manual", "El manual de usuario es obligatorio.", errors);

            // 4. Catálogos (validación de formato siempre si trae valor; obligatorio si falta en el resultado final)
            Long typeDeviceId = null;
            if (isNotBlank(row.getTypeDevice())) {
                typeDeviceId = resolveTypeDevice(row.getTypeDevice(), typeById, typeByName, errors);
            } else if (isCreate || matchedExisting.getProductType() == null) {
                errors.put("typeDevice", "El tipo de dispositivo es obligatorio.");
            }
            if (typeDeviceId != null) normalized.put("typeDevice", typeDeviceId);

            String classificationCode = null;
            if (isNotBlank(row.getClassification())) {
                classificationCode = resolveClassification(row.getClassification(), errors);
            } else if (isCreate || !isNotBlank(matchedExisting.getClassification())) {
                errors.put("classification", "La clasificación es obligatoria.");
            }
            if (classificationCode != null) normalized.put("classification", classificationCode);

            String statusCode = null;
            if (isNotBlank(row.getStatus())) {
                statusCode = resolveStatus(row.getStatus(), errors);
            } else if (isCreate || !isNotBlank(matchedExisting.getStatus())) {
                errors.put("status", "El estado es obligatorio.");
            }
            if (statusCode != null) normalized.put("status", statusCode);

            String periodicityCode = null;
            if (isNotBlank(row.getPeriodicity())) {
                periodicityCode = resolvePeriodicity(row.getPeriodicity(), errors);
            } else if (isCreate || !isNotBlank(matchedExisting.getPeriodicity())) {
                errors.put("periodicity", "La periodicidad es obligatoria.");
            }
            if (periodicityCode != null) normalized.put("periodicity", periodicityCode);

            // 5. Fechas estrictas (validación de formato siempre si trae valor; obligatorio si falta en el resultado final)
            LocalDate purchaseDate = null;
            if (isNotBlank(row.getPurchaseDate())) {
                purchaseDate = parseStrictDate(row.getPurchaseDate(), "purchaseDate", "Fecha de compra", errors);
            } else if (isCreate || matchedExisting.getPurchaseDate() == null) {
                errors.put("purchaseDate", "La fecha de compra es obligatoria.");
            }

            LocalDate warrantyStartDate = null;
            if (isNotBlank(row.getWarrantyStartDate())) {
                warrantyStartDate = parseStrictDate(row.getWarrantyStartDate(), "warrantyStartDate", "Fecha inicio garantía", errors);
            } else if (isCreate || matchedExisting.getWarrantyStartDate() == null) {
                errors.put("warrantyStartDate", "La fecha de inicio de garantía es obligatoria.");
            }

            LocalDate warrantyEndDate = null;
            if (isNotBlank(row.getWarrantyEndDate())) {
                warrantyEndDate = parseStrictDate(row.getWarrantyEndDate(), "warrantyEndDate", "Fecha fin garantía", errors);
            } else if (isCreate || matchedExisting.getWarrantyEndDate() == null) {
                errors.put("warrantyEndDate", "La fecha de fin de garantía es obligatoria.");
            }

            if (purchaseDate != null) normalized.put("purchaseDate", purchaseDate.toString());
            if (warrantyStartDate != null) normalized.put("warrantyStartDate", warrantyStartDate.toString());
            if (warrantyEndDate != null) normalized.put("warrantyEndDate", warrantyEndDate.toString());

            // 6. Valor contable numérico (validación de formato siempre si trae valor; obligatorio si falta en el resultado final)
            Long bookValue = null;
            if (isNotBlank(row.getBookValue())) {
                bookValue = parseBookValue(row.getBookValue(), errors);
            } else if (isCreate || matchedExisting.getBookValue() == null) {
                errors.put("bookValue", "El valor contable es obligatorio.");
            }
            if (bookValue != null) normalized.put("bookValue", bookValue);

            if (!errors.isEmpty()) {
                errorCount++;
                results.add(ProductImportRowResult.builder()
                        .rowNumber(rowNumber)
                        .status("ERROR")
                        .action("SKIP")
                        .errors(errors)
                        .normalizedValues(normalized)
                        .build());
                continue;
            }

            // 7. Si coincide con un producto existente en BD → calcular diff de cambios reales
            if (matchedExisting != null) {
                Map<String, Map<String, String>> changes = computeChanges(
                        matchedExisting,
                        row,
                        typeDeviceId,
                        classificationCode,
                        statusCode,
                        periodicityCode,
                        purchaseDate,
                        warrantyStartDate,
                        warrantyEndDate,
                        bookValue
                );

                if (changes.isEmpty()) {
                    unchangedCount++;
                    results.add(ProductImportRowResult.builder()
                            .rowNumber(rowNumber)
                            .status("UNCHANGED")
                            .action("SKIP")
                            .matchedProductId(matchedExisting.getId())
                            .normalizedValues(normalized)
                            .build());
                    continue;
                }

                updateCount++;
                if (dryRun) {
                    results.add(ProductImportRowResult.builder()
                            .rowNumber(rowNumber)
                            .status("UPDATE")
                            .action("UPDATE")
                            .matchedProductId(matchedExisting.getId())
                            .normalizedValues(normalized)
                            .changes(changes)
                            .build());
                    continue;
                }

                // Commit de actualización parcial (solo los campos presentes en el Excel)
                Product partialUpdate = Product.builder()
                        .productName(trimOrNull(row.getProductName()))
                        .brand(trimOrNull(row.getBrand()))
                        .model(trimOrNull(row.getModel()))
                        .productCode(trimOrNull(row.getProductCode()))
                        .licensePlate(trimOrNull(row.getLicensePlate()))
                        .location(trimOrNull(row.getLocation()))
                        .placement(trimOrNull(row.getPlacement()))
                        .invimaRegister(trimOrNull(row.getInvimaRegister()))
                        .origin(trimOrNull(row.getOrigin()))
                        .productType(typeDeviceId)
                        .productClass(trimOrNull(row.getProductClass()))
                        .classification(classificationCode)
                        .status(statusCode)
                        .voltage(trimOrNull(row.getVoltage()))
                        .power(trimOrNull(row.getPower()))
                        .frequency(trimOrNull(row.getFrequency()))
                        .amperage(trimOrNull(row.getAmperage()))
                        .purchaseDate(purchaseDate)
                        .bookValue(bookValue)
                        .supplier(trimOrNull(row.getSupplier()))
                        .warranty(trimOrNull(row.getWarranty()))
                        .warrantyStartDate(warrantyStartDate)
                        .warrantyEndDate(warrantyEndDate)
                        .manual(trimOrNull(row.getManual()))
                        .periodicity(periodicityCode)
                        .datosMetrologicos(trimOrNull(row.getDatosMetrologicos()))
                        .build();

                try {
                    Product saved = productService.actualizarProducto(matchedExisting.getId(), partialUpdate);
                    updatedCount++;
                    results.add(ProductImportRowResult.builder()
                            .rowNumber(rowNumber)
                            .status("UPDATED")
                            .action("UPDATE")
                            .productId(saved != null ? saved.getId() : matchedExisting.getId())
                            .matchedProductId(matchedExisting.getId())
                            .normalizedValues(normalized)
                            .changes(changes)
                            .build());
                } catch (Exception ex) {
                    failedCount++;
                    Map<String, String> saveErr = new LinkedHashMap<>();
                    saveErr.put("_row", "No se pudo actualizar el producto: " + ex.getMessage());
                    results.add(ProductImportRowResult.builder()
                            .rowNumber(rowNumber)
                            .status("FAILED")
                            .action("UPDATE")
                            .matchedProductId(matchedExisting.getId())
                            .errors(saveErr)
                            .normalizedValues(normalized)
                            .changes(changes)
                            .build());
                }
                continue;
            }

            // 8. Producto nuevo (CREATE)
            validCount++;
            if (dryRun) {
                results.add(ProductImportRowResult.builder()
                        .rowNumber(rowNumber)
                        .status("VALID")
                        .action("CREATE")
                        .normalizedValues(normalized)
                        .build());
                continue;
            }

            Product entity = Product.builder()
                    .productName(trimOrNull(row.getProductName()))
                    .brand(trimOrEmpty(row.getBrand()))
                    .model(trimOrEmpty(row.getModel()))
                    .productCode(trimOrEmpty(row.getProductCode()))
                    .licensePlate(trimOrEmpty(row.getLicensePlate()))
                    .location(trimOrEmpty(row.getLocation()))
                    .placement(trimOrEmpty(row.getPlacement()))
                    .invimaRegister(trimOrEmpty(row.getInvimaRegister()))
                    .origin(trimOrEmpty(row.getOrigin()))
                    .productType(typeDeviceId)
                    .productClass(trimOrEmpty(row.getProductClass()))
                    .classification(classificationCode)
                    .status(statusCode != null ? statusCode : "2")
                    .voltage(trimOrEmpty(row.getVoltage()))
                    .power(trimOrEmpty(row.getPower()))
                    .frequency(trimOrEmpty(row.getFrequency()))
                    .amperage(trimOrEmpty(row.getAmperage()))
                    .purchaseDate(purchaseDate)
                    .bookValue(bookValue != null ? bookValue : 0L)
                    .supplier(trimOrEmpty(row.getSupplier()))
                    .warranty(trimOrEmpty(row.getWarranty()))
                    .warrantyStartDate(warrantyStartDate)
                    .warrantyEndDate(warrantyEndDate)
                    .manual(trimOrEmpty(row.getManual()))
                    .periodicity(periodicityCode)
                    .datosMetrologicos(trimOrEmpty(row.getDatosMetrologicos()))
                    .customer(resolvedCustomerId)
                    .verification(false)
                    .build();

            try {
                Product saved = productService.guardarProductoConContrato(entity, resolvedCustomerId);
                createdCount++;
                results.add(ProductImportRowResult.builder()
                        .rowNumber(rowNumber)
                        .status("CREATED")
                        .action("CREATE")
                        .productId(saved != null ? saved.getId() : null)
                        .normalizedValues(normalized)
                        .build());
            } catch (Exception ex) {
                failedCount++;
                Map<String, String> saveErr = new LinkedHashMap<>();
                saveErr.put("_row", "No se pudo guardar el producto: " + ex.getMessage());
                results.add(ProductImportRowResult.builder()
                        .rowNumber(rowNumber)
                        .status("FAILED")
                        .action("CREATE")
                        .errors(saveErr)
                        .normalizedValues(normalized)
                        .build());
            }
        }

        return ProductImportResponse.builder()
                .idempotencyKey(request.getIdempotencyKey())
                .dryRun(dryRun)
                .replayed(false)
                .totalRows(request.getRows().size())
                .validCount(validCount)
                .updateCount(updateCount)
                .unchangedCount(unchangedCount)
                .errorCount(errorCount)
                .excludedCount(excludedCount)
                .createdCount(createdCount)
                .updatedCount(updatedCount)
                .failedCount(failedCount)
                .rows(results)
                .build();
    }

    private Map<String, Map<String, String>> computeChanges(
            Product existing,
            ProductImportRowRequest row,
            Long typeDeviceId,
            String classificationCode,
            String statusCode,
            String periodicityCode,
            LocalDate purchaseDate,
            LocalDate warrantyStartDate,
            LocalDate warrantyEndDate,
            Long bookValue
    ) {
        Map<String, Map<String, String>> changes = new LinkedHashMap<>();
        diffString("productName", existing.getProductName(), row.getProductName(), changes);
        diffString("brand", existing.getBrand(), row.getBrand(), changes);
        diffString("model", existing.getModel(), row.getModel(), changes);
        diffString("productCode", existing.getProductCode(), row.getProductCode(), changes);
        diffString("licensePlate", existing.getLicensePlate(), row.getLicensePlate(), changes);
        diffString("location", existing.getLocation(), row.getLocation(), changes);
        diffString("placement", existing.getPlacement(), row.getPlacement(), changes);
        diffString("invimaRegister", existing.getInvimaRegister(), row.getInvimaRegister(), changes);
        diffString("origin", existing.getOrigin(), row.getOrigin(), changes);
        diffString("productClass", existing.getProductClass(), row.getProductClass(), changes);
        diffString("voltage", existing.getVoltage(), row.getVoltage(), changes);
        diffString("power", existing.getPower(), row.getPower(), changes);
        diffString("frequency", existing.getFrequency(), row.getFrequency(), changes);
        diffString("amperage", existing.getAmperage(), row.getAmperage(), changes);
        diffString("supplier", existing.getSupplier(), row.getSupplier(), changes);
        diffString("warranty", existing.getWarranty(), row.getWarranty(), changes);
        diffString("manual", existing.getManual(), row.getManual(), changes);
        diffString("datosMetrologicos", existing.getDatosMetrologicos(), row.getDatosMetrologicos(), changes);

        if (typeDeviceId != null && !Objects.equals(existing.getProductType(), typeDeviceId)) {
            changes.put("typeDevice", pair(str(existing.getProductType()), String.valueOf(typeDeviceId)));
        }
        if (classificationCode != null && !Objects.equals(existing.getClassification(), classificationCode)) {
            changes.put("classification", pair(str(existing.getClassification()), classificationCode));
        }
        if (statusCode != null && !Objects.equals(existing.getStatus(), statusCode)) {
            changes.put("status", pair(str(existing.getStatus()), statusCode));
        }
        if (periodicityCode != null && !Objects.equals(existing.getPeriodicity(), periodicityCode)) {
            changes.put("periodicity", pair(str(existing.getPeriodicity()), periodicityCode));
        }
        if (purchaseDate != null && !Objects.equals(existing.getPurchaseDate(), purchaseDate)) {
            changes.put("purchaseDate", pair(str(existing.getPurchaseDate()), purchaseDate.toString()));
        }
        if (warrantyStartDate != null && !Objects.equals(existing.getWarrantyStartDate(), warrantyStartDate)) {
            changes.put("warrantyStartDate", pair(str(existing.getWarrantyStartDate()), warrantyStartDate.toString()));
        }
        if (warrantyEndDate != null && !Objects.equals(existing.getWarrantyEndDate(), warrantyEndDate)) {
            changes.put("warrantyEndDate", pair(str(existing.getWarrantyEndDate()), warrantyEndDate.toString()));
        }
        if (bookValue != null && !Objects.equals(existing.getBookValue(), bookValue)) {
            changes.put("bookValue", pair(str(existing.getBookValue()), String.valueOf(bookValue)));
        }

        return changes;
    }

    private void diffString(String field, String current, String incoming, Map<String, Map<String, String>> changes) {
        if (!isNotBlank(incoming)) return;
        String curTrim = current == null ? "" : current.trim();
        String incTrim = incoming.trim();
        if (!curTrim.equals(incTrim)) {
            changes.put(field, pair(curTrim, incTrim));
        }
    }

    private Map<String, String> pair(String before, String after) {
        Map<String, String> map = new LinkedHashMap<>();
        map.put("before", before);
        map.put("after", after);
        return map;
    }

    private String str(Object o) {
        return o == null ? "" : String.valueOf(o);
    }

    private void loadCustomerExistingMaps(
            Long customerId,
            Map<Long, Map<String, Product>> dbSerialMapByCustomer,
            Map<Long, Map<String, Product>> dbPlateMapByCustomer
    ) {
        if (dbSerialMapByCustomer.containsKey(customerId)) return;
        Map<String, Product> serials = new HashMap<>();
        Map<String, Product> plates = new HashMap<>();
        List<Product> existing = productRepository.findByCustomer(customerId);
        if (existing != null) {
            for (Product p : existing) {
                String s = normalize(p.getProductCode());
                if (!IGNORED_IDENTIFIERS.contains(s)) serials.putIfAbsent(s, p);
                String pl = normalize(p.getLicensePlate());
                if (!IGNORED_IDENTIFIERS.contains(pl)) plates.putIfAbsent(pl, p);
            }
        }
        dbSerialMapByCustomer.put(customerId, serials);
        dbPlateMapByCustomer.put(customerId, plates);
    }

    private Long resolveCustomerId(
            String rawCustomer,
            Long defaultCustomerId,
            boolean canChooseAnyCustomer,
            Long ownCustomerId,
            Map<Long, Customer> customerById,
            Map<String, Customer> customerByName,
            Map<String, String> errors
    ) {
        Long requestedId = null;

        if (isNotBlank(rawCustomer)) {
            String trimmed = rawCustomer.trim();
            Long parsedId = tryParseLong(trimmed);
            if (parsedId != null && customerById.containsKey(parsedId)) {
                requestedId = parsedId;
            } else {
                Customer byName = customerByName.get(normalize(trimmed));
                if (byName != null) {
                    requestedId = byName.getId();
                } else {
                    errors.put("customer", "Cliente no encontrado: " + trimmed);
                    return null;
                }
            }
        } else if (defaultCustomerId != null) {
            if (customerById.containsKey(defaultCustomerId)) {
                requestedId = defaultCustomerId;
            } else {
                errors.put("customer", "Cliente por defecto no encontrado.");
                return null;
            }
        } else if (!canChooseAnyCustomer && ownCustomerId != null) {
            requestedId = ownCustomerId;
        } else {
            errors.put("customer", "El cliente es obligatorio.");
            return null;
        }

        if (!canChooseAnyCustomer) {
            if (ownCustomerId == null || !ownCustomerId.equals(requestedId)) {
                errors.put("customer", "No tiene permisos para importar productos a un cliente distinto al suyo.");
                return null;
            }
        }

        return requestedId;
    }

    private Long resolveTypeDevice(
            String raw,
            Map<Long, TypeDevice> typeById,
            Map<String, TypeDevice> typeByName,
            Map<String, String> errors
    ) {
        String trimmed = raw.trim();
        Long parsedId = tryParseLong(trimmed);
        if (parsedId != null && typeById.containsKey(parsedId)) {
            return parsedId;
        }
        TypeDevice byName = typeByName.get(normalize(trimmed));
        if (byName != null) {
            return byName.getId();
        }
        errors.put("typeDevice", "Tipo de dispositivo no válido: " + trimmed);
        return null;
    }

    private String resolveClassification(String raw, Map<String, String> errors) {
        String norm = normalize(raw);
        if (norm.equals("1") || norm.equals("apoyo")) return "1";
        if (norm.equals("2") || norm.equals("biomedico")) return "2";
        errors.put("classification", "Clasificación inválida (use Apoyo o Biomédico).");
        return null;
    }

    private String resolveStatus(String raw, Map<String, String> errors) {
        String norm = normalize(raw);
        if (norm.equals("2") || norm.equals("activo")) return "2";
        if (norm.equals("1") || norm.equals("inactivo")) return "1";
        errors.put("status", "Estado inválido (use Activo o Inactivo).");
        return null;
    }

    private String resolvePeriodicity(String raw, Map<String, String> errors) {
        String norm = normalize(raw).replace("meses", "").replace("mes", "").trim();
        Long num = tryParseLong(norm);
        if (num != null && num >= 1 && num <= 12) {
            return String.valueOf(num);
        }
        errors.put("periodicity", "Periodicidad inválida (use 1 Mes a 12 Meses).");
        return null;
    }

    private LocalDate parseStrictDate(String raw, String field, String label, Map<String, String> errors) {
        String trimmed = raw.trim();
        try {
            if (trimmed.matches("^\\d{4}-\\d{2}-\\d{2}$")) {
                return LocalDate.parse(trimmed, ISO_STRICT);
            }
            if (trimmed.matches("^\\d{2}/\\d{2}/\\d{4}$")) {
                return LocalDate.parse(trimmed, DMY_STRICT);
            }
        } catch (DateTimeParseException ignored) {
            // cae en el error de formato/fecha inválida
        }
        errors.put(field, label + " inválida (use YYYY-MM-DD o DD/MM/YYYY).");
        return null;
    }

    private Long parseBookValue(String raw, Map<String, String> errors) {
        String cleaned = raw.trim().replace("$", "").replace(" ", "");
        if (cleaned.contains(".") && cleaned.contains(",")) {
            cleaned = cleaned.replace(".", "").replace(",", ".");
        } else if (cleaned.matches("^\\d{1,3}(\\.\\d{3})+$")) {
            cleaned = cleaned.replace(".", "");
        } else if (cleaned.contains(",")) {
            cleaned = cleaned.replace(",", ".");
        }
        try {
            BigDecimal bd = new BigDecimal(cleaned);
            if (bd.compareTo(BigDecimal.ZERO) < 0) {
                errors.put("bookValue", "El valor contable no puede ser negativo.");
                return null;
            }
            return bd.longValue();
        } catch (NumberFormatException ex) {
            errors.put("bookValue", "El valor contable debe ser un número válido.");
            return null;
        }
    }

    private boolean hasRole(UserEntity user, RoleEnum roleEnum) {
        return user.getRoles() != null && user.getRoles().stream()
                .anyMatch(r -> r.getRoleEnum() == roleEnum);
    }

    private void requireEffectiveText(String incoming, String existing, String field, String message, Map<String, String> errors) {
        if (!isNotBlank(incoming) && !isNotBlank(existing)) {
            errors.put(field, message);
        }
    }

    private static boolean isNotBlank(String val) {
        return val != null && !val.trim().isEmpty();
    }

    private static String trimOrNull(String val) {
        return isNotBlank(val) ? val.trim() : null;
    }

    private static String trimOrEmpty(String val) {
        return val == null ? "" : val.trim();
    }

    private static Long tryParseLong(String val) {
        try {
            return Long.parseLong(val);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String normalize(String val) {
        if (val == null) return "";
        return Normalizer.normalize(val, Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "")
                .toLowerCase(Locale.ROOT)
                .trim();
    }
}
