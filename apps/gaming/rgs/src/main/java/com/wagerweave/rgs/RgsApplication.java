package com.wagerweave.rgs;

import java.net.URI;
import java.util.Map;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;
import org.springframework.modulith.Modulithic;

@Modulithic
@SpringBootApplication(exclude = { DataSourceAutoConfiguration.class, UserDetailsServiceAutoConfiguration.class })
public class RgsApplication {

    public static void main(String[] args) {
        if (args.length > 0 && args[0].equals("db")) {
            SandboxDatabaseSetup.run(args);
            return;
        }
        String address = System.getenv().getOrDefault("RGS_ADDR", "127.0.0.1:9090");
        URI listener = URI.create("http://" + address);
        if (listener.getHost() == null || listener.getPort() < 0 || !listener.getRawAuthority().equals(address)
                || listener.getUserInfo() != null) {
            throw new IllegalArgumentException("RGS_ADDR must be a host and port");
        }

        SpringApplication app = new SpringApplication(RgsApplication.class);
        app.setDefaultProperties(Map.of("server.address", listener.getHost(), "server.port", listener.getPort()));
        app.run(args);
    }

}
