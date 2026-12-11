package com.dz.erp.oms.integration.Api;

import com.dz.erp.oms.common.OmsApiPaths;
import com.dz.erp.oms.shared.port.CarrierCatalogPort;
import com.dz.erp.shared.api.ApiResult;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** {@code GET /oms/v1/carriers} — carriers that can be assigned to an order in this deployment. */
@RestController
@RequestMapping(OmsApiPaths.CARRIERS)
@RequiredArgsConstructor
public class CarrierController {

    private final CarrierCatalogPort catalog;

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ApiResult<List<String>> available() {
        return ApiResult.ok(catalog.availableCarrierCodes().stream().sorted().toList());
    }
}
