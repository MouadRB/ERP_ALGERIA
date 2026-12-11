package com.dz.erp.oms.integration.application;

import com.dz.erp.oms.integration.application.dto.CarrierSummaryResponse;
import com.dz.erp.oms.integration.domain.port.CarrierSummaryQueryPort;
import com.dz.erp.oms.shared.port.CarrierCatalogPort;
import com.dz.erp.shared.security.AuthContext;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.TreeSet;

/** Tracking dashboard: one summary per carrier that is enabled or has shipped anything. */
@Service
@RequiredArgsConstructor
public class CarrierSummaryService {

    static final int RECENT_PER_CARRIER = 4;

    private final CarrierSummaryQueryPort query;
    private final CarrierCatalogPort catalog;

    @Transactional(readOnly = true)
    public List<CarrierSummaryResponse> summary() {
        var tenantId = AuthContext.currentTenantId();
        var counts = query.countsByCarrierAndOrderStatus(tenantId);
        var delays = query.avgDeliveryHoursByCarrier(tenantId);
        var wilayas = query.wilayaCountByCarrier(tenantId);
        var recent = query.recentByCarrier(tenantId, RECENT_PER_CARRIER);
        var enabled = catalog.availableCarrierCodes();

        var codes = new TreeSet<>(enabled);
        codes.addAll(counts.keySet());
        return codes.stream()
                .map(code -> new CarrierSummaryResponse(
                        code,
                        enabled.contains(code),
                        counts.getOrDefault(code, Map.of()),
                        delays.get(code),
                        wilayas.getOrDefault(code, 0L),
                        recent.getOrDefault(code, List.of())))
                .toList();
    }
}
