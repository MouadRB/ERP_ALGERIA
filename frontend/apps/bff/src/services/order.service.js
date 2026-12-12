const env = require('../config/env');
const { engineRequest, notAvailableYet } = require('../lib/engineClient');
const {
  transformOrder,
  UI_TO_ENGINE_STATUSES,
  statsInputsFromEngine,
  CARRIER_CODES,
  carrierNameOf,
  suiviInputsFromEngine,
  analyticsOrderFromGroup,
} = require('../transformers/order.transformer');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const { computeStats, statsFromCounts } = require('./oms-stats.service');
const { computeQueue } = require('./oms-queue.service');
const { carrierCard, computeCarrierSuivi } = require('./oms-suivi.service');
const { PERIOD_DAYS, computeAnalytics } = require('./oms-analytics.service');

const mockOrders = () => require('../mocks/oms-orders.mock');
const pimProducts = () => require('../mocks/pim-products.mock');

const nextOrderSequence = (orders) => {
  const max = orders.reduce((acc, o) => {
    const ref = o.reference || '';
    const match = ref.match(/ORD-\d{4}-(\d+)/i);
    if (!match) return acc;
    const num = parseInt(match[1], 10);
    return Number.isFinite(num) ? Math.max(acc, num) : acc;
  }, 0);
  return max + 1;
};

const padSeq = (n, len = 5) => String(n).padStart(len, '0');

const normalizeList = (value) => {
  if (!value) return null;
  if (Array.isArray(value)) return value.filter(Boolean);
  return String(value)
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
};

const sortOrders = (orders, sort) => {
  const sorted = [...orders];
  switch (sort) {
    case 'montant':
      sorted.sort((a, b) => (b.codAmount ?? 0) - (a.codAmount ?? 0));
      break;
    case 'statut':
      sorted.sort((a, b) => a.status.localeCompare(b.status));
      break;
    case 'wilaya':
      sorted.sort((a, b) =>
        (a.wilayaCode ?? '').localeCompare(b.wilayaCode ?? ''),
      );
      break;
    case 'date_desc':
    default:
      sorted.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      break;
  }
  return sorted;
};

const filterOrders = (
  orders,
  { status, carrier, wilaya, search, dateFrom, dateTo, codMin, codMax, riskLevel, source, attempts, hasCarrier, sort, customerId },
) => {
  let filtered = orders;
  if (customerId) filtered = filtered.filter((o) => o.customerId === customerId);
  if (status) filtered = filtered.filter((o) => o.status === status);
  if (carrier) filtered = filtered.filter((o) => o.carrier === carrier);
  if (wilaya) {
    filtered = filtered.filter(
      (o) => (o.wilayaCode ?? o.customer?.wilayaCode) === wilaya,
    );
  }
  if (search) {
    const q = search.toLowerCase();
    filtered = filtered.filter(
      (o) =>
        o.reference.toLowerCase().includes(q) ||
        o.customerNameFr.toLowerCase().includes(q) ||
        o.customerPhone.includes(q),
    );
  }

  if (dateFrom) {
    const from = new Date(dateFrom);
    if (!Number.isNaN(from.getTime())) {
      filtered = filtered.filter((o) => new Date(o.createdAt) >= from);
    }
  }
  if (dateTo) {
    const to = new Date(dateTo);
    if (!Number.isNaN(to.getTime())) {
      filtered = filtered.filter((o) => new Date(o.createdAt) <= to);
    }
  }
  if (typeof codMin === 'number') {
    filtered = filtered.filter((o) => (o.codAmount ?? 0) >= codMin);
  }
  if (typeof codMax === 'number') {
    filtered = filtered.filter((o) => (o.codAmount ?? 0) <= codMax);
  }
  const riskLevels = normalizeList(riskLevel);
  if (riskLevels && riskLevels.length > 0) {
    filtered = filtered.filter((o) => riskLevels.includes(o.riskLevel));
  }
  const sources = normalizeList(source);
  if (sources && sources.length > 0) {
    filtered = filtered.filter((o) => sources.includes(o.source));
  }
  if (typeof attempts === 'number') {
    filtered = filtered.filter((o) => (o.deliveryAttempts ?? 0) === attempts);
  }
  if (hasCarrier === true) {
    filtered = filtered.filter((o) => Boolean(o.carrier));
  }
  if (hasCarrier === false) {
    filtered = filtered.filter((o) => !o.carrier);
  }
  return sortOrders(filtered, sort);
};

