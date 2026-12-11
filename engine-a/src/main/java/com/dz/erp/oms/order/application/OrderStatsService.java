package com.dz.erp.oms.order.application;

import com.dz.erp.oms.order.application.dto.OrderStatsResponse;
import com.dz.erp.oms.order.domain.model.OrderStatus;
import com.dz.erp.oms.order.domain.model.PaymentMethod;
import com.dz.erp.oms.order.domain.port.OrderRepositoryPort;
import com.dz.erp.oms.shared.port.InventoryReservationPort;
import com.dz.erp.shared.security.AuthContext;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.EnumMap;
import java.util.EnumSet;
import com.dz.erp.oms.order.application.dto.OrderAnalyticsGroup;
import java.time.LocalDate;
import java.util.List;

/** Read-only dashboard figures for the OMS back-office (current tenant). */
@Service
@RequiredArgsConstructor
public class OrderStatsService {

    static final Duration EXPIRING_WINDOW = Duration.ofMinutes(30);
    private static final EnumSet<OrderStatus> IN_DELIVERY =
            EnumSet.of(OrderStatus.HANDED_TO_CARRIER, OrderStatus.IN_TRANSIT);

    private final OrderRepositoryPort orderRepo;
    private final InventoryReservationPort inventory;
    // Server zone: placed_at is stamped with LocalDateTime.now(), so "today" must use the same zone.
    private final Clock clock = Clock.systemDefaultZone();

    /** Longest window the analytics endpoint serves, to bound the query. */
    static final int MAX_ANALYTICS_DAYS = 366;

    /** Orders placed on or after {@code from} (at most {@link #MAX_ANALYTICS_DAYS} back), grouped. */
    @Transactional(readOnly = true)
    public List<OrderAnalyticsGroup> analytics(LocalDate from) {
        var earliest = LocalDate.now(clock).minusDays(MAX_ANALYTICS_DAYS);
        var start = from.isBefore(earliest) ? earliest : from;
        return orderRepo.analyticsGroups(AuthContext.currentTenantId(), start.atStartOfDay());
    }

    @Transactional(readOnly = true)
    public OrderStatsResponse stats() {
        var tenantId = AuthContext.currentTenantId();
        var now = Instant.now(clock);

        var counts = new EnumMap<OrderStatus, Long>(OrderStatus.class);
        for (var s : OrderStatus.values()) counts.put(s, 0L);
        counts.putAll(orderRepo.countByStatus(tenantId));

        var expiringOrderIds = inventory.ordersWithSoftReservationExpiringBefore(now.plus(EXPIRING_WINDOW));

        return new OrderStatsResponse(
                counts,
                orderRepo.sumGrandTotal(tenantId, OrderStatus.DELIVERED, PaymentMethod.COD),
                orderRepo.countByCarrier(tenantId, IN_DELIVERY),
                orderRepo.countCancelledBy(tenantId, OrderShipmentService.SYSTEM_USER_ID),
                orderRepo.countInStatus(tenantId, OrderStatus.RESERVED, expiringOrderIds),
                (int) EXPIRING_WINDOW.toMinutes(),
                now);
    }
}
