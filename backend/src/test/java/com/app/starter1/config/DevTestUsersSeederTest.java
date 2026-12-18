package com.app.starter1.config;

import com.app.starter1.persistence.entity.Customer;
import com.app.starter1.persistence.entity.RoleEntity;
import com.app.starter1.persistence.entity.RoleEnum;
import com.app.starter1.persistence.entity.UserEntity;
import com.app.starter1.persistence.repository.CustomerRepository;
import com.app.starter1.persistence.repository.RoleRepository;
import com.app.starter1.persistence.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DevTestUsersSeederTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private RoleRepository roleRepository;
    @Mock
    private CustomerRepository customerRepository;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    @Test
    void seedsFourVerifiedUsersPerAllowedRoleForTargetCustomerAndNeverCreatesSuperAdmin() {
        when(roleRepository.findAll()).thenReturn(List.of(
                RoleEntity.builder().id(1L).roleEnum(RoleEnum.SUPERADMIN).build(),
                RoleEntity.builder().id(2L).roleEnum(RoleEnum.BIOMEDICAL).build(),
                RoleEntity.builder().id(3L).roleEnum(RoleEnum.ADMIN).build(),
                RoleEntity.builder().id(4L).roleEnum(RoleEnum.USER).build()
        ));
        Customer target = Customer.builder().id(25L).name("prueba_diciembre_2026").status(true).build();
        when(customerRepository.findAll()).thenReturn(List.of(target));
        when(userRepository.findUserEntityByUsername(any())).thenReturn(Optional.empty());
        when(userRepository.findUserEntityByEmail(any())).thenReturn(Optional.empty());
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        DevTestUsersSeeder seeder = new DevTestUsersSeeder(
                userRepository, roleRepository, customerRepository, passwordEncoder
        );
        seeder.run();

        ArgumentCaptor<UserEntity> captor = ArgumentCaptor.forClass(UserEntity.class);
        verify(userRepository, times(12)).save(captor.capture());

        List<UserEntity> saved = captor.getAllValues();
        assertEquals(12, saved.size());
        for (UserEntity u : saved) {
            assertTrue(u.isEnabled());
            assertTrue(u.isAccountNoExpired());
            assertTrue(u.isAccountNoLocked());
            assertTrue(u.isCredentialNoExpired());
            assertEquals("", u.getVerificationToken());
            assertEquals(25L, u.getCustomer().getId());
            assertEquals("prueba_diciembre_2026", u.getCustomer().getName());
            assertTrue(passwordEncoder.matches("Gm2Test2026*", u.getPassword()));
            assertFalse(u.getRoles().stream().anyMatch(r -> r.getRoleEnum() == RoleEnum.SUPERADMIN));
        }
    }
}
