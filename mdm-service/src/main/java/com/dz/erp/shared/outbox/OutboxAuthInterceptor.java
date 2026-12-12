package com.dz.erp.shared.outbox;

import org.springframework.http.HttpRequest;
import org.springframework.http.client.ClientHttpRequestExecution;
import org.springframework.http.client.ClientHttpRequestInterceptor;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.security.oauth2.client.AuthorizedClientServiceOAuth2AuthorizedClientManager;
import org.springframework.security.oauth2.client.InMemoryOAuth2AuthorizedClientService;
import org.springframework.security.oauth2.client.OAuth2AuthorizeRequest;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClientManager;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClientProviderBuilder;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.InMemoryClientRegistrationRepository;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;

import java.io.IOException;

/**
 * Adds a Keycloak service-account token to every outbox delivery (OAuth2 client
 * credentials). The token is cached and fetched again shortly before it expires.
 * If Keycloak cannot issue one, the request fails and the event is retried later.
 */
final class OutboxAuthInterceptor implements ClientHttpRequestInterceptor {

    private static final String REGISTRATION_ID = "outbox";

    private final OAuth2AuthorizedClientManager clientManager;
    private final OAuth2AuthorizeRequest authorizeRequest = OAuth2AuthorizeRequest
            .withClientRegistrationId(REGISTRATION_ID)
            .principal("outbox-poller")
            .build();

    OutboxAuthInterceptor(OutboxProperties.Auth auth) {
        var registration = ClientRegistration.withRegistrationId(REGISTRATION_ID)
                .tokenUri(auth.getTokenUri())
                .clientId(auth.getClientId())
                .clientSecret(auth.getClientSecret())
                .clientAuthenticationMethod(ClientAuthenticationMethod.CLIENT_SECRET_BASIC)
                .authorizationGrantType(AuthorizationGrantType.CLIENT_CREDENTIALS)
                .build();
        var registrations = new InMemoryClientRegistrationRepository(registration);
        var manager = new AuthorizedClientServiceOAuth2AuthorizedClientManager(
                registrations, new InMemoryOAuth2AuthorizedClientService(registrations));
        manager.setAuthorizedClientProvider(
                OAuth2AuthorizedClientProviderBuilder.builder().clientCredentials().build());
        this.clientManager = manager;
    }

    @Override
    public ClientHttpResponse intercept(HttpRequest request, byte[] body,
                                        ClientHttpRequestExecution execution) throws IOException {
        var client = clientManager.authorize(authorizeRequest);
        if (client == null) {
            throw new IOException("Keycloak issued no token for the outbox client");
        }
        request.getHeaders().setBearerAuth(client.getAccessToken().getTokenValue());
        return execution.execute(request, body);
    }
}
