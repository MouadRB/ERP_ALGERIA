package com.dz.erp.shared.notification.infrastructure.persistence;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

/**
 * Notifications target a role within a tenant; whether one is read is recorded per user
 * in {@code notification_reads}.
 */
public interface NotificationSpringDataRepository extends JpaRepository<NotificationJpaEntity, String> {

    String VISIBLE = " FROM shared_schema.notifications n"
            + " WHERE n.tenant_id = :tid AND n.target_role IN (:roles)"
            + " AND (:unreadOnly = false OR NOT EXISTS (SELECT 1 FROM shared_schema.notification_reads r"
            + "      WHERE r.notification_id = n.notification_id AND r.user_id = :uid))";

    @Query(value = "SELECT n.*" + VISIBLE + " ORDER BY n.occurred_at DESC",
            countQuery = "SELECT count(*)" + VISIBLE, nativeQuery = true)
    Page<NotificationJpaEntity> findVisible(@Param("tid") String tenantId, @Param("roles") Collection<String> roles,
                                            @Param("uid") String userId, @Param("unreadOnly") boolean unreadOnly,
                                            Pageable pageable);

    @Query(value = "SELECT count(*)" + VISIBLE, nativeQuery = true)
    long countVisible(@Param("tid") String tenantId, @Param("roles") Collection<String> roles,
                      @Param("uid") String userId, @Param("unreadOnly") boolean unreadOnly);

    Optional<NotificationJpaEntity> findByNotificationIdAndTenantIdAndTargetRoleIn(
            String notificationId, String tenantId, Collection<String> roles);

    @Query(value = "SELECT r.notification_id FROM shared_schema.notification_reads r"
            + " WHERE r.user_id = :uid AND r.notification_id IN (:ids)", nativeQuery = true)
    List<String> findReadIds(@Param("uid") String userId, @Param("ids") Collection<String> notificationIds);

    @Modifying
    @Query(value = "INSERT INTO shared_schema.notification_reads (notification_id, user_id, read_at)"
            + " VALUES (:id, :uid, now()) ON CONFLICT DO NOTHING", nativeQuery = true)
    void markRead(@Param("id") String notificationId, @Param("uid") String userId);

    @Modifying
    @Query(value = "INSERT INTO shared_schema.notification_reads (notification_id, user_id, read_at)"
            + " SELECT n.notification_id, :uid, now() FROM shared_schema.notifications n"
            + " WHERE n.tenant_id = :tid AND n.target_role IN (:roles)"
            + " ON CONFLICT DO NOTHING", nativeQuery = true)
    void markAllRead(@Param("tid") String tenantId, @Param("roles") Collection<String> roles,
                     @Param("uid") String userId);
}
