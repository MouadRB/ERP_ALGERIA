package com.dz.erp.shared.outbox;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.dz.erp.shared.security.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * Saves one outbox row PER target that accepts this event type.
 *
 * Example:
 *   Event: SKU_REGISTERED
 *   Target "engine-b"         (routes: {"DEFAULT": "http://..."})                  → row created ✓
 *   Target "engine-b-crm"     (routes: {"SKU_REGISTERED": "http://...", ...})     → row created ✓
 *   Target "payment-gateway"  (routes: {"ORDER_CREATED": "http://..."})           → skipped ✗
 *
 * All rows are written in the SAME transaction as the business operation.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class OutboxAdapter implements OutboxPort {

    private final OutboxJpaRepository repository;
    private final OutboxProperties properties;

    @Override
    public void save(String aggregateType, String aggregateId, String eventType, String payload) {
        var targets = properties.getTargets();

        if (targets.isEmpty()) {
            log.warn("No outbox targets configured — event {} will not be delivered", eventType);
            return;
        }

        String tenant = tenantOf(payload);
        for (var target : targets) {
            if (target.accepts(eventType)) {
                repository.save(new OutboxEventEntity(
                        tenant, aggregateType, aggregateId, eventType, payload, target.getName()));
                log.debug("Outbox entry created: {} → {} (url: {})",
                        eventType, target.getName(), target.urlFor(eventType));
            }
        }
    }

    private static final ObjectMapper JSON = new ObjectMapper();

    /**
     * The event's own tenant. Scheduled jobs publish events for every tenant from one
     * thread, so the thread's TenantContext is not the event's tenant; domain events
     * carry a {@code tenantId}. Falls back to the current context for payloads without one.
     */
    static String tenantOf(String payload) {
        try {
            var node = JSON.readTree(payload).get("tenantId");
            if (node != null && node.isTextual() && !node.asText().isBlank()) return node.asText();
        } catch (Exception e) {
            log.debug("Outbox payload is not a JSON object with tenantId: {}", e.getMessage());
        }
        return TenantContext.getTenantId();
    }
}
