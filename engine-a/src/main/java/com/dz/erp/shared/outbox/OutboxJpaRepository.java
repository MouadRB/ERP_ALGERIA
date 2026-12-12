package com.dz.erp.shared.outbox;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface OutboxJpaRepository extends JpaRepository<OutboxEventEntity, UUID> {

    /**
     * Locks up to {@code batch} due events for the current transaction. Rows already
     * locked by another poller are skipped, so concurrent pollers claim disjoint batches.
     */
    @Query(value = """
            SELECT * FROM pim_schema.outbox_events
            WHERE status IN ('NEW', 'FAILED') AND next_retry_at <= :now
            ORDER BY created_at
            LIMIT :batch
            FOR UPDATE SKIP LOCKED
            """, nativeQuery = true)
    List<OutboxEventEntity> lockPending(@Param("now") Instant now, @Param("batch") int batch);

    List<OutboxEventEntity> findByStatus(OutboxStatus status);

    @Query("SELECT e.status, COUNT(e) FROM OutboxEventEntity e GROUP BY e.status")
    List<Object[]> countByStatus();

    @Modifying
    @Query("DELETE FROM OutboxEventEntity e WHERE e.status =  com.dz.erp.shared.outbox.OutboxStatus.SENT AND e.publishedAt < :cutoff")
    int deleteSentBefore(@Param("cutoff") Instant cutoff);

    @Modifying
    @Query("DELETE FROM OutboxEventEntity e WHERE e.status = com.dz.erp.shared.outbox.OutboxStatus.DEAD AND e.createdAt < :cutoff")
    int deleteDeadBefore(@Param("cutoff") Instant cutoff);
}
