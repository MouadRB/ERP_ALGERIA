package com.dz.erp.oms.order.application.dto;

import com.dz.erp.oms.order.domain.model.OrderStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;

/**
 * Tenant-wide OMS dashboard figures. Raw counts only: rates and groupings are left
 * to the caller, which knows how it presents the lifecycle.
 *
 * @param countsByStatus       every {@link OrderStatus}, zero included
 * @param deliveredCodTotalTtc cash to collect: grand totals of DELIVERED cash-on-delivery orders
 * @param inDeliveryByCarrier  HANDED_TO_CARRIER / IN_TRANSIT orders per carrier code ("" = no shipment)
 * @param autoCancelled        CANCELLED orders cancelled by the system (SOFT reservation expiry)
 * @param expiringSoon         RESERVED orders whose SOFT reservation expires within {@code expiringWindowMinutes}
 */
public record OrderStatsResponse(
        Map<OrderStatus, Long> countsByStatus,
        BigDecimal deliveredCodTotalTtc,
        Map<String, Long> inDeliveryByCarrier,
        long autoCancelled,
        long expiringSoon,
        int expiringWindowMinutes,
        Instant generatedAt
) {}
