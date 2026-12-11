package com.dz.erp.oms.integration.application;

import com.dz.erp.oms.integration.application.dto.CarrierSummaryResponse;
import com.dz.erp.oms.integration.application.dto.CarrierSummaryResponse.RecentShipment;
import com.dz.erp.oms.integration.domain.port.CarrierSummaryQueryPort;
import com.dz.erp.oms.shared.port.CarrierCatalogPort;
import com.dz.erp.shared.security.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class CarrierSummaryServiceTest {

    private final CarrierSummaryQueryPort query = mock(CarrierSummaryQueryPort.class);
    private final CarrierCatalogPort catalog = mock(CarrierCatalogPort.class);
    private final CarrierSummaryService service = new CarrierSummaryService(query, catalog);

    @AfterEach
    void clear() { TenantContext.clear(); }

    @Test
    void listsEnabledCarriers_andDisabledOnesThatStillHaveShipments() {
        TenantContext.setTenantId("t1");
        when(catalog.availableCarrierCodes()).thenReturn(Set.of("MANUAL", "YALIDINE"));
        when(query.countsByCarrierAndOrderStatus("t1")).thenReturn(Map.of(
                "YALIDINE", Map.of("IN_TRANSIT", 2L, "DELIVERED", 5L),
                "MAYSTRO", Map.of("DELIVERED", 1L)));           // shipped before it was disabled
        when(query.avgDeliveryHoursByCarrier("t1")).thenReturn(Map.of("YALIDINE", 30.5));
        when(query.wilayaCountByCarrier("t1")).thenReturn(Map.of("YALIDINE", 3L, "MAYSTRO", 1L));
        when(query.recentByCarrier("t1", CarrierSummaryService.RECENT_PER_CARRIER)).thenReturn(Map.of(
                "YALIDINE", List.of(new RecentShipment("YAL-1", "o1", "WEB-1", "16", "IN_TRANSIT", null))));

        var byCode = service.summary().stream()
                .collect(java.util.stream.Collectors.toMap(CarrierSummaryResponse::carrierCode, s -> s));

        assertThat(byCode).containsOnlyKeys("MANUAL", "MAYSTRO", "YALIDINE");
        assertThat(byCode.get("YALIDINE").enabled()).isTrue();
        assertThat(byCode.get("YALIDINE").avgDeliveryHours()).isEqualTo(30.5);
        assertThat(byCode.get("YALIDINE").recentShipments()).hasSize(1);
        assertThat(byCode.get("MAYSTRO").enabled()).isFalse();
        assertThat(byCode.get("MANUAL").countsByOrderStatus()).isEmpty();
        assertThat(byCode.get("MANUAL").avgDeliveryHours()).isNull();
    }
}
