package com.wagerweave.backoffice.auth.controllers;

import com.wagerweave.backoffice.auth.security.StaffPermissions;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.TestingAuthenticationToken;

import static org.assertj.core.api.Assertions.assertThat;

class StaffSessionControllerTests {

    @Test
    void exposesTheSignedInUsernameAndOnlyItsSortedWritePermissions() {
        var access = new TestingAuthenticationToken("partner-support", null, StaffPermissions.PROMOTIONS,
                StaffPermissions.STAFF, StaffPermissions.OPERATORS);

        var session = new StaffSessionController().session(access);

        assertThat(session.username()).isEqualTo("partner-support");
        assertThat(session.permissions()).containsExactly(StaffPermissions.OPERATORS, StaffPermissions.PROMOTIONS);
    }

}
