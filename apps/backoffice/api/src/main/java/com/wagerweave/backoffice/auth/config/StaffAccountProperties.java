package com.wagerweave.backoffice.auth.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("backoffice.staff")
public record StaffAccountProperties(String username, String passwordHash, String permissions) {
}
