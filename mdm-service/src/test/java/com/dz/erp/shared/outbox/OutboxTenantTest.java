package com.dz.erp.shared.outbox;

import com.dz.erp.shared.security.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/** Outbox rows record the tenant of the event, not of the thread that published it. */
class OutboxTenantTest {

    @AfterEach
    void clear() { TenantContext.clear(); }

    @Test
    void usesTheEventsOwnTenant() {
        // e.g. a scheduled job working through tenant t2 on a thread with no tenant set
        assertThat(OutboxAdapter.tenantOf("{\"tenantId\":\"t2\",\"orderId\":\"o-1\"}")).isEqualTo("t2");
        TenantContext.setTenantId("t1");
        assertThat(OutboxAdapter.tenantOf("{\"tenantId\":\"t2\"}")).isEqualTo("t2");
    }

    @Test
    void fallsBackToTheCurrentTenantWhenThePayloadHasNone() {
        TenantContext.setTenantId("t1");
        assertThat(OutboxAdapter.tenantOf("{\"orderId\":\"o-1\"}")).isEqualTo("t1");
        assertThat(OutboxAdapter.tenantOf("{\"tenantId\":\"\"}")).isEqualTo("t1");
        assertThat(OutboxAdapter.tenantOf("not json")).isEqualTo("t1");
    }

    @Test
    void withNothingSetItIsStillTheDefaultTenant() {
        assertThat(OutboxAdapter.tenantOf("{}")).isEqualTo(TenantContext.DEFAULT_TENANT);
        assertThat(TenantContext.peek()).isNull();
    }
}
