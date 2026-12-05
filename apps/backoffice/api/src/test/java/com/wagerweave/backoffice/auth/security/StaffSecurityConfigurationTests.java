package com.wagerweave.backoffice.auth.security;

import com.wagerweave.backoffice.auth.config.StaffAccountProperties;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class StaffSecurityConfigurationTests {

    private static final String PASSWORD_HASH = new BCryptPasswordEncoder(4).encode("test-only-password");

    @Test
    void createsAReadOnlyStaffAccountWhenNoWritePermissionsAreConfigured() {
        var account = StaffSecurityConfiguration
            .staffAccount(new StaffAccountProperties("  operator  ", PASSWORD_HASH, ""));

        assertEquals("operator", account.getUsername());
        assertEquals(PASSWORD_HASH, account.getPassword());
        assertEquals(Set.of(StaffPermissions.STAFF),
                account.getAuthorities().stream().map(GrantedAuthority::getAuthority).collect(Collectors.toSet()));
    }

    @Test
    void grantsOnlyTheConfiguredWritePermissions() {
        var account = StaffSecurityConfiguration.staffAccount(new StaffAccountProperties("operator", PASSWORD_HASH,
                "limits.manage, , promotions.manage,limits.manage"));

        assertEquals(Set.of(StaffPermissions.STAFF, StaffPermissions.LIMITS, StaffPermissions.PROMOTIONS),
                account.getAuthorities().stream().map(GrantedAuthority::getAuthority).collect(Collectors.toSet()));
        assertEquals(3, account.getAuthorities().size());
    }

    @ParameterizedTest
    @ValueSource(strings = { "limits.manage,unknown.manage", "ROLE_PROVIDER_STAFF", "LIMITS.MANAGE" })
    void rejectsUnknownPermissions(String permissions) {
        var properties = new StaffAccountProperties("operator", PASSWORD_HASH, permissions);

        assertThrows(IllegalStateException.class, () -> StaffSecurityConfiguration.staffAccount(properties));
    }

    @ParameterizedTest
    @ValueSource(strings = { "", "   ", "ops\naccount" })
    void rejectsInvalidStaffUsernames(String username) {
        var properties = new StaffAccountProperties(username, PASSWORD_HASH, "");

        assertThrows(IllegalStateException.class, () -> StaffSecurityConfiguration.staffAccount(properties));
    }

    @Test
    void rejectsAnUnhashedPassword() {
        var properties = new StaffAccountProperties("operator", "test-only-password", "");

        assertThrows(IllegalStateException.class, () -> StaffSecurityConfiguration.staffAccount(properties));
    }

}
