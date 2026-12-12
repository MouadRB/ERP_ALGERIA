package com.dz.erp.shared.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    /** Keycloak access-token validation. See {@link KeycloakJwt}. */
    @Bean
    public JwtDecoder jwtDecoder(
            @Value("${app.security.oidc.issuer-uri:}") String issuerUri,
            @Value("${app.security.oidc.jwk-set-uri:}") String jwkSetUri,
            @Value("${app.security.oidc.audience:}") String audience) {
        return KeycloakJwt.decoder(issuerUri, jwkSetUri, audience);
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http, JwtDecoder jwtDecoder) throws Exception {
        return http
                .csrf(c -> c.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .oauth2ResourceServer(o -> o.jwt(j -> j
                        .decoder(jwtDecoder)
                        .jwtAuthenticationConverter(KeycloakJwt::toAuthentication)))
                .addFilterAfter(new TenantContextFilter(), BearerTokenAuthenticationFilter.class)
                .authorizeHttpRequests(a -> a
                        // Liveness and build info only; metrics show request paths, pool
                        // state and JVM figures, so they need an administrator.
                        .requestMatchers("/actuator/health", "/actuator/health/**", "/actuator/info").permitAll()
                        .requestMatchers("/actuator/**").hasRole("SUPER_ADMIN")
                        // API docs exist only when API_DOCS_ENABLED=true (springdoc config);
                        // when they are on, a browser must be able to load them.
                        .requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                        // Carriers sign their webhooks; the controller verifies the signature.
                        .requestMatchers("/oms/v1/carriers/webhook/**").permitAll()
                        .anyRequest().authenticated())
                .build();
    }
}
