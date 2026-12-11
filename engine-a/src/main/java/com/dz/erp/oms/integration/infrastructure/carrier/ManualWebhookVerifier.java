package com.dz.erp.oms.integration.infrastructure.carrier;

import com.dz.erp.oms.integration.domain.model.CarrierEvent;
import com.dz.erp.oms.integration.domain.model.NormalizedCarrierEvent;
import com.dz.erp.oms.integration.domain.port.CarrierWebhookVerifier;
import com.dz.erp.shared.exception.BusinessException;
import com.dz.erp.shared.exception.ErrorCode;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.dz.erp.oms.integration.infrastructure.carrier.base.HmacSignatureUtil;
import lombok.extern.slf4j.Slf4j;
import lombok.SneakyThrows;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.Map;

/**
 * Webhook verifier for the manual / fallback carrier, and the verifier used by
 * operator-driven "simulate event" calls in lower environments.
 *
 * <p>Authenticates with a shared secret passed in the {@code X-Manual-Secret} header.
 * The secret has no default: when {@code oms.integration.manual.webhook-secret} is unset,
 * every manual webhook is rejected.
 * Payload shape (JSON):
 * <pre>
 * {
 *   "eventId": "...",
 *   "trackingNumber": "...",
 *   "event": "PICKED_UP|IN_TRANSIT|DELIVERED|FAILED",
 *   "reasonCode": "...",
 *   "reasonMessage": "...",
 *   "occurredAt": "2025-01-01T10:15:00"
 * }
 * </pre>
 */
@Slf4j
@Component
public class ManualWebhookVerifier implements CarrierWebhookVerifier {

    static final String SECRET_HEADER = "X-Manual-Secret";
    static final int MIN_SECRET_LENGTH = 32;
    private static final String SECRET_PROPERTY = "oms.integration.manual.webhook-secret";

    private final ObjectMapper json;

    /** Null when no secret is configured: every manual webhook is then rejected. */
    private final String expectedSecret;

    public ManualWebhookVerifier(ObjectMapper json,
            @Value("${" + SECRET_PROPERTY + ":}") String expectedSecret) {
        this.json = json;
        if (expectedSecret == null || expectedSecret.isBlank()) {
            log.warn("{} is not set: manual carrier webhooks are disabled", SECRET_PROPERTY);
            this.expectedSecret = null;
        } else if (expectedSecret.length() < MIN_SECRET_LENGTH) {
            throw new IllegalStateException(SECRET_PROPERTY + " must be at least "
                    + MIN_SECRET_LENGTH + " characters");
        } else {
            this.expectedSecret = expectedSecret;
        }
    }

    @Override
    public String carrierCode() { return ManualCarrierAdapter.CODE; }

    @Override
    @SneakyThrows
    public NormalizedCarrierEvent verifyAndNormalize(Map<String, String> headers, String rawBody) {
        var provided = headers.get(SECRET_HEADER);
        if (provided == null) provided = headers.get(SECRET_HEADER.toLowerCase());
        if (expectedSecret == null || !HmacSignatureUtil.safeEquals(provided, expectedSecret)) {
            throw new BusinessException(ErrorCode.OMS_CARRIER_WEBHOOK_SIGNATURE_INVALID, carrierCode());
        }
        JsonNode node = json.readTree(rawBody);
        LocalDateTime at = node.hasNonNull("occurredAt")
                ? LocalDateTime.parse(node.get("occurredAt").asText())
                : LocalDateTime.now();
        return new NormalizedCarrierEvent(
                carrierCode(),
                node.get("eventId").asText(),
                node.get("trackingNumber").asText(),
                CarrierEvent.valueOf(node.get("event").asText()),
                node.hasNonNull("reasonCode") ? node.get("reasonCode").asText() : null,
                node.hasNonNull("reasonMessage") ? node.get("reasonMessage").asText() : null,
                at);
    }
}