const getOrders = async ({
  page = 1,
  pageSize = 20,
  search,
  status,
  carrier,
  wilaya,
  dateFrom,
  dateTo,
  codMin,
  codMax,
  riskLevel,
  source,
  attempts,
  hasCarrier,
  sort,
  customerId,
} = {}) => {
  if (env.useMock) {
    const all = mockOrders();
    const filtered = filterOrders(all, {
      status,
      carrier,
      wilaya,
      search,
      dateFrom,
      dateTo,
      codMin,
      codMax,
      riskLevel,
      source,
      attempts,
      hasCarrier,
      sort,
      customerId,
    });
    const total = filtered.length;
    const start = (page - 1) * pageSize;
    const data = filtered.slice(start, start + pageSize);
    return { data, meta: { total, page, pageSize } };
  }

  const unsupported = Object.entries({
    search, carrier, wilaya, dateFrom, dateTo, codMin, codMax, riskLevel, source, attempts,
    hasCarrier, customerId, sort: sort === 'date_desc' ? undefined : sort,
  })
    .filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0))
    .map(([k]) => k);
  if (unsupported.length) {
    // Better an explicit refusal than a list that silently ignores the filter.
    throw notAvailableYet(`Filtre(s) ${unsupported.join(', ')}`);
  }

  const params = new URLSearchParams({ page: String(page - 1), size: String(pageSize) });
  if (status) {
    const engineStatuses = [status].flat().flatMap((s) => UI_TO_ENGINE_STATUSES[s] ?? []);
    if (engineStatuses.length === 0) return { data: [], meta: { total: 0, page, pageSize } };
    engineStatuses.forEach((s) => params.append('status', s));
  }

  const body = await engineRequest(`${env.engineAUrl}/oms/v1/orders?${params}`);
  return {
    data: (body.data ?? []).map(transformOrder),
    meta: { total: body.pagination?.totalElements ?? 0, page, pageSize },
  };
};

