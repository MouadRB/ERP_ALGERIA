package com.dz.erp.oms.integration.infrastructure.carrier;

import com.dz.erp.oms.integration.domain.model.CarrierEvent;
import com.dz.erp.oms.integration.infrastructure.carrier.base.HmacSignatureUtil;
import com.dz.erp.oms.integration.infrastructure.carrier.ecotrack.EcotrackWebhookVerifier;
import com.dz.erp.oms.integration.infrastructure.carrier.maystro.MaystroWebhookVerifier;
import com.dz.erp.oms.integration.infrastructure.carrier.yalidine.YalidineWebhookVerifier;
import com.dz.erp.shared.exception.BusinessException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CarrierWebhookVerifierTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    @Nested
    class Manual {

        private static final String SECRET = "a".repeat(ManualWebhookVerifier.MIN_SECRET_LENGTH);
        private static final String BODY = """
                {"eventId":"e-1","trackingNumber":"T-1","event":"DELIVERED"}
                """;

        @ParameterizedTest
        @NullAndEmptySource
        @ValueSource(strings = {"   "})
        void rejectsEveryCallWhenNoSecretConfigured(String configured) {
            var verifier = new ManualWebhookVerifier(JSON, configured);

            // Including the old public default and an empty header.
            for (var provided : new String[]{"manual-secret", "", "anything"}) {
                assertThatThrownBy(() -> verifier.verifyAndNormalize(
                        Map.of(ManualWebhookVerifier.SECRET_HEADER, provided), BODY))
                        .isInstanceOf(BusinessException.class);
            }
        }

        @Test
        void refusesToStartWithShortSecret() {
            assertThatThrownBy(() -> new ManualWebhookVerifier(JSON, "manual-secret"))
                    .isInstanceOf(IllegalStateException.class);
        }

        @Test
        void rejectsWrongOrMissingSecret() {
            var verifier = new ManualWebhookVerifier(JSON, SECRET);

            assertThatThrownBy(() -> verifier.verifyAndNormalize(Map.of(), BODY))
                    .isInstanceOf(BusinessException.class);
            assertThatThrownBy(() -> verifier.verifyAndNormalize(
                    Map.of(ManualWebhookVerifier.SECRET_HEADER, "b".repeat(32)), BODY))
                    .isInstanceOf(BusinessException.class);
        }

        @Test
        void acceptsCorrectSecretInEitherHeaderCase() {
            var verifier = new ManualWebhookVerifier(JSON, SECRET);

            var evt = verifier.verifyAndNormalize(
                    Map.of(ManualWebhookVerifier.SECRET_HEADER.toLowerCase(), SECRET), BODY);

            assertThat(evt.event()).isEqualTo(CarrierEvent.DELIVERED);
            assertThat(evt.trackingNumber()).isEqualTo("T-1");
        }
    }

    @Nested
    class HmacCarriers {

        @ParameterizedTest
        @NullAndEmptySource
        @ValueSource(strings = {"   "})
        void enabledCarrierWithoutSecretFailsAtStartup(String secret) {
            assertThatThrownBy(() -> new YalidineWebhookVerifier(JSON, secret))
                    .isInstanceOf(IllegalStateException.class);
            assertThatThrownBy(() -> new MaystroWebhookVerifier(JSON, secret))
                    .isInstanceOf(IllegalStateException.class);
            assertThatThrownBy(() -> new EcotrackWebhookVerifier(JSON, secret))
                    .isInstanceOf(IllegalStateException.class);
        }

        @Test
        void yalidineAcceptsOnlyValidSignature() {
            var secret = "carrier-issued-secret";
            var verifier = new YalidineWebhookVerifier(JSON, secret);
            var body = """
                    {"event_id":"e-1","tracking":"YAL-1","status":"DELIVERED"}
                    """;

            var good = HmacSignatureUtil.hmacSha256Hex(secret, body);
            var forged = HmacSignatureUtil.hmacSha256Hex("attacker-guess", body);
            var tampered = body.replace("DELIVERED", "FAILED");

            assertThat(verifier.verifyAndNormalize(Map.of("X-Yalidine-Signature", good), body).event())
                    .isEqualTo(CarrierEvent.DELIVERED);
            assertThatThrownBy(() -> verifier.verifyAndNormalize(
                    Map.of("X-Yalidine-Signature", forged), body))
                    .isInstanceOf(BusinessException.class);
            assertThatThrownBy(() -> verifier.verifyAndNormalize(
                    Map.of("X-Yalidine-Signature", good), tampered))
                    .isInstanceOf(BusinessException.class);
            assertThatThrownBy(() -> verifier.verifyAndNormalize(Map.of(), body))
                    .isInstanceOf(BusinessException.class);
        }
    }
}
