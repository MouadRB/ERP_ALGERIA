package com.dz.erp.oms.returns.Api;

import com.dz.erp.oms.common.OmsApiPaths;
import com.dz.erp.oms.common.OmsRoles;
import com.dz.erp.oms.returns.application.ReturnRequestService;
import com.dz.erp.oms.returns.application.dto.CreateReturnRequestCommand;
import com.dz.erp.oms.returns.application.dto.ReturnRequestResponse;
import com.dz.erp.shared.api.ApiResult;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;
import com.dz.erp.oms.returns.domain.model.ReturnStatus;
import java.util.List;
import java.util.Set;

@RestController
@RequestMapping(OmsApiPaths.RETURNS)
@RequiredArgsConstructor
public class ReturnController {

    private static final int MAX_PAGE_SIZE = 100;

    private final ReturnRequestService service;

    @PostMapping
    @PreAuthorize("hasAnyRole('" + OmsRoles.SUPER_ADMIN + "','" + OmsRoles.CS_AGENT + "')")
    public ApiResult<ReturnRequestResponse> open(@Valid @RequestBody CreateReturnRequestCommand cmd) {
        var r = service.request(cmd);
        return ApiResult.ok(service.toResponse(r), "oms.return.requested");
    }

    @PostMapping("/{returnId}/arrange-pickup")
    @PreAuthorize("hasAnyRole('" + OmsRoles.SUPER_ADMIN + "','" + OmsRoles.CS_AGENT + "')")
    public ApiResult<ReturnRequestResponse> arrangePickup(@PathVariable UUID returnId) {
        var r = service.arrangePickup(returnId);
        return ApiResult.ok(service.toResponse(r), "oms.return.pickup.arranged");
    }

    @PostMapping("/{returnId}/approve")
    @PreAuthorize("hasAnyRole('" + OmsRoles.SUPER_ADMIN + "','" + OmsRoles.CS_AGENT + "')")
    public ApiResult<ReturnRequestResponse> approve(@PathVariable UUID returnId) {
        var r = service.closeApproved(returnId);
        return ApiResult.ok(service.toResponse(r), "oms.return.closed.approved");
    }

    @PostMapping("/{returnId}/reject")
    @PreAuthorize("hasAnyRole('" + OmsRoles.SUPER_ADMIN + "','" + OmsRoles.CS_AGENT + "')")
    public ApiResult<ReturnRequestResponse> reject(@PathVariable UUID returnId) {
        var r = service.closeRejected(returnId);
        return ApiResult.ok(service.toResponse(r), "oms.return.closed.rejected");
    }

    /** Paginated list, newest first; repeat {@code status} to filter on several statuses. */
    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ApiResult<List<ReturnRequestResponse>> list(
            @RequestParam(required = false) Set<ReturnStatus> status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size
    ) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        return ApiResult.paged(service.list(status, safePage, safeSize));
    }

    @GetMapping("/{returnId}")
    @PreAuthorize("isAuthenticated()")
    public ApiResult<ReturnRequestResponse> getOne(@PathVariable UUID returnId) {
        return ApiResult.ok(service.toResponse(service.findById(returnId)));
    }
}
