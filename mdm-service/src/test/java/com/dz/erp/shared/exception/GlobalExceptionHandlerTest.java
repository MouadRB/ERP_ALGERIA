package com.dz.erp.shared.exception;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.support.StaticMessageSource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.*;

import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Client mistakes must answer 4xx with the usual ApiResult body, not 500. */
class GlobalExceptionHandlerTest {

    @RestController
    static class Probe {
        @PostMapping("/body") Map<String, Object> body(@RequestBody Map<String, Object> b) { return b; }
        @PostMapping("/header") String header(@RequestHeader("Idempotency-Key") String key) { return key; }
        @GetMapping("/items/{id}") String item(@PathVariable UUID id) { return id.toString(); }
        @GetMapping("/search") String search(@RequestParam String q) { return q; }
        @GetMapping("/stale") void stale() { throw new ObjectOptimisticLockingFailureException("Order", "o-1"); }
        @GetMapping("/duplicate") void duplicate() { throw new DataIntegrityViolationException("duplicate key value violates unique constraint"); }
        @GetMapping("/boom") void boom() { throw new IllegalStateException("bug"); }
    }

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        var messages = new StaticMessageSource();
        // MockMvc requests are in English; the handler resolves messages for the request's locale.
        for (Locale locale : new Locale[] {Locale.ENGLISH, Locale.getDefault()}) {
            messages.addMessage("error.bad.request", locale, "Bad request");
            messages.addMessage("error.conflict", locale, "Conflict");
            messages.addMessage("error.not.found", locale, "Not found");
            messages.addMessage("error.method.not.allowed", locale, "Method not allowed");
            messages.addMessage("error.internal", locale, "Internal server error");
        }
        mvc = MockMvcBuilders.standaloneSetup(new Probe())
                .setControllerAdvice(new GlobalExceptionHandler(messages))
                .build();
    }

    @Test
    void malformedJsonIs400() throws Exception {
        mvc.perform(post("/body").contentType(MediaType.APPLICATION_JSON).content("{not json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.errors.body").value("unreadable"));
    }

    @Test
    void missingHeaderIs400() throws Exception {
        mvc.perform(post("/header"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors['Idempotency-Key']").value("required"));
    }

    @Test
    void nonUuidIdIs400() throws Exception {
        mvc.perform(get("/items/not-a-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.id").value("invalid"));
    }

    @Test
    void missingQueryParameterIs400() throws Exception {
        mvc.perform(get("/search")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.q").value("required"));
    }

    @Test
    void staleVersionIs409() throws Exception {
        mvc.perform(get("/stale")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Conflict"));
    }

    @Test
    void duplicateKeyIs409() throws Exception {
        mvc.perform(get("/duplicate")).andExpect(status().isConflict());
    }

    @Test
    void springClientErrorsKeepTheirStatus() throws Exception {
        mvc.perform(get("/no-such-path")).andExpect(status().isNotFound());
        mvc.perform(post("/items/x")).andExpect(status().isMethodNotAllowed());
    }

    @Test
    void realBugsAreStill500() throws Exception {
        mvc.perform(get("/boom")).andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.message").value("Internal server error"));
    }
}
