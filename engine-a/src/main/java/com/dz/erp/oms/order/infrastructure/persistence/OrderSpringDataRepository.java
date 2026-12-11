package com.dz.erp.oms.order.infrastructure.persistence;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.Collection;
import com.dz.erp.oms.order.domain.model.OrderStatus;
import com.dz.erp.oms.order.domain.model.PaymentMethod;
import java.math.BigDecimal;

/**
 * Spring Data interface wrapping the {@code oms_schema.orders} table.
 *
 * <p>Kept to the strict minimum — each method maps to one call in
 * {@link com.dz.erp.oms.order.domain.port.OrderRepositoryPort}. All queries are
 * tenant-scoped because the port contract requires it.
 */
@Repository
public interface OrderSpringDataRepository extends JpaRepository<OrderJpaEntity, UUID> {

    Optional<OrderJpaEntity> findByOrderIdAndTenantId(UUID orderId, String tenantId);

    Optional<OrderJpaEntity> findByTenantIdAndChannelCodeAndIdempotencyKey(
            String tenantId, String channelCode, String idempotencyKey);

    Page<OrderJpaEntity> findByTenantIdOrderByPlacedAtDesc(String tenantId, Pageable pageable);

    Page<OrderJpaEntity> findByTenantIdAndStatusInOrderByPlacedAtDesc(
            String tenantId, Collection<OrderStatus> statuses,
            Pageable pageable);

    long countByTenantId(String tenantId);

    @Query(
            "SELECT o.status, COUNT(o) FROM OrderJpaEntity o WHERE o.tenantId = :tid GROUP BY o.status")
    List<Object[]> countGroupedByStatus(@Param("tid") String tenantId);

    @Query(
            "SELECT COALESCE(SUM(o.grandTotalTtc), 0) FROM OrderJpaEntity o " +
            "WHERE o.tenantId = :tid AND o.status = :status AND o.paymentMethod = :pm")
    BigDecimal sumGrandTotal(@Param("tid") String tenantId, @Param("status") OrderStatus status,
                                       @Param("pm") PaymentMethod pm);

    @Query(value =
            "SELECT COALESCE(s.carrier_code, '') AS carrier, COUNT(DISTINCT o.order_id) " +
            "FROM oms_schema.orders o " +
            "LEFT JOIN oms_schema.carrier_shipments s ON s.order_id = o.order_id AND s.tenant_id = o.tenant_id " +
            "WHERE o.tenant_id = :tid AND o.status IN (:statuses) GROUP BY COALESCE(s.carrier_code, '')",
            nativeQuery = true)
    List<Object[]> countByCarrier(@Param("tid") String tenantId, @Param("statuses") Collection<String> statuses);

    @Query(value =
            "SELECT COUNT(DISTINCT o.order_id) FROM oms_schema.orders o " +
            "JOIN oms_schema.order_status_history h ON h.order_id = o.order_id " +
            "WHERE o.tenant_id = :tid AND o.status = 'CANCELLED' " +
            "AND h.to_status = 'CANCELLED' AND h.actor_user_id = :actor", nativeQuery = true)
    long countCancelledBy(@Param("tid") String tenantId, @Param("actor") String actorUserId);

    @Query(value = """
            SELECT CAST(o.placed_at AS date), o.status, o.ship_wilaya_code, o.carrier_code,
                   (SELECT h.actor_user_id FROM oms_schema.order_status_history h
                     WHERE h.order_id = o.order_id AND h.to_status = 'CONFIRMED' ORDER BY h.at LIMIT 1),
                   (SELECT h.actor_user_id FROM oms_schema.order_status_history h
                     WHERE h.order_id = o.order_id AND h.to_status = 'CANCELLED' ORDER BY h.at LIMIT 1),
                   CASE WHEN o.status IN ('CANCELLED', 'REJECTED')
                        THEN COALESCE(o.rejection_reason_message, o.rejection_reason_code) END,
                   COUNT(*)
            FROM oms_schema.orders o
            WHERE o.tenant_id = :tid AND o.placed_at >= :from
            GROUP BY 1, 2, 3, 4, 5, 6, 7
            """, nativeQuery = true)
    List<Object[]> analyticsGroups(@Param("tid") String tenantId, @Param("from") LocalDateTime from);

    long countByTenantIdAndStatusAndOrderIdIn(String tenantId, OrderStatus status, Collection<UUID> orderIds);

    @Query("""
           SELECT o FROM OrderJpaEntity o
            WHERE o.status = 'RECEIVED'
              AND o.placedAt <= :olderThan
            ORDER BY o.placedAt ASC
           """)
    List<OrderJpaEntity> findStaleReceived(@Param("olderThan") LocalDateTime olderThan, Pageable pageable);
}
