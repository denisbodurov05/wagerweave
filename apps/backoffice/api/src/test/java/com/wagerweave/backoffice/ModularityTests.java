package com.wagerweave.backoffice;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;

class ModularityTests {

    @Test
    void modulesExposeOnlyTheirDeclaredApis() {
        ApplicationModules modules = ApplicationModules.of(BackofficeApplication.class);
        assertThat(modules.stream().map(module -> module.getIdentifier().toString())).containsExactlyInAnyOrder("auth",
                "catalog", "limits", "operators", "promotions", "reporting", "rgs", "rounds", "transport");
        modules.verify();
    }

}
