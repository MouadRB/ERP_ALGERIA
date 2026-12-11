package com.dz.erp.oms.integration.infrastructure.persistence;

import com.dz.erp.oms.integration.application.dto.CarrierSummaryResponse.RecentShipment;
import com.dz.erp.oms.integration.domain.port.CarrierSummaryQueryPort;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

@Component
public class CarrierSummaryQueryAdapter implements CarrierSummaryQueryPort {

    @PersistenceContext
    private EntityManager em;

    /** Native timestamps come back as LocalDateTime (Hibernate 6+) or Timestamp (older drivers). */
    private static LocalDateTime toLocalDateTime(Object v) {
        if (v == null) return null;
        if (v instanceof LocalDateTime ldt) return ldt;
        if (v instanceof Timestamp ts) return ts.toLocalDateTime();
        throw new IllegalStateException("Unexpected timestamp type " + v.getClass());
    }

    @SuppressWarnings("unchecked")
    private List<Object[]> rows(String sql, String tenantId, Object... extra) {
        var q = em.createNativeQuery(sql).setParameter("tid", tenantId);
        for (int i = 0; i < extra.length; i += 2) q.setParameter((String) extra[i], extra[i + 1]);
        return q.getResultList();
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, Map<String, Long>> countsByCarrierAndOrderStatus(String tenantId) {
        var out = new TreeMap<String, Map<String, Long>>();
        for (Object[] r : rows("""
                SELECT s.carrier_code, o.status, COUNT(*)
                FROM oms_schema.carrier_shipments s
                JOIN oms_schema.orders o ON o.order_id = s.order_id AND o.tenant_id = s.tenant_id
                WHERE s.tenant_id = :tid
                GROUP BY s.carrier_code, o.status
                """, tenantId)) {
            out.computeIfAbsent((String) r[0], k -> new TreeMap<>()).put((String) r[1], ((Number) r[2]).longValue());
        }
        return out;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, Double> avgDeliveryHoursByCarrier(String tenantId) {
        var out = new TreeMap<String, Double>();
        for (Object[] r : rows("""
                SELECT carrier_code,
                       AVG(EXTRACT(EPOCH FROM (delivered_at - COALESCE(submitted_at, created_at)))) / 3600.0
                FROM oms_schema.carrier_shipments
                WHERE tenant_id = :tid AND delivered_at IS NOT NULL
                GROUP BY carrier_code
                """, tenantId)) {
            out.put((String) r[0], ((Number) r[1]).doubleValue());
        }
        return out;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, Long> wilayaCountByCarrier(String tenantId) {
        var out = new TreeMap<String, Long>();
        for (Object[] r : rows("""
                SELECT s.carrier_code, COUNT(DISTINCT o.ship_wilaya_code)
                FROM oms_schema.carrier_shipments s
                JOIN oms_schema.orders o ON o.order_id = s.order_id AND o.tenant_id = s.tenant_id
                WHERE s.tenant_id = :tid
                GROUP BY s.carrier_code
                """, tenantId)) {
            out.put((String) r[0], ((Number) r[1]).longValue());
        }
        return out;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, List<RecentShipment>> recentByCarrier(String tenantId, int perCarrier) {
        var out = new TreeMap<String, List<RecentShipment>>();
        for (Object[] r : rows("""
                SELECT carrier_code, tracking_number, order_id, external_order_ref, ship_wilaya_code, status, updated_at
                FROM (
                    SELECT s.carrier_code, s.tracking_number, CAST(o.order_id AS varchar) AS order_id,
                           o.external_order_ref, o.ship_wilaya_code, o.status, s.updated_at,
                           ROW_NUMBER() OVER (PARTITION BY s.carrier_code ORDER BY s.updated_at DESC) AS rn
                    FROM oms_schema.carrier_shipments s
                    JOIN oms_schema.orders o ON o.order_id = s.order_id AND o.tenant_id = s.tenant_id
                    WHERE s.tenant_id = :tid
                ) ranked
                WHERE rn <= :n
                ORDER BY carrier_code, updated_at DESC
                """, tenantId, "n", perCarrier)) {
            out.computeIfAbsent((String) r[0], k -> new ArrayList<>()).add(new RecentShipment(
                    (String) r[1], (String) r[2], (String) r[3], (String) r[4], (String) r[5],
                    toLocalDateTime(r[6])));
        }
        return out;
    }
}
