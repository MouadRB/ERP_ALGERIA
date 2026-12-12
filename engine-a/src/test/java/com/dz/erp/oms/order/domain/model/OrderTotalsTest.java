package com.dz.erp.oms.order.domain.model;

import com.dz.erp.shared.exception.BusinessException;
import com.dz.erp.shared.exception.ErrorCode;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class OrderTotalsTest {

    // 2 × (1000 HT / 1190 TTC) + 1 × (500 HT / 595 TTC): HT 2500, tax 475.
    private static final List<OrderLine> LINES = List.of(
            OrderLine.create("SKU-1", null, "A", "A", bd("1000"), bd("1190"), "TVA_19", 2),
            OrderLine.create("SKU-2", null, "B", "B", bd("500"), bd("595"), "TVA_19", 1));

    @Test
    void acceptsTotalsThatAddUp() {
        assertThatCode(() -> OrderTotals.verify(bd("2500.00"), bd("475.00"), bd("400"), bd("3375.00"), LINES))
                .doesNotThrowAnyException();
    }

    @Test
    void toleratesOneCentOfTaxRoundingPerLine() {
        assertThatCode(() -> OrderTotals.verify(bd("2500"), bd("475.02"), bd("0"), bd("2975.02"), LINES))
                .doesNotThrowAnyException();
        assertMismatch(() -> OrderTotals.verify(bd("2500"), bd("475.03"), bd("0"), bd("2975.03"), LINES), "taxTotal");
    }

    @Test
    void refusesASubtotalThatIsNotTheSumOfTheLines() {
        assertMismatch(() -> OrderTotals.verify(bd("2000"), bd("475"), bd("0"), bd("2475"), LINES), "subtotalHt");
    }

    @Test
    void refusesAGrandTotalThatIsNotSubtotalPlusTaxPlusShipping() {
        // The COD amount the courier collects: one dinar under is still wrong.
        assertMismatch(() -> OrderTotals.verify(bd("2500"), bd("475"), bd("400"), bd("3374"), LINES), "grandTotalTtc");
        assertMismatch(() -> OrderTotals.verify(bd("2500"), bd("475"), bd("400"), bd("1"), LINES), "grandTotalTtc");
    }

    @Test
    void refusesALineWhoseTtcIsBelowItsHt() {
        var lines = List.of(OrderLine.create("SKU-1", null, "A", "A", bd("1000"), bd("900"), null, 1));
        assertMismatch(() -> OrderTotals.verify(bd("1000"), bd("0"), bd("0"), bd("1000"), lines), "unitPriceTtc");
    }

    private static void assertMismatch(org.assertj.core.api.ThrowableAssert.ThrowingCallable call, String field) {
        assertThatThrownBy(call)
                .isInstanceOfSatisfying(BusinessException.class, ex -> {
                    org.assertj.core.api.Assertions.assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.OMS_ORDER_TOTALS_MISMATCH);
                    org.assertj.core.api.Assertions.assertThat(ex.getMessageArgs()[0]).isEqualTo(field);
                });
    }

    private static BigDecimal bd(String v) { return new BigDecimal(v); }
}
