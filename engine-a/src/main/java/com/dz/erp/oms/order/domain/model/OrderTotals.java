package com.dz.erp.oms.order.domain.model;

import com.dz.erp.shared.exception.BusinessException;
import com.dz.erp.shared.exception.ErrorCode;

import java.math.BigDecimal;
import java.util.List;

/**
 * Checks that an order's totals agree with its lines before it is accepted.
 * <p>
 * Prices are taken from the channel as sent (§4.1), but the totals must still add up:
 * the grand total is the amount the courier collects on delivery (COD), so a total that
 * does not match the lines would be collected as-is.
 * <ul>
 *   <li>subtotalHt = Σ unitPriceHt × quantity</li>
 *   <li>taxTotal = Σ (unitPriceTtc − unitPriceHt) × quantity, give or take one cent per
 *       line for the channel's rounding</li>
 *   <li>grandTotalTtc = subtotalHt + taxTotal + shippingFee</li>
 *   <li>each line: unitPriceTtc ≥ unitPriceHt</li>
 * </ul>
 * A mismatch is refused with {@link ErrorCode#OMS_ORDER_TOTALS_MISMATCH} (422).
 */
final class OrderTotals {

    static final BigDecimal CENT = new BigDecimal("0.01");

    private OrderTotals() {}

    static void verify(BigDecimal subtotalHt, BigDecimal taxTotal, BigDecimal shippingFee,
                       BigDecimal grandTotalTtc, List<OrderLine> lines) {
        BigDecimal expectedHt = BigDecimal.ZERO;
        BigDecimal expectedTax = BigDecimal.ZERO;
        for (OrderLine line : lines) {
            if (line.getUnitPriceTtc().compareTo(line.getUnitPriceHt()) < 0) {
                throw mismatch("unitPriceTtc", line.getUnitPriceTtc(), line.getUnitPriceHt());
            }
            BigDecimal qty = BigDecimal.valueOf(line.getQuantity());
            expectedHt = expectedHt.add(line.getUnitPriceHt().multiply(qty));
            expectedTax = expectedTax.add(line.getUnitPriceTtc().subtract(line.getUnitPriceHt()).multiply(qty));
        }
        if (!within(subtotalHt, expectedHt, CENT)) {
            throw mismatch("subtotalHt", subtotalHt, expectedHt);
        }
        if (!within(taxTotal, expectedTax, CENT.multiply(BigDecimal.valueOf(lines.size())))) {
            throw mismatch("taxTotal", taxTotal, expectedTax);
        }
        BigDecimal expectedGrand = subtotalHt.add(taxTotal).add(shippingFee);
        if (!within(grandTotalTtc, expectedGrand, CENT)) {
            throw mismatch("grandTotalTtc", grandTotalTtc, expectedGrand);
        }
    }

    private static boolean within(BigDecimal actual, BigDecimal expected, BigDecimal tolerance) {
        return actual.subtract(expected).abs().compareTo(tolerance) <= 0;
    }

    private static BusinessException mismatch(String field, BigDecimal sent, BigDecimal expected) {
        return new BusinessException(ErrorCode.OMS_ORDER_TOTALS_MISMATCH,
                field, sent.toPlainString(), expected.stripTrailingZeros().toPlainString());
    }
}
