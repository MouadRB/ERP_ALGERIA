package com.dz.erp.oms.returns.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import com.dz.erp.oms.returns.domain.model.ReturnStatus;
import java.util.Collection;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface ReturnRequestSpringDataRepository extends JpaRepository<ReturnRequestJpaEntity, UUID> {

    Optional<ReturnRequestJpaEntity> findByReturnIdAndTenantId(UUID returnId, String tenantId);

    List<ReturnRequestJpaEntity> findByOrderIdAndTenantId(UUID orderId, String tenantId);

    Page<ReturnRequestJpaEntity> findByTenantIdOrderByCreatedAtDesc(String tenantId, Pageable pageable);

    Page<ReturnRequestJpaEntity> findByTenantIdAndStatusInOrderByCreatedAtDesc(
            String tenantId, Collection<ReturnStatus> statuses, Pageable pageable);
}
