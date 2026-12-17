package com.app.starter1.controllers;

import com.app.starter1.dto.IncompleteProductDTO;
import com.app.starter1.persistence.entity.Customer;
import com.app.starter1.persistence.entity.Product;
import com.app.starter1.persistence.entity.RoleEntity;
import com.app.starter1.persistence.entity.RoleEnum;
import com.app.starter1.persistence.entity.UserEntity;
import com.app.starter1.persistence.repository.CustomerRepository;
import com.app.starter1.persistence.repository.ProductRepository;
import com.app.starter1.persistence.repository.ReportRepository;
import com.app.starter1.persistence.repository.SolicitudRepository;
import com.app.starter1.persistence.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DashboardControllerTest {

    @Mock
    private SolicitudRepository solicitudRepository;

    @Mock
    private CustomerRepository customerRepository;

    @Mock
    private ProductRepository productRepository;

    @Mock
    private ReportRepository reportRepository;

    @Mock
    private UserRepository userRepository;

    private DashboardController controller;

    @BeforeEach
    void setUp() {
        controller = new DashboardController(
                solicitudRepository,
                customerRepository,
                productRepository,
                reportRepository,
                userRepository
        );
    }

    @Test
    void superadminSeesIncompleteProductsAcrossCustomersAndExcludesCompleteOnes() {
        UserEntity superadmin = userWithRole(RoleEnum.SUPERADMIN, null, "superadmin");
        when(userRepository.findUserEntityByUsername("superadmin")).thenReturn(Optional.of(superadmin));

        Product minimalImported = Product.builder()
                .id(15L)
                .productName("Monitor de signos")
                .brand("MINDRAY")
                .model("MEC1200")
                .productCode("SN-001")
                .status(null)
                .customer(10L)
                .build();

        Product completeProduct = buildCompleteProduct(16L, 20L);

        when(productRepository.findAll()).thenReturn(List.of(minimalImported, completeProduct));
        when(customerRepository.findAll()).thenReturn(List.of(
                Customer.builder().id(10L).name("Clinica Norte").build(),
                Customer.builder().id(20L).name("Hospital Sur").build()
        ));

        ResponseEntity<List<IncompleteProductDTO>> response = controller.getIncompleteProducts(
                null,
                new UsernamePasswordAuthenticationToken("superadmin", "pass")
        );

        assertEquals(200, response.getStatusCode().value());
        List<IncompleteProductDTO> body = response.getBody();
        assertNotNull(body);
        assertEquals(1, body.size());

        IncompleteProductDTO dto = body.get(0);
        assertEquals(15L, dto.getId());
        assertEquals("Clinica Norte", dto.getCustomerName());
        assertEquals(25, dto.getTotalRequired());
        assertEquals(20, dto.getMissingCount());
        assertTrue(dto.getMissingFields().contains("Estado"));
        assertTrue(dto.getMissingFields().contains("Placa"));
        assertTrue(dto.getMissingFields().contains("Valor contable"));
        assertFalse(dto.getMissingFields().contains("Marca"));
    }

    @Test
    void adminIsStrictlyIsolatedToOwnCustomerIgnoringQueryCustomerId() {
        Customer ownCustomer = Customer.builder().id(10L).name("Clinica Norte").build();
        UserEntity admin = userWithRole(RoleEnum.ADMIN, ownCustomer, "admin10");
        when(userRepository.findUserEntityByUsername("admin10")).thenReturn(Optional.of(admin));

        Product ownIncomplete = Product.builder()
                .id(30L)
                .productName("Bomba Infusion")
                .brand("BBRAUN")
                .model("Compact")
                .productCode("SN-30")
                .status("2")
                .customer(10L)
                .build();

        when(productRepository.findByCustomer(10L)).thenReturn(List.of(ownIncomplete));
        when(customerRepository.findAll()).thenReturn(List.of(ownCustomer));

        ResponseEntity<List<IncompleteProductDTO>> response = controller.getIncompleteProducts(
                99L,
                new UsernamePasswordAuthenticationToken("admin10", "pass")
        );

        assertEquals(200, response.getStatusCode().value());
        List<IncompleteProductDTO> body = response.getBody();
        assertNotNull(body);
        assertEquals(1, body.size());
        assertEquals(30L, body.get(0).getId());
        assertEquals(19, body.get(0).getMissingCount());

        verify(productRepository).findByCustomer(10L);
        verify(productRepository, never()).findAll();
        verify(productRepository, never()).findByCustomer(99L);
    }

    private UserEntity userWithRole(RoleEnum roleEnum, Customer customer, String username) {
        RoleEntity role = RoleEntity.builder().roleEnum(roleEnum).build();
        return UserEntity.builder()
                .username(username)
                .roles(Set.of(role))
                .customer(customer)
                .build();
    }

    private Product buildCompleteProduct(Long id, Long customerId) {
        return Product.builder()
                .id(id)
                .productType(1L)
                .productCode("SN-COMPLETE")
                .productName("Ecografo")
                .brand("GE")
                .model("Voluson")
                .licensePlate("PL-100")
                .productClass("")
                .classification("1")
                .status("2")
                .invimaRegister("2020DM-0001")
                .origin("IIB")
                .voltage("110V")
                .power("120W")
                .frequency("60Hz")
                .amperage("1.5A")
                .datosMetrologicos("")
                .purchaseDate(LocalDate.of(2024, 1, 10))
                .bookValue(0L)
                .supplier("Proveedor SA")
                .customer(customerId)
                .warranty("12 meses")
                .warrantyStartDate(LocalDate.of(2024, 1, 10))
                .warrantyEndDate(LocalDate.of(2025, 1, 10))
                .manual("Si")
                .periodicity("2")
                .location("Medellin")
                .placement("UCI")
                .build();
    }
}
