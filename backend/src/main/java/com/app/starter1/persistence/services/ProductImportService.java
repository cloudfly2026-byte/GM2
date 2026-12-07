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
            "", "no aplica", "n/a", "na", "nt", "s/n", "sn", "-", "sin serie", "sin placa"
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
                    .errorCount(cached.getErrorCount())
                    .excludedCount(cached.getExcludedCount())
                    .createdCount(cached.getCreatedCount())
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
        Map<Long, Set<String>> dbSerialsByCustomer = new HashMap<>();
        Map<Long, Set<String>> dbPlatesByCustomer = new HashMap<>();
        Map<String, Integer> batchSerialSeen = new HashMap<>();
        Map<String, Integer> batchPlateSeen = new HashMap<>();

        List<ProductImportRowResult> results = new ArrayList<>();
        int validCount = 0;
        int errorCount = 0;
        int excludedCount = 0;
        int createdCount = 0;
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

            // 2. Campos de texto obligatorios
            requireText(row.getProductName(), "productName", "El nombre es obligatorio.", errors);
            requireText(row.getBrand(), "brand", "La marca es obligatoria.", errors);
            requireText(row.getModel(), "model", "El modelo es obligatorio.", errors);
            requireText(row.getProductCode(), "productCode", "El número de serie es obligatorio.", errors);
            requireText(row.getLicensePlate(), "licensePlate", "La placa es obligatoria.", errors);
            requireText(row.getLocation(), "location", "La sede es obligatoria.", errors);
            requireText(row.getPlacement(), "placement", "La ubicación es obligatoria.", errors);
            requireText(row.getInvimaRegister(), "invimaRegister", "El registro Invima es obligatorio.", errors);
            requireText(row.getOrigin(), "origin", "La clasificación del riesgo es obligatoria.", errors);
            requireText(row.getVoltage(), "voltage", "El voltaje es obligatorio.", errors);
            requireText(row.getPower(), "power", "La potencia es obligatoria.", errors);
            requireText(row.getFrequency(), "frequency", "La frecuencia es obligatoria.", errors);
            requireText(row.getAmperage(), "amperage", "Los amperios son obligatorios.", errors);
            requireText(row.getSupplier(), "supplier", "El proveedor es obligatorio.", errors);
            requireText(row.getWarranty(), "warranty", "La garantía es obligatoria.", errors);
            requireText(row.getManual(), "manual", "El manual de usuario es obligatorio.", errors);

            // 3. Catálogos
            Long typeDeviceId = resolveTypeDevice(row.getTypeDevice(), typeById, typeByName, errors);
            if (typeDeviceId != null) normalized.put("typeDevice", typeDeviceId);

            String classificationCode = resolveClassification(row.getClassification(), errors);
            if (classificationCode != null) normalized.put("classification", classificationCode);

            String statusCode = resolveStatus(row.getStatus(), errors);
            if (statusCode != null) normalized.put("status", statusCode);

            String periodicityCode = resolvePeriodicity(row.getPeriodicity(), errors);
            if (periodicityCode != null) normalized.put("periodicity", periodicityCode);

            // 4. Fechas estrictas (YYYY-MM-DD o DD/MM/YYYY)
            LocalDate purchaseDate = parseStrictDate(row.getPurchaseDate(), "purchaseDate", "Fecha de compra", errors);
            LocalDate warrantyStartDate = parseStrictDate(row.getWarrantyStartDate(), "warrantyStartDate", "Fecha inicio garantía", errors);
            LocalDate warrantyEndDate = parseStrictDate(row.getWarrantyEndDate(), "warrantyEndDate", "Fecha fin garantía", errors);
            if (purchaseDate != null) normalized.put("purchaseDate", purchaseDate.toString());
            if (warrantyStartDate != null) normalized.put("warrantyStartDate", warrantyStartDate.toString());
            if (warrantyEndDate != null) normalized.put("warrantyEndDate", warrantyEndDate.toString());

            // 5. Valor contable numérico
            Long bookValue = parseBookValue(row.getBookValue(), errors);
            if (bookValue != null) normalized.put("bookValue", bookValue);

            // 6. Duplicados (CA14): Cliente+Serie (si serie real) o Cliente+Placa (si serie es NO APLICA y placa real)
            if (resolvedCustomerId != null) {
                loadCustomerExistingKeys(resolvedCustomerId, dbSerialsByCustomer, dbPlatesByCustomer);
                String normSerial = normalize(row.getProductCode());
                String normPlate = normalize(row.getLicensePlate());

                if (!IGNORED_IDENTIFIERS.contains(normSerial)) {
                    String batchKey = resolvedCustomerId + "|S|" + normSerial;
                    if (dbSerialsByCustomer.get(resolvedCustomerId).contains(normSerial)) {
                        errors.put("productCode", "Ya existe un producto con esta serie para el cliente.");
                    } else if (batchSerialSeen.containsKey(batchKey)) {
                        errors.put("productCode", "Serie duplicada en el archivo (fila " + batchSerialSeen.get(batchKey) + ").");
                    } else {
                        batchSerialSeen.put(batchKey, rowNumber);
                    }
                } else if (!IGNORED_IDENTIFIERS.contains(normPlate)) {
                    String batchKey = resolvedCustomerId + "|P|" + normPlate;
                    if (dbPlatesByCustomer.get(resolvedCustomerId).contains(normPlate)) {
                        errors.put("licensePlate", "Ya existe un producto con esta placa para el cliente.");
                    } else if (batchPlateSeen.containsKey(batchKey)) {
                        errors.put("licensePlate", "Placa duplicada en el archivo (fila " + batchPlateSeen.get(batchKey) + ").");
                    } else {
                        batchPlateSeen.put(batchKey, rowNumber);
                    }
                }
            }

            if (!errors.isEmpty()) {
                errorCount++;
                results.add(ProductImportRowResult.builder()
                        .rowNumber(rowNumber)
                        .status("ERROR")
                        .errors(errors)
                        .normalizedValues(normalized)
                        .build());
                continue;
            }

            validCount++;
            if (dryRun) {
                results.add(ProductImportRowResult.builder()
                        .rowNumber(rowNumber)
                        .status("VALID")
                        .normalizedValues(normalized)
                        .build());
                continue;
            }

            // 7. Persistencia individual por fila (CA16)
            Product entity = Product.builder()
                    .productName(trim(row.getProductName()))
                    .brand(trim(row.getBrand()))
                    .model(trim(row.getModel()))
                    .productCode(trim(row.getProductCode()))
                    .licensePlate(trim(row.getLicensePlate()))
                    .location(trim(row.getLocation()))
                    .placement(trim(row.getPlacement()))
                    .invimaRegister(trim(row.getInvimaRegister()))
                    .origin(trim(row.getOrigin()))
                    .productType(typeDeviceId)
                    .productClass(trimOrEmpty(row.getProductClass()))
                    .classification(classificationCode)
                    .status(statusCode)
                    .voltage(trim(row.getVoltage()))
                    .power(trim(row.getPower()))
                    .frequency(trim(row.getFrequency()))
                    .amperage(trim(row.getAmperage()))
                    .purchaseDate(purchaseDate)
                    .bookValue(bookValue)
                    .supplier(trim(row.getSupplier()))
                    .warranty(trim(row.getWarranty()))
                    .warrantyStartDate(warrantyStartDate)
                    .warrantyEndDate(warrantyEndDate)
                    .manual(trim(row.getManual()))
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
                .errorCount(errorCount)
                .excludedCount(excludedCount)
                .createdCount(createdCount)
                .failedCount(failedCount)
                .rows(results)
                .build();
    }

    private void loadCustomerExistingKeys(
            Long customerId,
            Map<Long, Set<String>> dbSerialsByCustomer,
            Map<Long, Set<String>> dbPlatesByCustomer
    ) {
        if (dbSerialsByCustomer.containsKey(customerId)) return;
        Set<String> serials = new HashSet<>();
        Set<String> plates = new HashSet<>();
        List<Product> existing = productRepository.findByCustomer(customerId);
        if (existing != null) {
            for (Product p : existing) {
                String s = normalize(p.getProductCode());
                if (!IGNORED_IDENTIFIERS.contains(s)) serials.add(s);
                String pl = normalize(p.getLicensePlate());
                if (!IGNORED_IDENTIFIERS.contains(pl)) plates.add(pl);
            }
        }
        dbSerialsByCustomer.put(customerId, serials);
        dbPlatesByCustomer.put(customerId, plates);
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
        if (!isNotBlank(raw)) {
            errors.put("typeDevice", "El tipo de dispositivo es obligatorio.");
            return null;
        }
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
        if (!isNotBlank(raw)) {
            errors.put("classification", "La clasificación es obligatoria.");
            return null;
        }
        String norm = normalize(raw);
        if (norm.equals("1") || norm.equals("apoyo")) return "1";
        if (norm.equals("2") || norm.equals("biomedico")) return "2";
        errors.put("classification", "Clasificación inválida (use Apoyo o Biomédico).");
        return null;
    }

    private String resolveStatus(String raw, Map<String, String> errors) {
        if (!isNotBlank(raw)) {
            errors.put("status", "El estado es obligatorio.");
            return null;
        }
        String norm = normalize(raw);
        if (norm.equals("2") || norm.equals("activo")) return "2";
        if (norm.equals("1") || norm.equals("inactivo")) return "1";
        errors.put("status", "Estado inválido (use Activo o Inactivo).");
        return null;
    }

    private String resolvePeriodicity(String raw, Map<String, String> errors) {
        if (!isNotBlank(raw)) {
            errors.put("periodicity", "La periodicidad es obligatoria.");
            return null;
        }
        String norm = normalize(raw).replace("meses", "").replace("mes", "").trim();
        Long num = tryParseLong(norm);
        if (num != null && num >= 1 && num <= 12) {
            return String.valueOf(num);
        }
        errors.put("periodicity", "Periodicidad inválida (use 1 Mes a 12 Meses).");
        return null;
    }

    private LocalDate parseStrictDate(String raw, String field, String label, Map<String, String> errors) {
        if (!isNotBlank(raw)) {
            errors.put(field, label + " es obligatoria.");
            return null;
        }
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
        if (!isNotBlank(raw)) {
            errors.put("bookValue", "El valor contable es obligatorio.");
            return null;
        }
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

    private void requireText(String val, String field, String message, Map<String, String> errors) {
        if (!isNotBlank(val)) {
            errors.put(field, message);
        }
    }

    private static boolean isNotBlank(String val) {
        return val != null && !val.trim().isEmpty();
    }

    private static String trim(String val) {
        return val == null ? null : val.trim();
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
