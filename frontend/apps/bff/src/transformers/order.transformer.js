/**
 * engine-a OMS order (OrderResponse) → web app Order (packages/shared order.types.ts).
 *
 * The two sides model the order lifecycle differently, so statuses are mapped here.
 * Business decisions to confirm are marked REVIEW.
 */

/** engine-a OrderStatus → UI OrderState */
const ENGINE_TO_UI_STATUS = Object.freeze({
  RECEIVED: 'Draft',
  VALIDATED: 'Draft',
  AWAITING_STOCK: 'Draft', // REVIEW: no UI state for "waiting for stock"
  RESERVED: 'AwaitingValidation', // the only status the engine lets an operator confirm
  REJECTED: 'Cancelled', // REVIEW: rejected at intake (invalid channel/address/product)
  CONFIRMED: 'Confirmed',
  PACKED: 'AwaitingPickup',
  SHIPMENT_REQUESTED: 'AwaitingPickup',
  HANDED_TO_CARRIER: 'HandedToCarrier',
  IN_TRANSIT: 'OutForDelivery',
  DELIVERED: 'DeliveredCOD_Confirmed',
  DELIVERY_FAILED: 'DeliveryFailed_Absent',
  RETURN_REQUESTED: 'ReturnInTransit_Refused',
  RETURN_IN_INSPECTION: 'ReturnInTransit_Refused',
  RETURNED: 'Returned',
  COMPLETED: 'COD_Remitted', // REVIEW: engine "completed" = closed after delivery/remittance
  CANCELLED: 'Cancelled',
});

/** UI OrderState → the engine statuses it covers (for list filters). */
const UI_TO_ENGINE_STATUSES = Object.freeze(
  Object.entries(ENGINE_TO_UI_STATUS).reduce((acc, [engine, ui]) => {
    (acc[ui] ??= []).push(engine);
    return acc;
  }, {}),
);

/** UI carrier names ↔ engine-a carrier codes. Procolis is ZR Express's platform. */
const CARRIER_CODES = Object.freeze({
  Yalidine: 'YALIDINE',
  Maystro: 'MAYSTRO',
  Ecotrack: 'ECOTRACK',
  Procolis: 'ZREXPRESS',
});
const CARRIER_NAMES = Object.freeze({
  ...Object.fromEntries(Object.entries(CARRIER_CODES).map(([name, code]) => [code, name])),
  MANUAL: 'Manuel',
});
const carrierNameOf = (code) => (code ? CARRIER_NAMES[code] ?? code : null);

const toNumber = (v) => (v === null || v === undefined ? 0 : Number(v));

/** Algerian VAT: 19 % standard, 9 % reduced, 0 % exempt. Derived from the line prices. */
const tvaRateOf = (line) => {
  const ht = toNumber(line.unitPriceHt);
  const ttc = toNumber(line.unitPriceTtc);
  if (!ht || ttc <= ht) return 'exempt';
  return ttc / ht < 1.14 ? 'reduced' : 'standard';
};

const transformOrder = (raw) => {
  const addr = raw.shippingAddress ?? {};
  const created = (raw.statusHistory ?? [])[0];
  return {
    id: raw.orderId,
    reference: raw.externalOrderRef ?? String(raw.orderId).slice(0, 8).toUpperCase(),
    customerPhone: addr.phone ?? '',
    customerNameFr: addr.recipientName ?? '',
    customerNameAr: addr.recipientName ?? '',
    wilayaCode: addr.wilayaCode ?? '',
    commune: addr.commune ?? '',
    address: [addr.line1, addr.line2, addr.commune].filter(Boolean).join(', '),
    items: (raw.lines ?? []).map((l) => ({
      productId: l.variantId ?? '',
      sku: l.skuCode,
      nameFr: l.productNameFr ?? l.skuCode,
      nameAr: l.productNameAr ?? '',
      quantity: l.quantity,
      unitPriceHT: toNumber(l.unitPriceHt),
      unitPriceTTC: toNumber(l.unitPriceTtc),
      tvaRate: tvaRateOf(l),
    })),
    totalHT: toNumber(raw.subtotalHt),
    totalTVA: toNumber(raw.taxTotal),
    totalTTC: toNumber(raw.grandTotalTtc),
    codAmount: raw.paymentMethod === 'COD' ? toNumber(raw.grandTotalTtc) : 0,
    status: ENGINE_TO_UI_STATUS[raw.status] ?? 'Draft',
    engineStatus: raw.status, // exact engine status, for display and debugging
    // Not tracked by engine-a yet: null rather than an invented value.
    carrier: carrierNameOf(raw.carrierCode),
    source: raw.channelCode ?? '',
    deliveryAttempts: 0,
    autoCancelAt: null,
    riskLevel: null,
    fraudScore: null,
    createdBy: created?.actorUserId ?? raw.customerId ?? '',
    createdAt: raw.placedAt,
    updatedAt: raw.updatedAt ?? raw.placedAt,
    revenueRecognizedAt: raw.deliveredAt ?? null,
  };
};

