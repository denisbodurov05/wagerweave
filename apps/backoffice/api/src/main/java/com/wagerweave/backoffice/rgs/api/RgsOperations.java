package com.wagerweave.backoffice.rgs.api;

import org.springframework.http.HttpMethod;

public interface RgsOperations {

    <T> T read(String route, Class<T> responseType, Object... variables);

    <T> T write(HttpMethod method, String route, Object body, String staff, Class<T> responseType, Object... variables);

    boolean ready();

}
