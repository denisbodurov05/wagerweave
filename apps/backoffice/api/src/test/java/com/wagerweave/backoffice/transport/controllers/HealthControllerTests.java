package com.wagerweave.backoffice.transport.controllers;

import com.wagerweave.backoffice.rgs.api.RgsOperations;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class HealthControllerTests {

    @Test
    void keepsLivenessHealthyAndUsesRgsReadinessForTheReadyProbe() {
        var upstream = mock(RgsOperations.class);
        var health = new HealthController(upstream);

        assertThat(health.liveness().getStatusCode()).isEqualTo(HttpStatus.OK);
        verifyNoInteractions(upstream);
        when(upstream.ready()).thenReturn(false, true);

        var unavailable = health.readiness();
        assertThat(unavailable.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        assertThat(unavailable.getBody()).containsEntry("ok", false);
        assertThat(unavailable.getHeaders().getCacheControl()).isEqualTo("no-store");
        var ready = health.readiness();
        assertThat(ready.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(ready.getBody()).containsEntry("ok", true);
    }

}
