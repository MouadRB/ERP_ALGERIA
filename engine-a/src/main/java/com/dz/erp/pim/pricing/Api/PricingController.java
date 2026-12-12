package com.dz.erp.pim.pricing.Api;

import com.dz.erp.pim.pricing.application.PricingService;
import com.dz.erp.pim.pricing.application.dto.*;
import com.dz.erp.shared.api.ApiResult;
import com.dz.erp.shared.security.AuthContext;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/pim/v1/products")
@RequiredArgsConstructor
public class PricingController {
    private final PricingService svc;

    @PutMapping("/{productId}/pricing")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','PRODUCT_MANAGER')")
    public ApiResult<PriceResponse> setPrice(@PathVariable String productId, @Valid @RequestBody SetPriceCommand cmd) {
        return ApiResult.ok(svc.setPrice(productId, cmd), "price.updated");
    }

    @GetMapping("/{productId}/pricing")
    @PreAuthorize("isAuthenticated()")
    public ApiResult<PriceResponse> getPrice(@PathVariable String productId) {
        return ApiResult.ok(svc.getPrice(productId));
    }

    @GetMapping("/{productId}/pricing/history")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','PRODUCT_MANAGER','FINANCE_MANAGER')")
    public ApiResult<List<PriceHistoryResponse>> history(@PathVariable String productId) {
        return ApiResult.ok(svc.getHistory(productId));
    }

    // With the old class prefix this resolved to
    // /pim/v1/products/{productId}/pricing/pim/v1/products/cost/{skuCode}.
    @PatchMapping("/cost/{skuCode}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','PROCUREMENT_MANAGER')")
    public ApiResult<Void> updateCost(@PathVariable String skuCode, @Valid @RequestBody UpdateCostCommand cmd) {
        svc.updateCostFromProcurement(skuCode, AuthContext.currentTenantId(),
                cmd.fifoCost(), cmd.weightedAvgCost(), cmd.purchaseOrderRef());
        return ApiResult.ok(null, "cost.updated");
    }
}
