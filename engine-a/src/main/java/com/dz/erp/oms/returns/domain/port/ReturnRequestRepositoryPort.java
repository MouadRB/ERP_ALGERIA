package com.dz.erp.oms.returns.domain.port;

import com.dz.erp.oms.returns.domain.model.ReturnRequest;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import com.dz.erp.oms.returns.domain.model.ReturnStatus;
import java.util.Set;

public interface ReturnRequestRepositoryPort {

    ReturnRequest save(ReturnRequest request);

    Optional<ReturnRequest> findById(String tenantId, UUID returnId);

    List<ReturnRequest> findByOrderId(String tenantId, UUID orderId);

    /** One page of returns, newest first, optionally limited to some statuses, with the total. */
    ReturnPage findPage(String tenantId, Set<ReturnStatus> statuses, int page, int size);

    record ReturnPage(List<ReturnRequest> returns, long total) {}
}
