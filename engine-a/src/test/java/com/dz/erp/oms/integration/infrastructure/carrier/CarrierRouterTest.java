package com.dz.erp.oms.integration.infrastructure.carrier;

import com.dz.erp.oms.integration.domain.port.CarrierPort;
import com.dz.erp.oms.integration.domain.port.CarrierRoutingPort;
import com.dz.erp.oms.integration.domain.port.OrderWilayaLookupPort;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class CarrierRouterTest {

    private static final String T = "t1";
    private final UUID order = UUID.randomUUID();
    private final CarrierRoutingPort rules = mock(CarrierRoutingPort.class);
    private final OrderWilayaLookupPort lookup = mock(OrderWilayaLookupPort.class);

    private static CarrierPort carrier(String code) {
        var c = mock(CarrierPort.class);
        when(c.carrierCode()).thenReturn(code);
        return c;
    }

    private CarrierRouter router(String... codes) {
        var ports = new java.util.ArrayList<CarrierPort>();
        for (var code : codes) ports.add(carrier(code));
        return new CarrierRouter(ports, List.of(), rules, lookup);
    }

    @Test
    void operatorAssignedCarrier_winsOverTheWilayaRule() {
        when(lookup.findAssignedCarrier(T, order)).thenReturn(Optional.of("MAYSTRO"));
        when(lookup.findShippingWilaya(T, order)).thenReturn(Optional.of("16"));
        when(rules.resolveCarrierCode(T, "16")).thenReturn(Optional.of("YALIDINE"));

        var chosen = router("MANUAL", "YALIDINE", "MAYSTRO").resolveForOrder(T, order, "MANUAL");

        assertThat(chosen.carrierCode()).isEqualTo("MAYSTRO");
    }

    @Test
    void assignedCarrierNoLongerEnabled_fallsBackToTheWilayaRule() {
        when(lookup.findAssignedCarrier(T, order)).thenReturn(Optional.of("ECOTRACK"));
        when(lookup.findShippingWilaya(T, order)).thenReturn(Optional.of("16"));
        when(rules.resolveCarrierCode(T, "16")).thenReturn(Optional.of("YALIDINE"));

        assertThat(router("MANUAL", "YALIDINE").resolveForOrder(T, order, "MANUAL").carrierCode())
                .isEqualTo("YALIDINE");
    }

    @Test
    void noAssignmentAndNoRule_usesTheDefault() {
        when(lookup.findAssignedCarrier(T, order)).thenReturn(Optional.empty());
        when(lookup.findShippingWilaya(T, order)).thenReturn(Optional.of("31"));
        when(rules.resolveCarrierCode(T, "31")).thenReturn(Optional.empty());

        assertThat(router("MANUAL", "YALIDINE").resolveForOrder(T, order, "MANUAL").carrierCode())
                .isEqualTo("MANUAL");
    }

    @Test
    void availableCarriers_areTheEnabledAdapters() {
        assertThat(router("MANUAL", "YALIDINE").availableCarrierCodes())
                .containsExactlyInAnyOrder("MANUAL", "YALIDINE");
    }
}
