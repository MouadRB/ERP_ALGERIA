/**
 * engine-a return request (ReturnRequestResponse) → web app RetourItem
 * (apps/web/modules/oms/hooks/useOMSRetours.ts).
 */

/** Returns still being handled: the "Retours en cours" list. */
const OPEN_RETURN_STATUSES = ['REQUESTED', 'PICKUP_ARRANGED', 'IN_INSPECTION'];

/**
 * Engine reason codes are free text. These standard codes map onto the UI's chip
 * categories; any other code shows with a neutral chip and its own message.
 */
const REASON_CODES = Object.freeze({
  PRICE_REFUSED: { category: 'refus_prix', label: 'Refus du prix' },
  WRONG_SIZE: { category: 'mauvaise_taille', label: 'Mauvaise taille' },
  DAMAGED: { category: 'endommage', label: 'Article endommagé' },
  CUSTOMER_ABSENT: { category: 'absent_x3', label: 'Client absent' },
  NOT_AS_DESCRIBED: { category: 'ne_correspond_pas', label: 'Ne correspond pas' },
});

const RECEPTION = Object.freeze({
  REQUESTED: { key: 'transit', label: 'Retour demandé' },
  PICKUP_ARRANGED: { key: 'transit', label: 'En transit retour' },
  // engine-a quarantines the stock when the pickup is arranged (REQUESTED → IN_INSPECTION)
  IN_INSPECTION: { key: 'quarantaine', label: 'Quarantaine — à inspecter' },
});

const carrierName = (code) => {
  if (!code) return '—';
  if (code === 'MANUAL') return 'Manuel';
  return code.charAt(0).toUpperCase() + code.slice(1).toLowerCase();
};

/**
 * @param raw       engine ReturnRequestResponse
 * @param order     engine OrderResponse of the returned order, or null if unavailable
 * @param shipment  engine CarrierShipmentResponse of the order, or null
 */
const transformReturn = (raw, order = null, shipment = null) => {
  const reason = REASON_CODES[raw.reasonCode];
  const reception = RECEPTION[raw.status] ?? { key: 'transit', label: raw.status };
  const lines = raw.lines ?? [];
  const first = lines[0];
  const orderLine = first && (order?.lines ?? []).find((l) => l.skuCode === first.skuCode);
  const firstName = orderLine?.productNameFr ?? first?.skuCode ?? '—';
  const addr = order?.shippingAddress ?? {};

  return {
    id: raw.returnId,
    orderId: raw.orderId,
    orderRef: `#${order?.externalOrderRef ?? String(raw.orderId).slice(0, 8).toUpperCase()}`,
    customerPhone: addr.phone ?? '—',
    customerNameFr: addr.recipientName ?? '—',
    produit: lines.length > 1 ? `${firstName} (+${lines.length - 1})` : firstName,
    produitQty: lines.reduce((n, l) => n + (l.quantity ?? 0), 0),
    // Once a return pickup is arranged, its carrier (no tracking number in engine-a yet)
    // replaces the outbound shipment's: never pair one carrier with another's tracking.
    carrier: carrierName(raw.carrierCode ?? shipment?.carrierCode),
    trackingNumber: raw.carrierCode ? '—' : shipment?.trackingNumber ?? '—',
    raisonRetour: raw.reasonMessage || reason?.label || raw.reasonCode,
    raisonCategory: reason?.category ?? null,
    etatReception: reception.label,
    etatReceptionKey: reception.key,
    engineStatus: raw.status,
    returnedAt: raw.createdAt,
    inspectedAt: null, // engine-a records no inspection timestamp yet
  };
};

module.exports = { OPEN_RETURN_STATUSES, REASON_CODES, transformReturn };
