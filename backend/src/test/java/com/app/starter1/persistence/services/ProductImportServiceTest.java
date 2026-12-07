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
    @DisplayName("CA14: detecta duplicados por Cliente+Serie y por Cliente+Placa cuando serie es NO APLICA")
    void validate_detectsDuplicatesInDbAndInBatch() {
        when(userRepository.findUserEntityByUsername("ingenieria")).thenReturn(Optional.of(superAdminUser));
        stubCommonCatalogs();

        Product existing = Product.builder()
                .id(50L).customer(10L).productCode("SER-999").licensePlate("PL-999").build();
        when(productRepository.findByCustomer(10L)).thenReturn(List.of(existing));

        ProductImportRowRequest dupDb = validRow(2, "SER-999", "PL-100");
        ProductImportRowRequest noAplica1 = validRow(3, "NO APLICA", "PL-777");
        ProductImportRowRequest noAplicaDupFile = validRow(4, "NO APLICA", "PL-777");
        ProductImportRowRequest bothNoAplica = validRow(5, "NO APLICA", "NO APLICA");

        ProductImportRequest req = new ProductImportRequest();
        req.setRows(List.of(dupDb, noAplica1, noAplicaDupFile, bothNoAplica));

        ProductImportResponse res = importService.validate(req, "ingenieria");

        assertEquals("ERROR", res.getRows().get(0).getStatus());
        assertTrue(res.getRows().get(0).getErrors().containsKey("productCode"));
        assertEquals("VALID", res.getRows().get(1).getStatus());
        assertEquals("ERROR", res.getRows().get(2).getStatus());
        assertTrue(res.getRows().get(2).getErrors().containsKey("licensePlate"));
        assertEquals("VALID", res.getRows().get(3).getStatus());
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
}
