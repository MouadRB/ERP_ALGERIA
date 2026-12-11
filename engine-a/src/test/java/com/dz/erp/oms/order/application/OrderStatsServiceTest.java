package com.dz.erp.oms.order.application;

import com.dz.erp.oms.order.domain.model.OrderStatus;
import com.dz.erp.oms.order.domain.model.PaymentMethod;
import com.dz.erp.oms.order.domain.port.OrderRepositoryPort;
import com.dz.erp.oms.shared.port.InventoryReservationPort;
import com.dz.erp.shared.security.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class OrderStatsServiceTest {

    private final OrderRepositoryPort repo = mock(OrderRepositoryPort.class);
    private final InventoryReservationPort inventory = mock(InventoryReservationPort.class);
    private final OrderStatsService service = new OrderStatsService(repo, inventory);

    @BeforeEach
    void tenant() { TenantContext.setTenantId("t1"); }

    @AfterEach
    void clear() { TenantContext.clear(); }

    @Test
    void reportsEveryStatusIncludingZeros_andScopesToTheCurrentTenant() {
        when(repo.countByStatus("t1")).thenReturn(Map.of(OrderStatus.RESERVED, 4L, OrderStatus.DELIVERED, 2L));
        when(repo.sumGrandTotal("t1", OrderStatus.DELIVERED, PaymentMethod.COD)).thenReturn(new BigDecimal("24600.00"));
        when(repo.countByCarrier(eq("t1"), any())).thenReturn(Map.of("YALIDINE", 3L, "", 1L));
        when(repo.countCancelledBy("t1", "system-oms")).thenReturn(5L);
        when(inventory.ordersWithSoftReservationExpiringBefore(any())).thenReturn(Set.of());

        var stats = service.stats();

        assertThat(stats.countsByStatus()).hasSize(OrderStatus.values().length);
        assertThat(stats.countsByStatus()).containsEntry(OrderStatus.RESERVED, 4L)
                .containsEntry(OrderStatus.CANCELLED, 0L);
        assertThat(stats.deliveredCodTotalTtc()).isEqualByComparingTo("24600");
        assertThat(stats.inDeliveryByCarrier()).containsEntry("YALIDINE", 3L);
        assertThat(stats.autoCancelled()).isEqualTo(5L);
        assertThat(stats.expiringSoon()).isZero();
    }

    @Test
    void expiringSoon_countsOnlyStillReservedOrders_withinTheWindow() {
        var a = UUID.randomUUID();
        var b = UUID.randomUUID();
        when(repo.countByStatus("t1")).thenReturn(Map.of());
        when(inventory.ordersWithSoftReservationExpiringBefore(argThat(deadline -> {
            var delta = Duration.between(Instant.now(), deadline);
            return delta.compareTo(Duration.ofMinutes(29)) > 0 && delta.compareTo(Duration.ofMinutes(31)) < 0;
        }))).thenReturn(Set.of(a, b));
        when(repo.countInStatus("t1", OrderStatus.RESERVED, Set.of(a, b))).thenReturn(1L);

        var stats = service.stats();

        assertThat(stats.expiringSoon()).isEqualTo(1L);
        assertThat(stats.expiringWindowMinutes()).isEqualTo(30);
    }

    @Test
    void analytics_passesTheRequestedStart_butNeverMoreThanAYearBack() {
        var recent = java.time.LocalDate.now().minusDays(6);
        service.analytics(recent);
        org.mockito.Mockito.verify(repo).analyticsGroups("t1", recent.atStartOfDay());

        service.analytics(java.time.LocalDate.of(2000, 1, 1));
        org.mockito.Mockito.verify(repo).analyticsGroups("t1",
                java.time.LocalDate.now().minusDays(OrderStatsService.MAX_ANALYTICS_DAYS).atStartOfDay());
    }
}
