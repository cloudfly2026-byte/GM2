package com.app.starter1.config;

import com.app.starter1.persistence.entity.Customer;
import com.app.starter1.persistence.entity.RoleEntity;
import com.app.starter1.persistence.entity.RoleEnum;
import com.app.starter1.persistence.entity.UserEntity;
import com.app.starter1.persistence.repository.CustomerRepository;
import com.app.starter1.persistence.repository.RoleRepository;
import com.app.starter1.persistence.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Inicializador idempotente exclusivo para el perfil "dev" (gm2dev).
 * No crea ningún SUPERADMIN adicional (el SUPERADMIN único existente permanece en Equibiomedic).
 * Crea/valida usuarios de prueba para la empresa "prueba_diciembre_2026" en los roles permitidos (BIOMEDICAL, ADMIN, USER).
 */
@Component
@Profile("dev")
@RequiredArgsConstructor
public class DevTestUsersSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DevTestUsersSeeder.class);
    private static final String DEFAULT_TEST_PASSWORD = "Gm2Test2026*";
    private static final String TARGET_CUSTOMER_NAME = "prueba_diciembre_2026";

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final CustomerRepository customerRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) {
        // Si en algún arranque previo se hubiera creado qa_superadmin, eliminarlo para respetar el SUPERADMIN único de Equibiomedic
        userRepository.findUserEntityByUsername("qa_superadmin").ifPresent(extraSuper -> {
            if (extraSuper.getRoles() != null) {
                extraSuper.getRoles().clear();
            }
            userRepository.delete(extraSuper);
        });

        Map<RoleEnum, RoleEntity> rolesByEnum = new HashMap<>();
        for (RoleEntity role : roleRepository.findAll()) {
            if (role.getRoleEnum() != null) {
                rolesByEnum.put(role.getRoleEnum(), role);
            }
        }
        for (RoleEnum roleEnum : List.of(RoleEnum.BIOMEDICAL, RoleEnum.ADMIN, RoleEnum.USER)) {
            if (!rolesByEnum.containsKey(roleEnum)) {
                RoleEntity created = roleRepository.save(RoleEntity.builder()
                        .roleEnum(roleEnum)
                        .permissionList(new HashSet<>())
                        .build());
                rolesByEnum.put(roleEnum, created);
            }
        }

        Customer targetCustomer = resolveOrCreateActiveCustomer(TARGET_CUSTOMER_NAME, "900202612-0");

        // 4 usuarios por cada rol permitido (BIOMEDICAL, ADMIN, USER) en prueba_diciembre_2026
        for (int i = 1; i <= 4; i++) {
            upsertVerifiedTestUser(
                    "qa_biomedical_" + i,
                    "qa.biomedical" + i + "@gm2dev.local",
                    "Prueba Biomedico",
                    "QA " + i,
                    rolesByEnum.get(RoleEnum.BIOMEDICAL),
                    targetCustomer
            );
            upsertVerifiedTestUser(
                    "qa_admin_" + i,
                    "qa.admin" + i + "@gm2dev.local",
                    "Prueba Admin",
                    "QA " + i,
                    rolesByEnum.get(RoleEnum.ADMIN),
                    targetCustomer
            );
            upsertVerifiedTestUser(
                    "qa_user_" + i,
                    "qa.user" + i + "@gm2dev.local",
                    "Prueba Usuario",
                    "QA " + i,
                    rolesByEnum.get(RoleEnum.USER),
                    targetCustomer
            );
        }

        log.info("DevTestUsersSeeder: usuarios verificados listos en '{}' (id={}) para BIOMEDICAL, ADMIN y USER (sin crear SUPERADMIN).",
                targetCustomer.getName(), targetCustomer.getId());
    }

    private Customer resolveOrCreateActiveCustomer(String expectedName, String fallbackNit) {
        List<Customer> customers = customerRepository.findAll();
        for (Customer c : customers) {
            if (c.getName() != null && c.getName().trim().equalsIgnoreCase(expectedName)) {
                if (Boolean.FALSE.equals(c.getStatus())) {
                    c.setStatus(true);
                    return customerRepository.save(c);
                }
                return c;
            }
        }
        return customerRepository.save(Customer.builder()
                .name(expectedName)
                .nit(fallbackNit)
                .status(true)
                .dateRegister(LocalDate.now())
                .build());
    }

    private void upsertVerifiedTestUser(
            String username,
            String email,
            String nombres,
            String apellidos,
            RoleEntity role,
            Customer customer
    ) {
        UserEntity user = userRepository.findUserEntityByUsername(username)
                .orElseGet(() -> userRepository.findUserEntityByEmail(email).orElseGet(UserEntity::new));

        user.setUsername(username);
        user.setEmail(email);
        user.setNombres(nombres);
        user.setApellidos(apellidos);
        user.setPassword(passwordEncoder.encode(DEFAULT_TEST_PASSWORD));
        user.setEnabled(true);
        user.setAccountNoExpired(true);
        user.setAccountNoLocked(true);
        user.setCredentialNoExpired(true);
        user.setVerificationToken("");
        user.setRecoveryToken(null);
        user.setCustomer(customer);
        user.setRoles(new HashSet<>(Set.of(role)));

        userRepository.save(user);
    }
}
