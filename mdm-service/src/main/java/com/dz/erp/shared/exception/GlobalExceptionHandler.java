package com.dz.erp.shared.exception;

import com.dz.erp.shared.api.ApiResult;
import jakarta.validation.ConstraintViolationException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.MessageSource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@RestControllerAdvice
@RequiredArgsConstructor
public class GlobalExceptionHandler {

    private final MessageSource messageSource;

    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<ApiResult<Void>> handleBusiness(BusinessException ex) {
        var code = ex.getErrorCode();
        String message = resolve(code.getMessageKey(), ex.getMessageArgs());
        log.warn("Business error [{}]: {}", code, message);
        return ResponseEntity.status(code.getHttpStatus()).body(ApiResult.error(message));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiResult<Void>> handleValidation(MethodArgumentNotValidException ex) {
        Map<String, String> fieldErrors = ex.getBindingResult().getFieldErrors().stream()
                .collect(Collectors.toMap(
                        org.springframework.validation.FieldError::getField,
                        fe -> fe.getDefaultMessage() != null ? fe.getDefaultMessage() : "invalid",
                        (a, b) -> a));

        log.warn("Validation failed: {} errors", fieldErrors.size());
        return ResponseEntity.badRequest().body(ApiResult.error(resolve("error.bad.request"), fieldErrors));
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ApiResult<Void>> handleConstraint(ConstraintViolationException ex) {
        Map<String, String> fieldErrors = ex.getConstraintViolations().stream()
                .collect(Collectors.toMap(
                        cv -> cv.getPropertyPath().toString(),
                        cv -> cv.getMessage(),
                        (a, b) -> a));

        return ResponseEntity.badRequest().body(ApiResult.error(resolve("error.bad.request"), fieldErrors));
    }

    /** @PreAuthorize refusals. Without this, the catch-all below turned them into 500s. */
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiResult<Void>> handleAccessDenied(AccessDeniedException ex) {
        log.warn("Access denied: {}", ex.getMessage());
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ApiResult.error(resolve("error.forbidden")));
    }

    // ── Client mistakes: these used to fall through to the catch-all and answer 500 ──

    /** A body that is not valid JSON, or does not fit the command (wrong type, unknown enum value). */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiResult<Void>> handleUnreadable(HttpMessageNotReadableException ex) {
        log.warn("Unreadable request body: {}", ex.getMostSpecificCause().getMessage());
        return badRequest(Map.of("body", "unreadable"));
    }

    /** A path or query value of the wrong type, e.g. a non-UUID id or an unknown status. */
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ApiResult<Void>> handleTypeMismatch(MethodArgumentTypeMismatchException ex) {
        log.warn("Invalid value for '{}': {}", ex.getName(), ex.getValue());
        return badRequest(Map.of(ex.getName(), "invalid"));
    }

    @ExceptionHandler(MissingRequestHeaderException.class)
    public ResponseEntity<ApiResult<Void>> handleMissingHeader(MissingRequestHeaderException ex) {
        log.warn("Missing header: {}", ex.getHeaderName());
        return badRequest(Map.of(ex.getHeaderName(), "required"));
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<ApiResult<Void>> handleMissingParam(MissingServletRequestParameterException ex) {
        log.warn("Missing parameter: {}", ex.getParameterName());
        return badRequest(Map.of(ex.getParameterName(), "required"));
    }

    /** Someone else saved the record first: the version the client sent is stale. */
    @ExceptionHandler({OptimisticLockingFailureException.class, jakarta.persistence.OptimisticLockException.class})
    public ResponseEntity<ApiResult<Void>> handleOptimisticLock(Exception ex) {
        log.warn("Optimistic lock conflict: {}", ex.getMessage());
        return ResponseEntity.status(HttpStatus.CONFLICT).body(ApiResult.error(resolve("error.conflict")));
    }

    /** A unique (or foreign-key) constraint refused the write, e.g. a duplicate code. */
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ApiResult<Void>> handleIntegrity(DataIntegrityViolationException ex) {
        log.warn("Constraint violation: {}", ex.getMostSpecificCause().getMessage());
        return ResponseEntity.status(HttpStatus.CONFLICT).body(ApiResult.error(resolve("error.conflict")));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiResult<Void>> handleUnexpected(Exception ex) {
        // Spring MVC's own exceptions (unknown path, wrong method, unsupported media type…)
        // carry their status; keep it instead of reporting a server error.
        if (ex instanceof ErrorResponse er && er.getStatusCode().is4xxClientError()) {
            log.warn("Client error {}: {}", er.getStatusCode().value(), ex.getMessage());
            String key = switch (er.getStatusCode().value()) {
                case 404 -> "error.not.found";
                case 405 -> "error.method.not.allowed";
                default -> "error.bad.request";
            };
            return ResponseEntity.status(er.getStatusCode()).body(ApiResult.error(resolve(key)));
        }
        log.error("Unexpected error", ex);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(ApiResult.error(resolve("error.internal")));
    }

    private ResponseEntity<ApiResult<Void>> badRequest(Map<String, String> fieldErrors) {
        return ResponseEntity.badRequest().body(ApiResult.error(resolve("error.bad.request"), fieldErrors));
    }

    private String resolve(String key, Object... args) {
        return messageSource.getMessage(key, args, key, LocaleContextHolder.getLocale());
    }
}
