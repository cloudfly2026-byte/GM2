package com.app.starter1.controllers;

import com.app.starter1.dto.IncompleteProductDTO;
import com.app.starter1.dto.OverviewStats;
import com.app.starter1.persistence.entity.Customer;
import com.app.starter1.persistence.entity.Product;
import com.app.starter1.persistence.entity.UserEntity;
import com.app.starter1.persistence.repository.CustomerRepository;
import com.app.starter1.persistence.repository.ProductRepository;
import com.app.starter1.persistence.repository.ReportRepository;
import com.app.starter1.persistence.repository.SolicitudRepository;
import com.app.starter1.persistence.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/dashboard")
@RequiredArgsConstructor
public class DashboardController {

    public static final int TOTAL_REQUIRED_PRODUCT_FIELDS = 25;

    private final SolicitudRepository solicitudRepository;
    private final CustomerRepository customerRepository;
    private final ProductRepository productRepository;
    private final ReportRepository reportRepository;
    private final UserRepository userRepository;

    @GetMapping("/overview")
    public ResponseEntity<OverviewStats> getOverview(@RequestParam(name = "customerId", required = false) Long customerId) {
        long solicitudes;
        long clientes;
        long equipos;
        long reportes;

        if (customerId != null) {
            solicitudes = solicitudRepository.countByCustomerId(customerId);
            clientes = 1; // Un usuario normal solo gestiona su propio cliente
            equipos = productRepository.countByCustomer(customerId);
            reportes = reportRepository.countByCustomerId(customerId);
        } else {
            solicitudes = solicitudRepository.count();
            clientes = customerRepository.count();
            equipos = productRepository.count();
            reportes = reportRepository.count();
        }

        OverviewStats stats = new OverviewStats(solicitudes, clientes, equipos, reportes);
        return ResponseEntity.ok(stats);
    }

    @GetMapping("/incomplete-products")
    public ResponseEntity<List<IncompleteProductDTO>> getIncompleteProducts(
            @RequestParam(name = "customerId", required = false) Long customerId,
            Authentication authentication) {
        Long effectiveCustomerId = resolveEffectiveCustomerId(authentication, customerId);
        if (Boolean.FALSE.equals(hasCustomerAccess(authentication, effectiveCustomerId))) {
            return ResponseEntity.ok(List.of());
        }

        List<Product> candidates = effectiveCustomerId != null
                ? productRepository.findByCustomer(effectiveCustomerId)
                : productRepository.findAll();

        Map<Long, String> customerNames = new HashMap<>();
        for (Customer c : customerRepository.findAll()) {
            if (c.getId() != null) {
                customerNames.put(c.getId(), c.getName() != null ? c.getName() : "");
            }
        }

        List<IncompleteProductDTO> result = new ArrayList<>();
        candidates.stream()
                .sorted(Comparator.comparing(Product::getId, Comparator.nullsLast(Comparator.reverseOrder())))
                .forEach(product -> {
                    List<String> missing = getMissingRequiredFields(product);
                    if (!missing.isEmpty()) {
                        String customerName = product.getCustomer() != null
                                ? customerNames.getOrDefault(product.getCustomer(), "")
                                : "";
                        result.add(toIncompleteDTO(product, customerName, missing));
                    }
                });

        return ResponseEntity.ok(result);
    }

    private Long resolveEffectiveCustomerId(Authentication authentication, Long requestedCustomerId) {
        if (authentication == null || authentication.getName() == null) {
            return requestedCustomerId;
        }
        UserEntity user = userRepository.findUserEntityByUsername(authentication.getName()).orElse(null);
        if (user == null) {
            return requestedCustomerId;
        }
        boolean canAccessAllCustomers = user.getRoles() != null && user.getRoles().stream()
                .anyMatch(r -> r.getRoleEnum() != null
                        && ("SUPERADMIN".equals(r.getRoleEnum().name()) || "BIOMEDICAL".equals(r.getRoleEnum().name())));
        if (canAccessAllCustomers) {
            return requestedCustomerId;
        }
        return user.getCustomer() != null ? user.getCustomer().getId() : null;
    }

