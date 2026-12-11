package com.dz.erp.shared.security;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class KeycloakJwtTest {

    private static final String ISSUER = "http://localhost:8180/realms/ferza";
    private static final String AUDIENCE = "ferza-api";
    private static final KeyPair KEYCLOAK_KEYS = rsaKeys();
    private static final KeyPair ATTACKER_KEYS = rsaKeys();

    private final NimbusJwtDecoder decoder = KeycloakJwt.withValidators(
            NimbusJwtDecoder.withPublicKey((RSAPublicKey) KEYCLOAK_KEYS.getPublic()).build(), ISSUER, AUDIENCE);

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
        TenantContext.clear();
    }

    @ParameterizedTest
    @NullAndEmptySource
    void refusesToStartWithoutIssuerOrKeys(String missing) {
        assertThatThrownBy(() -> KeycloakJwt.decoder(missing, ISSUER + "/protocol/openid-connect/certs", AUDIENCE))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> KeycloakJwt.decoder(ISSUER, missing, AUDIENCE))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void acceptsValidKeycloakTokenAndMapsUser() {
        var auth = KeycloakJwt.toAuthentication(decoder.decode(token(KEYCLOAK_KEYS, c -> {})));

        var user = (SecurityUser) auth.getPrincipal();
        assertThat(user.userId()).isEqualTo("user-42");
        assertThat(user.username()).isEqualTo("mohammed");
        assertThat(user.tenantId()).isEqualTo("tenant-a");
        assertThat(auth.getAuthorities()).extracting(Object::toString)
                .containsExactlyInAnyOrder("ROLE_PRODUCT_MANAGER", "ROLE_INVENTORY_MANAGER");
        assertThat(auth.getCredentials()).isInstanceOf(String.class); // forwarded by AuthContext.getJwt()
    }

    @Test
    void rejectsTokenSignedByAnotherKey() {
        var forged = token(ATTACKER_KEYS, c -> {});
        assertThatThrownBy(() -> decoder.decode(forged)).isInstanceOf(JwtException.class);
    }

    @Test
    void rejectsWrongIssuer() {
        var t = token(KEYCLOAK_KEYS, c -> c.issuer("http://evil.example/realms/ferza"));
        assertThatThrownBy(() -> decoder.decode(t)).isInstanceOf(JwtException.class);
    }

    @Test
    void rejectsWrongAudience() {
        var t = token(KEYCLOAK_KEYS, c -> c.audience("account"));
        assertThatThrownBy(() -> decoder.decode(t)).isInstanceOf(JwtException.class);
    }

    @Test
    void rejectsExpiredToken() {
        var t = token(KEYCLOAK_KEYS, c -> c.expirationTime(Date.from(Instant.now().minusSeconds(600))));
        assertThatThrownBy(() -> decoder.decode(t)).isInstanceOf(JwtException.class);
    }

    @Test
    void tokenWithoutRolesOrTenantGetsNoRolesAndDefaultTenant() {
        var t = token(KEYCLOAK_KEYS, c -> c.claim("realm_access", null).claim("tenant_id", null));
        var user = (SecurityUser) KeycloakJwt.toAuthentication(decoder.decode(t)).getPrincipal();

        assertThat(user.roles()).isEmpty();
        assertThat(user.tenantId()).isEqualTo(KeycloakJwt.DEFAULT_TENANT);
    }

    @Test
    void tenantFilterSetsTenantForRequestThenClearsIt() throws Exception {
        var auth = KeycloakJwt.toAuthentication(decoder.decode(token(KEYCLOAK_KEYS, c -> {})));
        SecurityContextHolder.getContext().setAuthentication(auth);
        var seen = new AtomicReference<String>();
        FilterChain chain = (rq, rs) -> seen.set(TenantContext.getTenantId());

        new TenantContextFilter().doFilter(new MockHttpServletRequest(), new MockHttpServletResponse(), chain);

        assertThat(seen.get()).isEqualTo("tenant-a");
        assertThat(TenantContext.getTenantId()).isEqualTo("default"); // cleared after the request
    }

    private static String token(KeyPair keys, Consumer<JWTClaimsSet.Builder> customize) {
        try {
            var claims = new JWTClaimsSet.Builder()
                    .issuer(ISSUER)
                    .audience(List.of(AUDIENCE, "account"))
                    .subject("user-42")
                    .issueTime(new Date())
                    .expirationTime(Date.from(Instant.now().plusSeconds(300)))
                    .claim("preferred_username", "mohammed")
                    .claim("tenant_id", "tenant-a")
                    .claim("realm_access", Map.of("roles", List.of("PRODUCT_MANAGER", "INVENTORY_MANAGER")));
            customize.accept(claims);
            var jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.RS256), claims.build());
            jwt.sign(new RSASSASigner(keys.getPrivate()));
            return jwt.serialize();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static KeyPair rsaKeys() {
        try {
            var gen = KeyPairGenerator.getInstance("RSA");
            gen.initialize(2048);
            return gen.generateKeyPair();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
