package com.dz.erp.shared.notification.application;

import com.dz.erp.shared.exception.BusinessException;
import com.dz.erp.shared.exception.ErrorCode;
import java.util.HashSet;
import java.util.Set;
import com.dz.erp.shared.notification.application.dto.*;
import com.dz.erp.shared.notification.domain.model.Notification;
import com.dz.erp.shared.notification.infrastructure.persistence.*;
import com.dz.erp.shared.security.AuthContext;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationSpringDataRepository repo;

    @Transactional

    public void create(NotificationCreateCommand cmd) {
        var n = new Notification(cmd.tenantId(), cmd.targetRole(), cmd.module(), cmd.eventType(),
                cmd.titleKey(), cmd.bodyKey(), cmd.params(), cmd.referenceId(), cmd.referenceType());
        var e = new NotificationJpaEntity();
        e.setNotificationId(n.getNotificationId());
        e.setTenantId(n.getTenantId());
        e.setTargetRole(n.getTargetRole());
        e.setModule(n.getModule());
        e.setEventType(n.getEventType());
        e.setTitleKey(n.getTitleKey());
        e.setBodyKey(n.getBodyKey());
        e.setParams(n.getParams());
        e.setReferenceId(n.getReferenceId());
        e.setReferenceType(n.getReferenceType());
        e.setOccurredAt(n.getOccurredAt());
        repo.save(e);
    }

    @Transactional(readOnly = true)
    public Page<NotificationResponse> getForCurrentUser(Boolean unread, int page, int size) {
        var user = AuthContext.currentUser();
        var tid = AuthContext.currentTenantId();
        if (user.roles().isEmpty()) return Page.empty(PageRequest.of(page, size));
        var result = repo.findVisible(tid, user.roles(), user.userId(), Boolean.TRUE.equals(unread),
                PageRequest.of(page, size));
        var ids = result.map(NotificationJpaEntity::getNotificationId).getContent();
        Set<String> readIds = ids.isEmpty() ? Set.of() : new HashSet<>(repo.findReadIds(user.userId(), ids));
        return result.map(e -> toResponse(e, readIds.contains(e.getNotificationId())));
    }

    @Transactional(readOnly = true)
    public UnreadCountResponse countUnread() {
        var user = AuthContext.currentUser();
        if (user.roles().isEmpty()) return new UnreadCountResponse(0);
        return new UnreadCountResponse(
                repo.countVisible(AuthContext.currentTenantId(), user.roles(), user.userId(), true));
    }

    /** Marks it read for the caller only, and only if it is in the caller's tenant and roles. */
    @Transactional
    public void markRead(String notificationId) {
        var user = AuthContext.currentUser();
        var visible = !user.roles().isEmpty() && repo.findByNotificationIdAndTenantIdAndTargetRoleIn(
                notificationId, AuthContext.currentTenantId(), user.roles()).isPresent();
        if (!visible) throw new BusinessException(ErrorCode.NOTIFICATION_NOT_FOUND, notificationId);
        repo.markRead(notificationId, user.userId());
    }

    @Transactional
    public void markAllRead() {
        var user = AuthContext.currentUser();
        if (user.roles().isEmpty()) return;
        repo.markAllRead(AuthContext.currentTenantId(), user.roles(), user.userId());
    }

    private NotificationResponse toResponse(NotificationJpaEntity e, boolean read) {
        return new NotificationResponse(e.getNotificationId(), e.getModule(), e.getEventType(),
                e.getTitleKey(), e.getBodyKey(), e.getParams(), e.getReferenceId(), e.getReferenceType(),
                read, e.getOccurredAt());
    }
}