    private boolean hasCustomerAccess(Authentication authentication, Long effectiveCustomerId) {
        if (authentication == null || authentication.getName() == null) {
            return true;
        }
        UserEntity user = userRepository.findUserEntityByUsername(authentication.getName()).orElse(null);
        if (user == null) {
            return true;
        }
        boolean canAccessAllCustomers = user.getRoles() != null && user.getRoles().stream()
                .anyMatch(r -> r.getRoleEnum() != null
                        && ("SUPERADMIN".equals(r.getRoleEnum().name()) || "BIOMEDICAL".equals(r.getRoleEnum().name())));
        return canAccessAllCustomers || effectiveCustomerId != null;
    }

    static List<String> getMissingRequiredFields(Product product) {
        List<String> missing = new ArrayList<>();
        if (product == null) {
            return missing;
        }
        if (isBlank(product.getProductName())) missing.add("Nombre del equipo");
        if (isBlank(product.getBrand())) missing.add("Marca");
        if (isBlank(product.getModel())) missing.add("Modelo");
        if (isBlank(product.getProductCode())) missing.add("Número de serie");
        if (isBlank(product.getLicensePlate())) missing.add("Placa");
        if (isBlank(product.getLocation())) missing.add("Sede");
        if (isBlank(product.getPlacement())) missing.add("Ubicación");
        if (isBlank(product.getInvimaRegister())) missing.add("Registro INVIMA");
        if (isBlank(product.getOrigin())) missing.add("Clasificación del riesgo");
        if (product.getProductType() == null || product.getProductType() <= 0) missing.add("Tipo de dispositivo");
        if (isUnselectedSelect(product.getClassification())) missing.add("Clasificación");
        if (product.getCustomer() == null || product.getCustomer() <= 0) missing.add("Cliente");
        if (isUnselectedSelect(product.getStatus())) missing.add("Estado");
        if (isBlank(product.getVoltage())) missing.add("Voltaje");
        if (isBlank(product.getPower())) missing.add("Potencia");
        if (isBlank(product.getFrequency())) missing.add("Frecuencia");
        if (isBlank(product.getAmperage())) missing.add("Corriente");
        if (product.getPurchaseDate() == null) missing.add("Fecha de compra");
        if (product.getBookValue() == null) missing.add("Valor contable");
        if (isBlank(product.getSupplier())) missing.add("Proveedor");
        if (isBlank(product.getWarranty())) missing.add("Garantía");
        if (product.getWarrantyStartDate() == null) missing.add("Inicio de garantía");
        if (product.getWarrantyEndDate() == null) missing.add("Fin de garantía");
        if (isBlank(product.getManual())) missing.add("Manual");
        if (isUnselectedSelect(product.getPeriodicity())) missing.add("Periodicidad");
        return missing;
    }

    private static boolean isBlank(String value) {
        return value == null || value.trim().isEmpty();
    }

    private static boolean isUnselectedSelect(String value) {
        return isBlank(value) || "0".equals(value.trim());
    }

    private static IncompleteProductDTO toIncompleteDTO(Product p, String customerName, List<String> missing) {
        return IncompleteProductDTO.builder()
                .id(p.getId())
                .productType(p.getProductType())
                .productCode(p.getProductCode())
                .productName(p.getProductName())
                .brand(p.getBrand())
                .model(p.getModel())
                .licensePlate(p.getLicensePlate())
                .productClass(p.getProductClass())
                .classification(p.getClassification())
                .status(p.getStatus())
                .dateAdded(p.getDateAdded())
                .invimaRegister(p.getInvimaRegister())
                .origin(p.getOrigin())
                .voltage(p.getVoltage())
                .power(p.getPower())
                .frequency(p.getFrequency())
                .amperage(p.getAmperage())
                .datosMetrologicos(p.getDatosMetrologicos())
                .purchaseDate(p.getPurchaseDate())
                .bookValue(p.getBookValue())
                .supplier(p.getSupplier())
                .customer(p.getCustomer())
                .customerName(customerName)
                .warranty(p.getWarranty())
                .warrantyStartDate(p.getWarrantyStartDate())
                .warrantyEndDate(p.getWarrantyEndDate())
                .manual(p.getManual())
                .periodicity(p.getPeriodicity())
                .location(p.getLocation())
                .placement(p.getPlacement())
                .verification(p.getVerification())
                .image(p.getImage())
                .missingFields(missing)
                .missingCount(missing.size())
                .totalRequired(TOTAL_REQUIRED_PRODUCT_FIELDS)
                .build();
    }
}