const uiCountsOf = (countsByEngineStatus = {}) => {
  const counts = {};
  Object.entries(countsByEngineStatus).forEach(([engineStatus, n]) => {
    const ui = ENGINE_TO_UI_STATUS[engineStatus];
    if (ui) counts[ui] = (counts[ui] ?? 0) + Number(n);
  });
  return counts;
};

/**
 * engine-a carrier summaries → inputs of the shared carrier-card formula, keyed by the
 * UI's carrier names. MANUAL shipments have no card but count in the total.
 */
const suiviInputsFromEngine = (summaries = []) => {
  const byCode = Object.fromEntries(summaries.map((c) => [c.carrierCode, c]));
  const cards = {};
  Object.entries(CARRIER_CODES).forEach(([name, code]) => {
    const c = byCode[code];
    const enabled = Boolean(c?.enabled);
    cards[name] = {
      connected: enabled,
      apiVersion: null,
      counts: uiCountsOf(c?.countsByOrderStatus),
      delaiMoyen: c?.avgDeliveryHours == null ? null : Math.round(c.avgDeliveryHours / 24),
      wilayas: c ? Number(c.wilayaCount ?? 0) : 0,
      recentShipments: (c?.recentShipments ?? []).map((r) => ({
        trk: r.trackingNumber ?? '—',
        orderRef: `#${r.orderRef ?? String(r.orderId).slice(0, 8).toUpperCase()}`,
        wilaya: r.wilayaCode ?? '',
        status: ENGINE_TO_UI_STATUS[r.orderStatus] ?? r.orderStatus,
      })),
      note: enabled ? undefined : 'Intégration non activée sur ce serveur.',
    };
  });
  const totalShipments = summaries.reduce(
    (n, c) => n + Object.values(c.countsByOrderStatus ?? {}).reduce((m, v) => m + Number(v), 0),
    0,
  );
  return { cards, totalShipments };
};

/** engine-a's system user (automatic cancellations, e.g. expired stock reservations). */
const SYSTEM_USER_ID = 'system-oms';

/** Keycloak user ids are UUIDs; engine-a stores no display name yet. */
const operatorLabel = (userId) => (userId ? `Opérateur ${String(userId).slice(0, 8)}` : null);

/**
 * engine-a OrderAnalyticsGroup → a weighted order for the shared analytics formula.
 * The end-of-day timestamp keeps every group of the first day inside the period cutoff.
 */
const analyticsOrderFromGroup = (g) => {
  const operator = g.confirmedBy ?? (g.cancelledBy !== SYSTEM_USER_ID ? g.cancelledBy : null);
  return {
    count: Number(g.count),
    createdAt: `${g.day}T23:59:59Z`,
    status: ENGINE_TO_UI_STATUS[g.status] ?? 'Draft',
    wilayaCode: g.wilayaCode ?? '',
    carrier: carrierNameOf(g.carrierCode),
    confirmedBy: operatorLabel(operator),
    autoCancelled: g.cancelledBy === SYSTEM_USER_ID,
    cancelReason:
      g.cancelledBy === SYSTEM_USER_ID
        ? 'Réservation expirée (annulation automatique)'
        : g.cancelReason ?? null,
  };
};

/** engine-a OrderStatsResponse → inputs of the shared dashboard formula. */
const statsInputsFromEngine = (raw) => {
  const counts = uiCountsOf(raw.countsByStatus);
  const carriersEnLivraison = { Yalidine: 0, Maystro: 0, autres: 0 };
  Object.entries(raw.inDeliveryByCarrier ?? {}).forEach(([code, n]) => {
    if (code === 'YALIDINE') carriersEnLivraison.Yalidine += Number(n);
    else if (code === 'MAYSTRO') carriersEnLivraison.Maystro += Number(n);
    else carriersEnLivraison.autres += Number(n);
  });
  return {
    counts,
    caLivres: toNumber(raw.deliveredCodTotalTtc),
    carriersEnLivraison,
    expirentBientot: Number(raw.expiringSoon ?? 0),
    annulesAuto: Number(raw.autoCancelled ?? 0),
  };
};

module.exports = {
  CARRIER_CODES,
  ENGINE_TO_UI_STATUS,
  UI_TO_ENGINE_STATUSES,
  carrierNameOf,
  transformOrder,
  statsInputsFromEngine,
  suiviInputsFromEngine,
  analyticsOrderFromGroup,
};
