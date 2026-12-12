package com.dz.erp.shared.outbox;

import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Delivers outbox events to their targets, at least once.
 *
 * <p>Each poll first claims a batch in a short transaction: the rows are locked
 * with FOR UPDATE SKIP LOCKED, so several running copies of the service never
 * pick the same rows, and their next_retry_at is pushed past a lease. The batch is
 * then delivered outside any transaction, so no database lock is held during the
 * HTTP calls. If the process dies mid-batch, its unfinished events become due
 * again when the lease ends.
 *
 * <p>Receivers must de-duplicate on eventId: an event can still be sent twice
 * if the process dies after the target answers but before the result is saved.
 */
@Slf4j
@Component
public class OutboxPoller {

    private final OutboxJpaRepository repository;
    private final OutboxProperties properties;
    private final TransactionTemplate transaction;
    private final Map<String, OutboxProperties.Target> targetsByName;
    private final RestClient restClient;

    public OutboxPoller(OutboxJpaRepository repository, OutboxProperties properties,
                        PlatformTransactionManager transactionManager) {
        this.repository = repository;
        this.properties = properties;
        this.transaction = new TransactionTemplate(transactionManager);
        this.targetsByName = properties.getTargets().stream()
                .collect(Collectors.toMap(OutboxProperties.Target::getName, t -> t));

        // Without timeouts, one target that never answers would stall delivery for every target.
        var timeout = Duration.ofMillis(properties.getTimeoutMs());
        var requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(timeout);
        requestFactory.setReadTimeout(timeout);
        var builder = RestClient.builder()
                .requestFactory(requestFactory)
                .defaultHeader("Content-Type", MediaType.APPLICATION_JSON_VALUE);

        var auth = properties.getAuth();
        if (auth.isPartlyConfigured()) {
            throw new IllegalStateException("app.outbox.auth needs token-uri, client-id and client-secret "
                    + "(OUTBOX_TOKEN_URI, OUTBOX_CLIENT_ID, OUTBOX_CLIENT_SECRET), or none of them");
        }
        if (auth.isConfigured()) {
            builder.requestInterceptor(new OutboxAuthInterceptor(auth));
            log.info("Outbox poller: {} targets, authenticated as Keycloak client {}",
                    targetsByName.size(), auth.getClientId());
        } else {
            log.warn("Outbox poller: {} targets, sending events WITHOUT authentication "
                    + "(set OUTBOX_TOKEN_URI, OUTBOX_CLIENT_ID and OUTBOX_CLIENT_SECRET)", targetsByName.size());
        }
        this.restClient = builder.build();
    }

    @Scheduled(fixedDelayString = "${app.outbox.poll-interval-ms:1000}")
    public void pollAndDeliver() {
        List<OutboxEventEntity> batch = transaction.execute(status -> claimBatch(Instant.now()));
        if (batch == null || batch.isEmpty()) return;

        for (var event : batch) {
            deliverEvent(event);
        }
    }

    private List<OutboxEventEntity> claimBatch(Instant now) {
        var events = repository.lockPending(now, properties.getBatchSize());
        if (events.isEmpty()) return events;
        Instant leaseUntil = now.plus(leaseDuration());
        events.forEach(event -> event.setNextRetryAt(leaseUntil));
        repository.saveAll(events);
        return events;
    }

    /** Long enough for a whole batch to time out (connect + read per event), plus a margin. */
    private Duration leaseDuration() {
        return Duration.ofMillis(2 * properties.getTimeoutMs() * properties.getBatchSize())
                .plusSeconds(30);
    }

    void deliverEvent(OutboxEventEntity event) {
        var target = targetsByName.get(event.getTargetName());
        if (target == null) {
            event.markFailed("No target config: " + event.getTargetName(), properties.getRetryMax());
            repository.save(event);
            return;
        }

        String url = target.urlFor(event.getEventType());
        if (url == null) {
            event.markFailed("No route: " + event.getEventType(), properties.getRetryMax());
            repository.save(event);
            return;
        }

        try {
            restClient.post().uri(url)
                    .body(Map.of(
                            "eventId", event.getEventId().toString(),
                            "aggregateType", event.getAggregateType(),
                            "aggregateId", event.getAggregateId(),
                            "eventType", event.getEventType(),
                            "eventVersion", event.getEventVersion(),
                            "tenantId", event.getTenantId(),
                            "payload", event.getPayload(),
                            "createdAt", event.getCreatedAt().toString()
                    ))
                    .retrieve().toBodilessEntity();

            event.markSent();
            log.info("Delivered [{}] → {} ({})", event.getEventType(), event.getTargetName(), url);
        } catch (Exception ex) {
            event.markFailed(ex.getMessage(), properties.getRetryMax());
            log.warn("Failed [{}] → {} (attempt {}/{})", event.getEventType(),
                    event.getTargetName(), event.getRetryCount(), properties.getRetryMax());
        }

        repository.save(event);
    }
}
