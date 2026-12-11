package com.dz.erp.oms.integration.application.dto;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * Per-carrier shipment figures for the tracking dashboard (current tenant). Raw data:
 * counts are per <em>order</em> status so callers group the lifecycle their own way.
 *
 * @param enabled               the carrier's adapter is enabled in this deployment
 * @param countsByOrderStatus   shipped orders per order status
 * @param avgDeliveryHours      mean time from submission to delivery; null when nothing was delivered
 * @param wilayaCount           distinct shipping wilayas served
 * @param recentShipments       the latest shipments, newest first
 */
public record CarrierSummaryResponse(
        String carrierCode,
        boolean enabled,
        Map<String, Long> countsByOrderStatus,
        Double avgDeliveryHours,
        long wilayaCount,
        List<RecentShipment> recentShipments
) {
    public record RecentShipment(
            String trackingNumber, String orderId, String orderRef, String wilayaCode,
            String orderStatus, LocalDateTime updatedAt) {}
}
