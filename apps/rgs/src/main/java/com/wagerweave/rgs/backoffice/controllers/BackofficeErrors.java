package com.wagerweave.rgs.backoffice.controllers;

import io.grpc.StatusRuntimeException;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice(assignableTypes = BackofficeController.class)
@ConditionalOnProperty(name = "rgs.backoffice.enabled", havingValue = "true")
class BackofficeErrors {

    @ExceptionHandler(ResponseStatusException.class)
    ProblemDetail request(ResponseStatusException error) {
        return error.getBody();
    }

    @ExceptionHandler(StatusRuntimeException.class)
    ProblemDetail rgs(StatusRuntimeException error) {
        return switch (error.getStatus().getCode()) {
            case INVALID_ARGUMENT ->
                ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Invalid filter or cursor.");
            case NOT_FOUND ->
                ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "The requested record was not found.");
            default -> ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR,
                    "The RGS could not read this record.");
        };
    }

}