const getOrderById = async (id) => {
  if (env.useMock) {
    const order = mockOrders().find((o) => o.id === id);
    return order ?? null;
  }
  if (!UUID_RE.test(id)) return null; // engine ids are UUIDs
  try {
    const body = await engineRequest(`${env.engineAUrl}/oms/v1/orders/${encodeURIComponent(id)}`);
    return transformOrder(body.data);
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
};

/** Carriers that can be assigned: all of them in mock mode, the enabled ones in engine-a. */
const getAvailableCarriers = async () => {
  if (env.useMock) return Object.keys(CARRIER_CODES);
  const body = await engineRequest(`${env.engineAUrl}/oms/v1/carriers`);
  return (body.data ?? []).map(carrierNameOf).filter((name) => name in CARRIER_CODES);
};

const getStats = async () => {
  if (env.useMock) return computeStats(mockOrders());
  const body = await engineRequest(`${env.engineAUrl}/oms/v1/orders/stats`);
  return statsFromCounts(statsInputsFromEngine(body.data));
};

const getQueue = async () => {
  if (env.useMock) return computeQueue(mockOrders());
  throw notAvailableYet('La file OMS');
};

const getCarrierSuivi = async () => {
  if (env.useMock) return computeCarrierSuivi(mockOrders());
  const body = await engineRequest(`${env.engineAUrl}/oms/v1/shipments/summary`);
  const { cards, totalShipments } = suiviInputsFromEngine(body.data);
  const carriers = Object.fromEntries(
    Object.entries(cards).map(([name, inputs]) => [name, carrierCard(inputs)]),
  );
  return {
    totalActiveCarriers: Object.values(carriers).filter((c) => c.connected).length,
    totalShipments,
    carriers,
  };
};

const getAnalytics = async (period = '7d') => {
  if (env.useMock) return computeAnalytics(mockOrders(), period);
  // First day of the period, as computeAnalytics buckets it (UTC dates).
  const days = PERIOD_DAYS[period] ?? 7;
  const from = new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const body = await engineRequest(`${env.engineAUrl}/oms/v1/orders/analytics?from=${encodeURIComponent(from)}`);
  return computeAnalytics((body.data ?? []).map(analyticsOrderFromGroup), period);
};

const confirmOrder = async (id, userId) => {
  if (env.useMock) {
    const order = mockOrders().find((o) => o.id === id);
    if (!order) return null;
    const prevStatus = order.status;
    order.status = 'Confirmed';
    order.confirmedBy = userId ?? 'Mock Operator';
    order.updatedAt = new Date().toISOString();
    order.history = order.history ?? [];
    order.history.push({
      at: order.updatedAt,
      from: prevStatus,
      to: 'Confirmed',
      by: order.confirmedBy,
      role: 'CS_AGENT',
      reason: null,
    });
    return order;
  }

  if (!UUID_RE.test(id)) return null;
  const body = await engineRequest(`${env.engineAUrl}/oms/v1/orders/${encodeURIComponent(id)}/confirm`, { method: 'POST' });
  return transformOrder(body.data);
};

const cancelOrder = async (id, reason, userId) => {
  if (env.useMock) {
    const order = mockOrders().find((o) => o.id === id);
    if (!order) return null;
    const prevStatus = order.status;
    order.status = 'Cancelled';
    order.cancelReason = reason;
    order.updatedAt = new Date().toISOString();
    order.history = order.history ?? [];
    order.history.push({
      at: order.updatedAt,
      from: prevStatus,
      to: 'Cancelled',
      by: userId ?? 'Mock Operator',
      role: 'CS_AGENT',
      reason,
    });
    return order;
  }

  if (!UUID_RE.test(id)) return null;
  const params = new URLSearchParams({ reasonCode: 'OMS_ORDER_CANCELLED_BY_USER' });
  if (reason) params.set('reasonMessage', reason);
  const body = await engineRequest(`${env.engineAUrl}/oms/v1/orders/${encodeURIComponent(id)}/cancel?${params}`, {
    method: 'POST',
  });
  return transformOrder(body.data);
};

const assignCarrier = async (id, carrier, userId) => {
  if (env.useMock) {
    const order = mockOrders().find((o) => o.id === id);
    if (!order) return null;
    const prevStatus = order.status;
    order.carrier = carrier;
    order.trackingNumber = order.trackingNumber ?? `TRK-${carrier.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-6)}`;
    order.tracking = order.tracking ?? { carrier: null, trackingNumber: null, events: [], attempts: [] };
    order.tracking.carrier = carrier;
    order.tracking.trackingNumber = order.trackingNumber;
    if (order.status === 'Confirmed') order.status = 'AwaitingPickup';
    order.updatedAt = new Date().toISOString();
    order.history = order.history ?? [];
    order.history.push({
      at: order.updatedAt,
      from: prevStatus,
      to: order.status,
      by: userId ?? 'Mock Operator',
      role: 'CS_AGENT',
      reason: `Carrier assigne: ${carrier}`,
    });
    return order;
  }

  if (!UUID_RE.test(id)) return null;
  const params = new URLSearchParams({ carrierCode: CARRIER_CODES[carrier] ?? carrier });
  const body = await engineRequest(`${env.engineAUrl}/oms/v1/orders/${encodeURIComponent(id)}/carrier?${params}`, {
    method: 'POST',
  });
  return transformOrder(body.data);
};

const createOrder = async (payload) => {
  if (env.useMock) {
    const orders = mockOrders();
    const seq = nextOrderSequence(orders);
    const id = `ord-2025-${padSeq(seq)}`;
    const reference = `ORD-2025-${padSeq(seq)}`;
    const now = new Date();

    const products = pimProducts();
    const items = (payload.items ?? []).map((it) => {
      const product = products.find((p) => p.sku === it.sku) ?? {};
      const qty = it.quantity ?? it.qty ?? 1;
      const unitPriceTTC = product.priceTTC ?? it.priceTTC ?? 0;
      const total = unitPriceTTC * qty;
      return {
        productId: product.id ?? it.productId ?? it.sku ?? 'PRD-UNKNOWN',
        sku: it.sku,
        nameFr: product.nameFr ?? it.nameFr ?? 'Produit',
        nameAr: product.nameAr ?? it.nameAr ?? 'Produit',
        quantity: qty,
        qty,
        unitPriceHT: Math.round(unitPriceTTC / 1.19),
        unitPriceTTC,
        prixUnitTTC: unitPriceTTC,
        tvaRate: product.tvaRate ?? 'standard',
        total,
      };
    });

    const totalTTC = items.reduce((s, it) => s + it.total, 0);
    const totalHT = Math.round(totalTTC / 1.19);
    const totalTVA = totalTTC - totalHT;

    const stockOk = true; // mock stock check
    const nextStatus = stockOk ? 'AwaitingValidation' : 'Draft';
    const autoCancelAt = stockOk
      ? new Date(Date.now() + 120 * 60 * 1000).toISOString()
      : null;

    const order = {
      id,
      reference,
      status: nextStatus,
      customerPhone: payload.telephone ?? payload.customerPhone ?? '',
      customerNameFr: payload.nomComplet ?? payload.customerNameFr ?? '',
      customerNameAr: payload.customerNameAr ?? payload.nomComplet ?? '',
      wilayaCode: payload.wilayaCode ?? '',
      address: payload.adresse ?? payload.address ?? '',
      commune: payload.commune ?? '',
      source: payload.source ?? 'Saisie manuelle',
      noteInterne: payload.noteInterne ?? null,

      items,
      totalHT,
      totalTVA,
      totalTTC,
      codAmount: totalTTC,
      revenueRecognizedAt: null,

      carrier: null,
      trackingNumber: null,
      deliveryAttempts: 0,
      autoCancelAt,

      riskLevel: 'LOW',
      fraudScore: 0.1,
      riskSignals: [],

      confirmedBy: null,
      cancelReason: null,

      history: stockOk
        ? [
          {
            at: now.toISOString(),
            from: 'Draft',
            to: 'AwaitingValidation',
            by: 'Systeme',
            role: 'system',
            reason: null,
          },
        ]
        : [],
      tracking: { carrier: null, trackingNumber: null, events: [], attempts: [] },
      paiement: {
        totalHT,
        totalTVA,
        totalTTC,
        codAmount: totalTTC,
        paymentStatus: 'En attente de confirmation',
        revenueRecognizedAt: null,
        carrierRemittance: null,
      },
      customer: {
        nameFr: payload.nomComplet ?? payload.customerNameFr ?? '',
        nameAr: payload.customerNameAr ?? payload.nomComplet ?? '',
        phone: payload.telephone ?? payload.customerPhone ?? '',
        wilaya: payload.wilayaName ?? payload.wilayaCode ?? '',
        wilayaCode: payload.wilayaCode ?? '',
        address: payload.adresse ?? payload.address ?? '',
        orderCount: 0,
        fraudScore: 0.1,
        riskLevel: 'LOW',
        riskSignals: [],
        blacklisted: false,
        lastDelivery: null,
      },

      createdBy: payload.createdBy ?? 'usr-ops-001',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    orders.push(order);
    return order;
  }

  throw notAvailableYet('La création de commande depuis le back-office');
};

const handleReturnAction = async (id, action, payload = {}) => {
  if (env.useMock) {
    const orders = mockOrders();
    const order = orders.find((o) => o.id === id);
    if (!order) return null;
    const now = new Date().toISOString();
    const prevStatus = order.status;

    if (action === 'reintegrate') {
      order.returnOutcome = 'resalable';
      order.status = 'Returned';
    }

    if (action === 'declare_loss') {
      order.returnOutcome = 'destroyed';
      order.status = 'Returned';
    }

    let newOrder = null;
    if (action === 'resend') {
      order.returnOutcome = 'resent';
      order.status = 'Returned';
      newOrder = await createOrder({
        nomComplet: order.customerNameFr,
        telephone: order.customerPhone,
        wilayaCode: order.wilayaCode,
        adresse: order.address,
        commune: order.commune,
        source: order.source,
        items: (payload.items ?? order.items ?? []).map((it) => ({
          sku: it.sku,
          quantity: it.quantity ?? it.qty ?? 1,
        })),
      });
    }

    order.updatedAt = now;
    order.history = order.history ?? [];
    order.history.push({
      at: now,
      from: prevStatus,
      to: order.status,
      by: 'Mock Operator',
      role: 'CS_AGENT',
      reason: `Return action: ${action}`,
    });

    return { order, newOrder };
  }

  throw notAvailableYet('Les actions retour');
};

module.exports = {
  getOrders,
  getOrderById,
  getStats,
  getAvailableCarriers,
  getQueue,
  getCarrierSuivi,
  getAnalytics,
  createOrder,
  handleReturnAction,
  confirmOrder,
  cancelOrder,
  assignCarrier,
};
