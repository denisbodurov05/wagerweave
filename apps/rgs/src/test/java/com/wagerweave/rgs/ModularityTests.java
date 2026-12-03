package com.wagerweave.rgs;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;

class ModularityTests {

    @Test
    void modulesExposeOnlyTheirDeclaredApis() {
        ApplicationModules modules = ApplicationModules.of(RgsApplication.class);
        assertThat(modules.stream().map(module -> module.getIdentifier().toString())).containsExactlyInAnyOrder("audit",
                "auth", "catalog", "engine", "limits", "operations", "rounds", "sessions", "transport", "wallet");
        modules.verify();
    }

}
