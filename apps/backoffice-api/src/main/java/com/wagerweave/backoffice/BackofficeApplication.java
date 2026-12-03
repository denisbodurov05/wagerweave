package com.wagerweave.backoffice;

import java.net.URI;
import java.util.Map;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;
import org.springframework.modulith.Modulithic;

@Modulithic
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class BackofficeApplication {

    public static void main(String[] args) {
        String address = System.getenv().getOrDefault("BACKOFFICE_ADDR", "127.0.0.1:9095");
        URI listener = URI.create("http://" + address);
        if (listener.getHost() == null || listener.getPort() < 0 || !listener.getRawAuthority().equals(address)
                || listener.getUserInfo() != null) {
            throw new IllegalArgumentException("BACKOFFICE_ADDR must be a host and port");
        }

        SpringApplication app = new SpringApplication(BackofficeApplication.class);
        app.setDefaultProperties(Map.of("server.address", listener.getHost(), "server.port", listener.getPort()));
        app.run(args);
    }

}
