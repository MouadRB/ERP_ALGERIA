package com.dz.erp.oms.order.application.dto;

import com.dz.erp.oms.order.domain.model.OrderStatus;

import java.time.LocalDate;

/**
 * {@code count} orders placed on {@code day} that share every other field. Grouped so
 * a long period stays a small payload; the caller derives its charts from the groups.
 *
 * @param confirmedBy  user who moved the order to CONFIRMED, if it was confirmed
 * @param cancelledBy  user (or {@code system-oms}) who cancelled it, if it was cancelled
 * @param cancelReason cancellation / rejection message (or code) for CANCELLED and REJECTED orders
 */
public record OrderAnalyticsGroup(
        LocalDate day,
        OrderStatus status,
        String wilayaCode,
        String carrierCode,
        String confirmedBy,
        String cancelledBy,
        String cancelReason,
        long count
) {}
