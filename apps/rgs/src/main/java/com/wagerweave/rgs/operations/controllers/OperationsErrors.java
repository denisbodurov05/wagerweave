package com.wagerweave.rgs.operations.controllers;

import io.grpc.StatusRuntimeException;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice(basePackageClasses = OperationsController.class)
@ConditionalOnProperty(name = "rgs.operations.enabled", havingValue = "true")
class OperationsErrors {

    @ExceptionHandler(ResponseStatusException.class)
    ProblemDetail request(ResponseStatusException error) {
        return error.getBody();
    }

    @ExceptionHandler(StatusRuntimeException.class)
    ProblemDetail rgs(StatusRuntimeException error) {
        return switch (error.getStatus().getCode()) {
            case INVALID_ARGUMENT -> problem(HttpStatus.BAD_REQUEST, error);
            case NOT_FOUND -> problem(HttpStatus.NOT_FOUND, error);
            case ALREADY_EXISTS, FAILED_PRECONDITION -> problem(HttpStatus.CONFLICT, error);
            case PERMISSION_DENIED -> problem(HttpStatus.FORBIDDEN, error);
            case UNAVAILABLE -> ProblemDetail.forStatusAndDetail(HttpStatus.SERVICE_UNAVAILABLE,
                    "The game engine is unavailable. Try again when it is running.");
            default -> ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR,
                    "The RGS could not complete this request.");
        };
    }

    private static ProblemDetail problem(HttpStatus status, StatusRuntimeException error) {
        String description = error.getStatus().getDescription();
        return ProblemDetail.forStatusAndDetail(status, description == null ? status.getReasonPhrase() : description);
    }

}
