package com.app.starter1.persistence.services;

import com.app.starter1.dto.ProductImportRequest;
import com.app.starter1.dto.ProductImportResponse;
import com.app.starter1.dto.ProductImportRowRequest;
import com.app.starter1.persistence.entity.*;
import com.app.starter1.persistence.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProductImportServiceTest {

    @Mock
    private ProductRepository productRepository;
    @Mock
    private CustomerRepository customerRepository;
    @Mock
    private ContratoRepository contratoRepository;
    @Mock
    private TypeDeviceRepository typeDeviceRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private ProductService productService;

    private ProductImportService importService;

    private Customer customerA;
    private Customer customerB;
    private Contrato contratoA;
    private TypeDevice monitorType;
    private UserEntity superAdminUser;
    private UserEntity adminUserA;

    @BeforeEach
    void setUp() {
        importService = new ProductImportService(
                productRepository,
                customerRepository,
                contratoRepository,
                typeDeviceRepository,
                userRepository,
                productService
        );

        customerA = Customer.builder().id(10L).name("Clinica Norte").status(true).build();
        customerB = Customer.builder().id(20L).name("Hospital Sur").status(true).build();
        contratoA = Contrato.builder().id(100L).cliente(customerA).productos(new HashSet<>()).build();
        monitorType = TypeDevice.builder().id(5L).typeDevice("Monitor de signos vitales").build();

        RoleEntity superRole = RoleEntity.builder().id(1L).roleEnum(RoleEnum.SUPERADMIN).build();
        RoleEntity adminRole = RoleEntity.builder().id(2L).roleEnum(RoleEnum.ADMIN).build();

        superAdminUser = UserEntity.builder()
                .id(1L).username("ingenieria").customer(customerA)
                .roles(new HashSet<>(Set.of(superRole))).build();

        adminUserA = UserEntity.builder()
                .id(2L).username("admin_norte").customer(customerA)
                .roles(new HashSet<>(Set.of(adminRole))).build();
    }

    private ProductImportRowRequest validRow(int rowNumber, String serial, String plate) {
        ProductImportRowRequest row = new ProductImportRowRequest();
        row.setRowNumber(rowNumber);
        row.setProductName("Monitor Mindray");
        row.setBrand("MINDRAY");
        row.setModel("MEC1200");
        row.setProductCode(serial);
        row.setLicensePlate(plate);
        row.setLocation("Medellín");
        row.setPlacement("UCI Piso 2");
        row.setInvimaRegister("2020DM-0012345");
        row.setOrigin("IIB");
        row.setTypeDevice("Monitor de signos vitales");
        row.setClassification("Biomédico");
        row.setStatus("Activo");
        row.setVoltage("110V");
        row.setPower("60W");
        row.setFrequency("60Hz");
        row.setAmperage("1.5A");
        row.setPurchaseDate("15/03/2026");
        row.setBookValue("2500000");
        row.setSupplier("Equibiomedic");
        row.setWarranty("12 meses");
        row.setWarrantyStartDate("2026-03-15");
        row.setWarrantyEndDate("2027-03-15");
        row.setManual("Digital");
        row.setPeriodicity("6 Meses");
        row.setCustomer("10");
        return row;
    }

    private void stubCommonCatalogs() {
        lenient().when(customerRepository.findAll()).thenReturn(List.of(customerA, customerB));
        lenient().when(typeDeviceRepository.findAll()).thenReturn(List.of(monitorType));
        lenient().when(contratoRepository.findByClienteId(10L)).thenReturn(Optional.of(contratoA));
        lenient().when(productRepository.findByCustomer(10L)).thenReturn(Collections.emptyList());
    }

    @Test
    @DisplayName("CA12: validate valida formatos, fechas DD/MM/YYYY, catálogos y nunca escribe en base de datos")
    void validate_checksFormatsAndNeverWrites() {
        when(userRepository.findUserEntityByUsername("ingenieria")).thenReturn(Optional.of(superAdminUser));
        stubCommonCatalogs();

        ProductImportRowRequest okRow = validRow(2, "00012345", "PL-001");
        ProductImportRowRequest badDateRow = validRow(3, "00012346", "PL-002");
        badDateRow.setPurchaseDate("31/02/2026"); // fecha inválida

        ProductImportRequest req = new ProductImportRequest();
        req.setRows(List.of(okRow, badDateRow));

        ProductImportResponse res = importService.validate(req, "ingenieria");

        assertTrue(res.isDryRun());
        assertEquals(2, res.getTotalRows());
        assertEquals(1, res.getValidCount());
        assertEquals(1, res.getErrorCount());
        assertEquals("VALID", res.getRows().get(0).getStatus());
        assertEquals("ERROR", res.getRows().get(1).getStatus());
        assertTrue(res.getRows().get(1).getErrors().containsKey("purchaseDate"));

        // Garantizar cero escrituras en modo validación
        verify(productService, never()).guardarProductoConContrato(any(), any());
        verify(productRepository, never()).save(any());
    }

    @Test
    @DisplayName("CA12: producto NUEVO solo exige Nombre, Marca, Modelo y Número de serie y permite omitir el resto")
    void validate_enforcesOnlyFourRequiredFieldsOnNewProduct() {
        when(userRepository.findUserEntityByUsername("ingenieria")).thenReturn(Optional.of(superAdminUser));
        stubCommonCatalogs();

        ProductImportRowRequest incompleteNew = new ProductImportRowRequest();
        incompleteNew.setRowNumber(2);
        incompleteNew.setProductName("Equipo Incompleto");
        incompleteNew.setProductCode("SER-INCOMP-1");
        incompleteNew.setCustomer("10");

        ProductImportRowRequest minimalValid = new ProductImportRowRequest();
        minimalValid.setRowNumber(3);
        minimalValid.setProductName("Monitor Basico");
        minimalValid.setBrand("MINDRAY");
        minimalValid.setModel("MEC1200");
        minimalValid.setProductCode("SER-MIN-1");
        minimalValid.setCustomer("10");

        ProductImportRequest req = new ProductImportRequest();
        req.setRows(List.of(incompleteNew, minimalValid));

        ProductImportResponse res = importService.validate(req, "ingenieria");

        assertEquals(1, res.getValidCount());
        assertEquals(1, res.getErrorCount());
        Map<String, String> errs = res.getRows().get(0).getErrors();
        assertTrue(errs.containsKey("brand"));
        assertTrue(errs.containsKey("model"));
        assertFalse(errs.containsKey("voltage"));
        assertFalse(errs.containsKey("purchaseDate"));
        assertFalse(errs.containsKey("bookValue"));
        assertEquals("VALID", res.getRows().get(1).getStatus());
    }

    private Product completeExistingProduct(Long id, String serial, String plate, String location) {
        return Product.builder()
                .id(id).customer(10L).productName("Monitor Mindray").brand("MINDRAY").model("MEC1200")
                .productCode(serial).licensePlate(plate).location(location).placement("UCI Piso 2")
                .invimaRegister("2020DM-0012345").origin("IIB").productType(5L).classification("2").status("2")
                .voltage("110V").power("60W").frequency("60Hz").amperage("1.5A")
                .purchaseDate(java.time.LocalDate.of(2026, 3, 15)).bookValue(2500000L)
                .supplier("Equibiomedic").warranty("12 meses")
                .warrantyStartDate(java.time.LocalDate.of(2026, 3, 15))
                .warrantyEndDate(java.time.LocalDate.of(2027, 3, 15))
                .manual("Digital").periodicity("6")
                .build();
    }

    @Test
    @DisplayName("CA14: detecta productos existentes con cambios (UPDATE), sin cambios (UNCHANGED) y duplicados dentro del archivo (ERROR)")
    void validate_detectsUpdatesUnchangedAndInBatchDuplicates() {
        when(userRepository.findUserEntityByUsername("ingenieria")).thenReturn(Optional.of(superAdminUser));
        stubCommonCatalogs();

        Product existing1 = completeExistingProduct(50L, "SER-999", "PL-999", "Bogotá");
        Product existing2 = completeExistingProduct(51L, "SER-SAME", "PL-SAME", "Medellín");
        when(productRepository.findByCustomer(10L)).thenReturn(List.of(existing1, existing2));

        // Fila 2: coincide con existing1 pero cambió Sede (Bogotá -> Medellín) => UPDATE con diff explícito
        ProductImportRowRequest updateRow = new ProductImportRowRequest();
        updateRow.setRowNumber(2);
        updateRow.setProductName("Monitor Mindray");
        updateRow.setProductCode("SER-999");
        updateRow.setLocation("Medellín");
        updateRow.setCustomer("10");

        // Fila 3: coincide con existing2 y NO tiene cambios => UNCHANGED
        ProductImportRowRequest unchangedRow = new ProductImportRowRequest();
        unchangedRow.setRowNumber(3);
        unchangedRow.setProductName("Monitor Mindray");
        unchangedRow.setProductCode("SER-SAME");
        unchangedRow.setLocation("Medellín");
        unchangedRow.setCustomer("10");

        // Filas 4 y 5: placa duplicada dentro del mismo archivo (con serie NO APLICA) => fila 5 ERROR
        ProductImportRowRequest noAplica1 = validRow(4, "NO APLICA", "PL-777");
        ProductImportRowRequest noAplicaDupFile = validRow(5, "NO APLICA", "PL-777");

        ProductImportRequest req = new ProductImportRequest();
        req.setRows(List.of(updateRow, unchangedRow, noAplica1, noAplicaDupFile));

        ProductImportResponse res = importService.validate(req, "ingenieria");

        assertEquals(1, res.getUpdateCount());
        assertEquals(1, res.getUnchangedCount());
        assertEquals(1, res.getValidCount());
        assertEquals(1, res.getErrorCount());

        assertEquals("UPDATE", res.getRows().get(0).getStatus());
        assertEquals(50L, res.getRows().get(0).getMatchedProductId());
        assertEquals("Bogotá", res.getRows().get(0).getChanges().get("location").get("before"));
        assertEquals("Medellín", res.getRows().get(0).getChanges().get("location").get("after"));

        assertEquals("UNCHANGED", res.getRows().get(1).getStatus());
        assertEquals("VALID", res.getRows().get(2).getStatus());
        assertEquals("ERROR", res.getRows().get(3).getStatus());
        assertTrue(res.getRows().get(3).getErrors().containsKey("licensePlate"));
    }

    @Test
    @DisplayName("CA14/CA16: commit aplica actualizaciones parciales sin borrar otros campos y crea nuevos en el mismo lote")
    void commit_updatesExistingAndCreatesNewInSameBatch() {
        when(userRepository.findUserEntityByUsername("ingenieria")).thenReturn(Optional.of(superAdminUser));
        stubCommonCatalogs();

        Product existing = completeExistingProduct(50L, "SER-EXIST", "PL-EXIST", "Bogotá");
        existing.setProductName("Monitor Antiguo");
        when(productRepository.findByCustomer(10L)).thenReturn(List.of(existing));
        when(productService.actualizarProducto(eq(50L), any(Product.class))).thenReturn(existing);
        when(productService.guardarProductoConContrato(any(Product.class), eq(10L))).thenAnswer(inv -> {
            Product p = inv.getArgument(0);
            p.setId(801L);
            return p;
        });

        ProductImportRowRequest updateRow = new ProductImportRowRequest();
        updateRow.setRowNumber(2);
        updateRow.setProductName("Monitor Actualizado");
        updateRow.setProductCode("SER-EXIST");
        updateRow.setLocation("Medellín");
        updateRow.setCustomer("10");

        ProductImportRowRequest createRow = validRow(3, "SER-NUEVO", "PL-NEW");

        ProductImportRequest req = new ProductImportRequest();
        req.setIdempotencyKey("upsert-batch-1");
        req.setRows(List.of(updateRow, createRow));

        ProductImportResponse res = importService.commit(req, "ingenieria");

        assertEquals(1, res.getUpdatedCount());
        assertEquals(1, res.getCreatedCount());
        assertEquals("UPDATED", res.getRows().get(0).getStatus());
        assertEquals("CREATED", res.getRows().get(1).getStatus());
        verify(productService, times(1)).actualizarProducto(eq(50L), any(Product.class));
        verify(productService, times(1)).guardarProductoConContrato(any(Product.class), eq(10L));
    }

    @Test
    @DisplayName("CA12/CA14: UPDATE valida formatos inválidos si vienen en el Excel y exige los 4 obligatorios en el resultante")
    void validate_enforcesRequiredAndFormatOnUpdate() {
        when(userRepository.findUserEntityByUsername("ingenieria")).thenReturn(Optional.of(superAdminUser));
        stubCommonCatalogs();

        // Producto existente sin campos opcionales (voltaje/fecha) pero con Marca/Modelo/Serie/Nombre completos
        Product existingWithoutOptionals = completeExistingProduct(60L, "SER-UPD-ERR", "PL-UPD", "Bogotá");
        existingWithoutOptionals.setVoltage(null);
        existingWithoutOptionals.setPurchaseDate(null);
        when(productRepository.findByCustomer(10L)).thenReturn(List.of(existingWithoutOptionals));

        ProductImportRowRequest updRow = new ProductImportRowRequest();
        updRow.setRowNumber(2);
        updRow.setProductName("Monitor Actualizado");
        updRow.setProductCode("SER-UPD-ERR");
        updRow.setBookValue("-500"); // formato inválido
        updRow.setCustomer("10");

        ProductImportRequest req = new ProductImportRequest();
        req.setRows(List.of(updRow));

        ProductImportResponse res = importService.validate(req, "ingenieria");

        assertEquals(0, res.getUpdateCount());
        assertEquals(1, res.getErrorCount());
        Map<String, String> errs = res.getRows().get(0).getErrors();
        assertFalse(errs.containsKey("voltage"));
        assertFalse(errs.containsKey("purchaseDate"));
        assertTrue(errs.containsKey("bookValue"));
    }

    @Test
    @DisplayName("CA19: ADMIN no puede importar productos para un cliente ajeno manipulando la petición")
    void validate_blocksCrossCustomerImportForAdmin() {
        when(userRepository.findUserEntityByUsername("admin_norte")).thenReturn(Optional.of(adminUserA));
        stubCommonCatalogs();

        ProductImportRowRequest foreignRow = validRow(2, "SER-100", "PL-100");
        foreignRow.setCustomer("20"); // intenta importar a Hospital Sur

        ProductImportRequest req = new ProductImportRequest();
        req.setRows(List.of(foreignRow));

        ProductImportResponse res = importService.validate(req, "admin_norte");

        assertEquals(0, res.getValidCount());
        assertEquals(1, res.getErrorCount());
        assertTrue(res.getRows().get(0).getErrors().containsKey("customer"));
    }

    @Test
    @DisplayName("CA15, CA16, CA17: commit guarda filas válidas por transacción individual, distingue fallos parciales y evita duplicar en reintentos")
    void commit_savesPerRowHandlesPartialFailureAndIdempotency() {
        when(userRepository.findUserEntityByUsername("ingenieria")).thenReturn(Optional.of(superAdminUser));
        stubCommonCatalogs();

        when(productService.guardarProductoConContrato(any(Product.class), eq(10L)))
                .thenAnswer(inv -> {
                    Product p = inv.getArgument(0);
                    if ("SER-FAIL".equals(p.getProductCode())) {
                        throw new RuntimeException("Error simulado de BD");
                    }
                    p.setId(700L);
                    return p;
                });

        ProductImportRowRequest row1 = validRow(2, "SER-OK-1", "PL-1");
        ProductImportRowRequest row2 = validRow(3, "SER-FAIL", "PL-2");
        ProductImportRowRequest row3 = validRow(4, "SER-EXCL", "PL-3");
        row3.setExcluded(true);

        ProductImportRequest req = new ProductImportRequest();
        req.setIdempotencyKey("import-key-abc-123");
        req.setRows(List.of(row1, row2, row3));

        ProductImportResponse first = importService.commit(req, "ingenieria");
        assertFalse(first.isDryRun());
        assertFalse(first.isReplayed());
        assertEquals(1, first.getCreatedCount());
        assertEquals(1, first.getFailedCount());
        assertEquals(1, first.getExcludedCount());
        assertEquals("CREATED", first.getRows().get(0).getStatus());
        assertEquals(700L, first.getRows().get(0).getProductId());
        assertEquals("FAILED", first.getRows().get(1).getStatus());
        assertEquals("EXCLUDED", first.getRows().get(2).getStatus());

        // Reintento con la misma idempotencyKey no debe volver a invocar guardarProductoConContrato
        ProductImportResponse retry = importService.commit(req, "ingenieria");
        assertTrue(retry.isReplayed());
        assertEquals(1, retry.getCreatedCount());
        verify(productService, times(2)).guardarProductoConContrato(any(), eq(10L));
    }

    @Test
    @DisplayName("Permite importar para un cliente sin contrato previo (el contrato se crea automáticamente al guardar)")
    void validate_allowsCustomerWithoutExistingContrato() {
        when(userRepository.findUserEntityByUsername("ingenieria")).thenReturn(Optional.of(superAdminUser));
        stubCommonCatalogs();
        when(productRepository.findByCustomer(20L)).thenReturn(Collections.emptyList());

        ProductImportRowRequest rowForB = validRow(2, "SER-B-001", "PL-B-001");
        rowForB.setCustomer(null);

        ProductImportRequest req = new ProductImportRequest();
        req.setDefaultCustomerId(20L); // Hospital Sur sin contrato previo
        req.setRows(List.of(rowForB));

        ProductImportResponse res = importService.validate(req, "ingenieria");

        assertEquals(1, res.getValidCount());
        assertEquals(0, res.getErrorCount());
        assertEquals("VALID", res.getRows().get(0).getStatus());
    }

    @Test
    @DisplayName("El rol USER no tiene permiso para validar ni confirmar importación de equipos")
    void validate_blocksUserRoleFromImporting() {
        RoleEntity userRole = RoleEntity.builder().id(4L).roleEnum(RoleEnum.USER).build();
        UserEntity basicUser = UserEntity.builder()
                .id(3L).username("usuario_basico").customer(customerA)
                .roles(new HashSet<>(Set.of(userRole))).build();
        when(userRepository.findUserEntityByUsername("usuario_basico")).thenReturn(Optional.of(basicUser));

        ProductImportRequest req = new ProductImportRequest();
        req.setRows(List.of(validRow(2, "SER-U-001", "PL-U-001")));

        assertThrows(org.springframework.security.access.AccessDeniedException.class,
                () -> importService.validate(req, "usuario_basico"));
    }

    @Test
    @DisplayName("Si una columna mapeada (ej. Estado) viene vacía al actualizar un producto existente, limpia el campo para que quede pendiente")
    void commit_clearsMappedFieldWhenCellIsBlankOnExistingProduct() {
        when(userRepository.findUserEntityByUsername("ingenieria")).thenReturn(Optional.of(superAdminUser));
        stubCommonCatalogs();

        Product existing = completeExistingProduct(55L, "00012345", "00456", "Medellín");
        when(productRepository.findByCustomer(10L)).thenReturn(List.of(existing));
        when(productService.actualizarProductoImportado(eq(55L), any(Product.class), anySet())).thenAnswer(inv -> {
            Product incoming = inv.getArgument(1);
            existing.setStatus(incoming.getStatus());
            return existing;
        });

        ProductImportRowRequest rowWithoutStatus = validRow(2, "00012345", "00456");
        rowWithoutStatus.setStatus(""); // se borró Estado en la plantilla

        ProductImportRequest req = new ProductImportRequest();
        req.setIdempotencyKey("clear-status-1");
        req.setMappedFields(List.of("productName", "brand", "model", "productCode", "licensePlate", "status"));
        req.setRows(List.of(rowWithoutStatus));

        ProductImportResponse valRes = importService.validate(req, "ingenieria");
        assertEquals(1, valRes.getUpdateCount());
        assertEquals("UPDATE", valRes.getRows().get(0).getStatus());
        assertTrue(valRes.getRows().get(0).getChanges().containsKey("status"));
        assertEquals("2", valRes.getRows().get(0).getChanges().get("status").get("before"));
        assertEquals("", valRes.getRows().get(0).getChanges().get("status").get("after"));

        ProductImportResponse commitRes = importService.commit(req, "ingenieria");
        assertEquals(1, commitRes.getUpdatedCount());
        verify(productService).actualizarProductoImportado(eq(55L), argThat(p -> p.getStatus() == null), anySet());
    }

    @Test
    @DisplayName("Producto nuevo importado sin Estado guarda status null (no inventa Activo) para quedar en pendientes")
    void commit_newProductWithoutStatusSavesNullStatus() {
        when(userRepository.findUserEntityByUsername("ingenieria")).thenReturn(Optional.of(superAdminUser));
        stubCommonCatalogs();
        when(productService.guardarProductoConContrato(any(Product.class), eq(10L))).thenAnswer(inv -> inv.getArgument(0));

        ProductImportRowRequest minimal = new ProductImportRowRequest();
        minimal.setRowNumber(2);
        minimal.setProductName("Monitor Basico");
        minimal.setBrand("MINDRAY");
        minimal.setModel("MEC1200");
        minimal.setProductCode("SER-NO-STATUS");
        minimal.setCustomer("10");

        ProductImportRequest req = new ProductImportRequest();
        req.setIdempotencyKey("new-no-status-1");
        req.setRows(List.of(minimal));

        ProductImportResponse res = importService.commit(req, "ingenieria");
        assertEquals(1, res.getCreatedCount());
        verify(productService).guardarProductoConContrato(argThat(p -> p.getStatus() == null), eq(10L));
    }
}
