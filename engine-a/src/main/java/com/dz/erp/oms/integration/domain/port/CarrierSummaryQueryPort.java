package com.dz.erp.oms.integration.domain.port;

import com.dz.erp.oms.integration.application.dto.CarrierSummaryResponse.RecentShipment;

import java.util.List;
import java.util.Map;

/** Read-side aggregates over shipments joined with their orders (tenant-scoped). */
public interface CarrierSummaryQueryPort {

    /** carrier code → order status → count. */
    Map<String, Map<String, Long>> countsByCarrierAndOrderStatus(String tenantId);

    /** carrier code → mean hours from submission (or creation) to delivery. */
    Map<String, Double> avgDeliveryHoursByCarrier(String tenantId);

    /** carrier code → distinct shipping wilayas. */
    Map<String, Long> wilayaCountByCarrier(String tenantId);

    /** carrier code → its {@code perCarrier} most recently updated shipments. */
    Map<String, List<RecentShipment>> recentByCarrier(String tenantId, int perCarrier);
}
