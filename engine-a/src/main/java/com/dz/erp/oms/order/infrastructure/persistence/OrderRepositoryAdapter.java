package com.dz.erp.oms.order.infrastructure.persistence;

import com.dz.erp.oms.order.domain.model.Order;
import com.dz.erp.oms.order.domain.port.OrderRepositoryPort;
import com.dz.erp.oms.order.infrastructure.mapper.OrderPersistenceMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.Set;
import com.dz.erp.oms.order.domain.model.OrderStatus;
import com.dz.erp.oms.order.domain.model.PaymentMethod;
import java.math.BigDecimal;
import java.util.Collection;
import java.util.EnumMap;
import java.util.TreeMap;
import java.util.Map;
import com.dz.erp.oms.order.application.dto.OrderAnalyticsGroup;
import java.time.LocalDate;

/**
 * JPA adapter for {@link OrderRepositoryPort}.
 *
 * <p>Every lookup is tenant-scoped. Saves go through
 * {@link OrderPersistenceMapper#toJpa(Order, OrderJpaEntity)} which reuses the
 * loaded JPA entity on update so optimistic locking via {@code @Version} keeps working.
 */
@Component
@RequiredArgsConstructor
public class OrderRepositoryAdapter implements OrderRepositoryPort {

    private final OrderSpringDataRepository repo;
    private final OrderPersistenceMapper mapper;

    @Override
    public Order save(Order order) {
        OrderJpaEntity existing = repo.findById(order.getOrderId()).orElse(null);
        OrderJpaEntity merged = mapper.toJpa(order, existing);
        return mapper.toDomain(repo.save(merged));
    }

    @Override
    public Optional<Order> findById(String tenantId, UUID orderId) {
        return repo.findByOrderIdAndTenantId(orderId, tenantId).map(mapper::toDomain);
    }

    @Override
    public Optional<Order> findByIdempotencyKey(String tenantId, String channelCode, String idempotencyKey) {
        return repo.findByTenantIdAndChannelCodeAndIdempotencyKey(tenantId, channelCode, idempotencyKey)
                .map(mapper::toDomain);
    }

    @Override
    public List<Order> findRecent(String tenantId, int page, int size) {
        return repo.findByTenantIdOrderByPlacedAtDesc(tenantId, PageRequest.of(page, size))
                .map(mapper::toDomain)
                .getContent();
    }

    @Override
    public OrderPage findPage(String tenantId, Set<OrderStatus> statuses,
                              int page, int size) {
        var pageable = PageRequest.of(page, size);
        var result = statuses == null || statuses.isEmpty()
                ? repo.findByTenantIdOrderByPlacedAtDesc(tenantId, pageable)
                : repo.findByTenantIdAndStatusInOrderByPlacedAtDesc(tenantId, statuses, pageable);
        return new OrderPage(result.map(mapper::toDomain).getContent(), result.getTotalElements());
    }

    @Override
    public Map<OrderStatus, Long> countByStatus(String tenantId) {
        var counts = new EnumMap<OrderStatus, Long>(OrderStatus.class);
        for (Object[] row : repo.countGroupedByStatus(tenantId)) {
            counts.put((OrderStatus) row[0], ((Number) row[1]).longValue());
        }
        return counts;
    }

    @Override
    public BigDecimal sumGrandTotal(String tenantId, OrderStatus status,
                                              PaymentMethod paymentMethod) {
        return repo.sumGrandTotal(tenantId, status, paymentMethod);
    }

    @Override
    public Map<String, Long> countByCarrier(String tenantId, Set<OrderStatus> statuses) {
        var counts = new TreeMap<String, Long>();
        if (statuses.isEmpty()) return counts;
        var names = statuses.stream().map(Enum::name).toList();
        for (Object[] row : repo.countByCarrier(tenantId, names)) {
            counts.put((String) row[0], ((Number) row[1]).longValue());
        }
        return counts;
    }

    @Override
    public long countCancelledBy(String tenantId, String actorUserId) {
        return repo.countCancelledBy(tenantId, actorUserId);
    }

    @Override
    public List<OrderAnalyticsGroup> analyticsGroups(String tenantId, LocalDateTime from) {
        return repo.analyticsGroups(tenantId, from).stream()
                .map(r -> new OrderAnalyticsGroup(
                        r[0] instanceof java.sql.Date d ? d.toLocalDate() : (LocalDate) r[0],
                        OrderStatus.valueOf((String) r[1]),
                        (String) r[2], (String) r[3], (String) r[4], (String) r[5], (String) r[6],
                        ((Number) r[7]).longValue()))
                .toList();
    }

    @Override
    public long countInStatus(String tenantId, OrderStatus status, Collection<UUID> orderIds) {
        if (orderIds.isEmpty()) return 0;
        return repo.countByTenantIdAndStatusAndOrderIdIn(tenantId, status, orderIds);
    }

    @Override
    public long countForTenant(String tenantId) {
        return repo.countByTenantId(tenantId);
    }

    @Override
    public List<Order> findStaleReceived(LocalDateTime olderThan, int limit) {
        return repo.findStaleReceived(olderThan, PageRequest.of(0, Math.max(1, limit))).stream()
                .map(mapper::toDomain)
                .toList();
    }
}
