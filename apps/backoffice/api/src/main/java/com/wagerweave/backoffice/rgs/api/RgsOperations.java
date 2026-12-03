package com.wagerweave.backoffice.rgs.api;

import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;

public interface RgsOperations {

    ResponseEntity<byte[]> read(String path, String query);

    ResponseEntity<byte[]> write(HttpMethod method, String path, byte[] body, String staff);

    boolean ready();

}
