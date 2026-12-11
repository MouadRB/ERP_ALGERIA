package com.dz.erp.shared.security;

import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

import java.util.Collection;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/**
 * Validates Keycloak access tokens and turns them into the {@link SecurityUser}
 * principal the rest of the code expects.
 *
 * <ul>
 *   <li>Signature: Keycloak's public keys, fetched from {@code jwk-set-uri}.</li>
 *   <li>Issuer: must equal {@code issuer-uri} exactly (the URL the browser uses to log in).</li>
 *   <li>Audience: when configured, must be in the token's {@code aud} claim.</li>
 *   <li>Roles: Keycloak realm roles ({@code realm_access.roles}) become {@code ROLE_<name>}.</li>
 *   <li>Tenant: the {@code tenant_id} claim (a Keycloak user-attribute mapper).</li>
 * </ul>
 */
public final class KeycloakJwt {

    /** Used when a token has no {@code tenant_id} claim (single-tenant setups). */
    static final String DEFAULT_TENANT = "default";

    private KeycloakJwt() {}

    public static NimbusJwtDecoder decoder(String issuerUri, String jwkSetUri, String audience) {
        require("app.security.oidc.issuer-uri (KEYCLOAK_ISSUER_URI)", issuerUri);
        require("app.security.oidc.jwk-set-uri (KEYCLOAK_JWK_SET_URI)", jwkSetUri);
        return withValidators(NimbusJwtDecoder.withJwkSetUri(jwkSetUri).build(), issuerUri, audience);
    }

    /** Adds expiry, issuer and (optional) audience checks to a decoder. */
    static NimbusJwtDecoder withValidators(NimbusJwtDecoder decoder, String issuerUri, String audience) {
        OAuth2TokenValidator<Jwt> validator = JwtValidators.createDefaultWithIssuer(issuerUri);
        if (audience != null && !audience.isBlank()) {
            validator = new DelegatingOAuth2TokenValidator<>(validator, audienceValidator(audience));
        }
        decoder.setJwtValidator(validator);
        return decoder;
    }

    private static OAuth2TokenValidator<Jwt> audienceValidator(String audience) {
        return jwt -> jwt.getAudience() != null && jwt.getAudience().contains(audience)
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(
                        new OAuth2Error("invalid_token", "Token audience must include " + audience, null));
    }

    public static AbstractAuthenticationToken toAuthentication(Jwt jwt) {
        Set<String> roles = realmRoles(jwt);
        String tenantId = jwt.getClaimAsString("tenant_id");
        var user = new SecurityUser(
                jwt.getSubject(),
                tenantId != null && !tenantId.isBlank() ? tenantId : DEFAULT_TENANT,
                jwt.getClaimAsString("preferred_username"),
                roles);
        var authorities = roles.stream().map(r -> new SimpleGrantedAuthority("ROLE_" + r)).toList();
        // Credentials = the raw token, so AuthContext.getJwt() can forward it downstream.
        return new UsernamePasswordAuthenticationToken(user, jwt.getTokenValue(), authorities);
    }

    private static Set<String> realmRoles(Jwt jwt) {
        Map<String, Object> realmAccess = jwt.getClaimAsMap("realm_access");
        if (realmAccess == null || !(realmAccess.get("roles") instanceof Collection<?> raw)) {
            return Set.of();
        }
        Set<String> roles = new HashSet<>();
        for (Object r : raw) {
            if (r instanceof String s) roles.add(s);
        }
        return Set.copyOf(roles);
    }

    private static void require(String name, String value) {
        if (value == null || value.isBlank()) {
            throw new IllegalStateException(name + " is not set; refusing to start without token validation");
        }
    }
}
