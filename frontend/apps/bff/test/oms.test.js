const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startRealModeBff } = require('./helpers');
const { transformOrder } = require('../src/transformers/order.transformer');

const ORDER_ID = '0b5c1f8e-4d2a-4c7e-9a51-3f6d2e8b7a10';

/** A realistic engine-a OrderResponse. */
const engineOrder = (overrides = {}) => ({
  orderId: ORDER_ID,
  channelCode: 'WEB',
  externalOrderRef: 'WEB-1042',
  customerId: 'cust-7',
  status: 'RESERVED',
  paymentMethod: 'COD',
  currency: 'DZD',
  subtotalHt: 10000.0,
  taxTotal: 1900.0,
  shippingFee: 400.0,
  grandTotalTtc: 12300.0,
  shippingAddress: {
    recipientName: 'Amine B.', phone: '0555123456', wilayaCode: '16',
    commune: 'Bab Ezzouar', line1: 'Cité 5 Juillet', line2: 'Bt 12',
  },
  lines: [
    { skuCode: 'SKU-1', variantId: 'v-1', productNameFr: 'Robe', productNameAr: 'فستان',
      unitPriceHt: 5000, unitPriceTtc: 5950, quantity: 2 },
    { skuCode: 'SKU-2', unitPriceHt: 1000, unitPriceTtc: 1090, quantity: 1 },
    { skuCode: 'SKU-3', unitPriceHt: 500, unitPriceTtc: 500, quantity: 1 },
  ],
  statusHistory: [{ fromStatus: null, toStatus: 'RECEIVED', actorUserId: 'operator-3', at: '2026-12-10T09:00:00' }],
  placedAt: '2026-12-10T09:00:00',
  updatedAt: '2026-12-10T09:05:00',
  deliveredAt: null,
  ...overrides,
});

test('transformer maps engine orders to the web app shape', () => {
  const o = transformOrder(engineOrder());
  assert.equal(o.id, ORDER_ID);
  assert.equal(o.reference, 'WEB-1042');
  assert.equal(o.status, 'AwaitingValidation');
  assert.equal(o.engineStatus, 'RESERVED');
  assert.equal(o.customerPhone, '0555123456');
  assert.equal(o.wilayaCode, '16');
  assert.equal(o.address, 'Cité 5 Juillet, Bt 12, Bab Ezzouar');
  assert.equal(o.totalTTC, 12300);
  assert.equal(o.codAmount, 12300);
  assert.deepEqual(o.items.map((i) => i.tvaRate), ['standard', 'reduced', 'exempt']);
  assert.equal(o.createdBy, 'operator-3');
  assert.equal(o.riskLevel, null); // not invented
  assert.equal(transformOrder(engineOrder({ paymentMethod: 'PREPAID' })).codAmount, 0);
});

describe('OMS in real mode against engine-a', () => {
  let ctx;
  let respond = () => ({ json: { success: true, data: [] } });

  before(async () => {
    ctx = await startRealModeBff((call) => respond(call));
  });
  after(() => ctx.close());

  const call = async (path, { method = 'GET', body, roles } = {}) => {
    const res = await fetch(ctx.url + path, {
      method,
      headers: { Authorization: `Bearer ${await ctx.token(roles)}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, json: await res.json() };
  };

  test('confirmation queue asks the engine for RESERVED orders and maps them', async () => {
    ctx.engineCalls.length = 0;
    respond = () => ({ json: { success: true, data: [engineOrder()], pagination: { totalElements: 37 } } });
    const { status, json } = await call('/bff/oms?status=AwaitingValidation&pageSize=50');
    assert.equal(status, 200);
    assert.equal(ctx.engineCalls[0].url, '/oms/v1/orders?page=0&size=50&status=RESERVED');
    assert.equal(json.data[0].status, 'AwaitingValidation');
    assert.deepEqual(json.meta, { total: 37, page: 1, pageSize: 50 });
  });

  test('a UI status covering several engine statuses sends all of them', async () => {
    ctx.engineCalls.length = 0;
    await call('/bff/oms?status=AwaitingPickup&page=2&pageSize=10');
    assert.equal(ctx.engineCalls[0].url, '/oms/v1/orders?page=1&size=10&status=PACKED&status=SHIPMENT_REQUESTED');
  });

  test('a UI status the engine has no equivalent for returns an empty list without calling it', async () => {
    ctx.engineCalls.length = 0;
    const { status, json } = await call('/bff/oms?status=LostInTransit');
    assert.equal(status, 200);
    assert.deepEqual(json.data, []);
    assert.equal(ctx.engineCalls.length, 0);
  });

  test('filters the engine cannot apply are refused, not silently ignored', async () => {
    ctx.engineCalls.length = 0;
    const { status, json } = await call('/bff/oms?wilaya=16');
    assert.equal(status, 501);
    assert.match(json.error.message, /wilaya/);
    assert.equal(ctx.engineCalls.length, 0);
  });

  test('order detail: non-UUID ids are 404 without an engine call; engine 404 stays 404', async () => {
    ctx.engineCalls.length = 0;
    assert.equal((await call('/bff/oms/ord-2025-00001')).status, 404);
    assert.equal(ctx.engineCalls.length, 0);
    respond = () => ({ status: 404, json: { success: false, message: 'Commande introuvable' } });
    assert.equal((await call(`/bff/oms/${ORDER_ID}`)).status, 404);
  });

  test('confirm posts to the engine and returns the mapped order', async () => {
    ctx.engineCalls.length = 0;
    respond = () => ({ json: { success: true, data: engineOrder({ status: 'CONFIRMED' }) } });
    const { status, json } = await call(`/bff/oms/${ORDER_ID}/confirm`, { method: 'PATCH', roles: ['CS_AGENT'] });
    assert.equal(status, 200);
    assert.deepEqual([ctx.engineCalls[0].method, ctx.engineCalls[0].url], ['POST', `/oms/v1/orders/${ORDER_ID}/confirm`]);
    assert.equal(json.data.status, 'Confirmed');
  });

  test('engine business refusals keep their status and message', async () => {
    respond = () => ({ status: 409, json: { success: false, message: 'Transition interdite depuis CONFIRMED' } });
    const { status, json } = await call(`/bff/oms/${ORDER_ID}/confirm`, { method: 'PATCH' });
    assert.equal(status, 409);
    assert.equal(json.error.message, 'Transition interdite depuis CONFIRMED');
  });

  test('cancel sends the operator reason to the engine', async () => {
    ctx.engineCalls.length = 0;
    respond = () => ({ json: { success: true, data: engineOrder({ status: 'CANCELLED' }) } });
    const { status, json } = await call(`/bff/oms/${ORDER_ID}/cancel`, {
      method: 'PATCH', body: { reason: 'Client injoignable' },
    });
    assert.equal(status, 200);
    assert.equal(ctx.engineCalls[0].method, 'POST');
    assert.equal(
      ctx.engineCalls[0].url,
      `/oms/v1/orders/${ORDER_ID}/cancel?reasonCode=OMS_ORDER_CANCELLED_BY_USER&reasonMessage=Client+injoignable`,
    );
    assert.equal(json.data.status, 'Cancelled');
  });

  test('engine crashes become 502, not a fake success', async () => {
    respond = () => ({ status: 500, json: { success: false, message: 'NPE at line 42' } });
    const { status, json } = await call(`/bff/oms/${ORDER_ID}`);
    assert.equal(status, 502);
    assert.doesNotMatch(json.error.message, /NPE/); // internals are not leaked
  });

  test('stats come from engine-a counts, mapped onto UI states', async () => {
    ctx.engineCalls.length = 0;
    respond = () => ({
      json: {
        success: true,
        data: {
          countsByStatus: {
            RECEIVED: 1, RESERVED: 4, CONFIRMED: 2, PACKED: 1, HANDED_TO_CARRIER: 2, IN_TRANSIT: 1,
            DELIVERED: 3, COMPLETED: 1, DELIVERY_FAILED: 1, RETURNED: 1, CANCELLED: 3, REJECTED: 0,
          },
          deliveredCodTotalTtc: 36900.5,
          inDeliveryByCarrier: { YALIDINE: 2, '': 1 },
          autoCancelled: 2,
          expiringSoon: 1,
        },
      },
    });
    const { status, json } = await call('/bff/oms/stats', { roles: ['ANALYST'] });
    assert.equal(status, 200);
    assert.equal(ctx.engineCalls[0].url, '/oms/v1/orders/stats');
    const s = json.data;
    assert.equal(s.confirmer, 4); // RESERVED
    assert.equal(s.confirmes, 3); // CONFIRMED + PACKED
    assert.equal(s.enLivraison, 3);
    assert.equal(s.livres, 4); // DELIVERED + COMPLETED
    assert.equal(s.echecs, 2);
    assert.equal(s.annules, 3);
    assert.equal(s.annulesAuto, 2);
    assert.equal(s.annulesManuel, 1);
    assert.equal(s.caLivres, 36900.5);
    assert.deepEqual(s.carriersEnLivraison, { Yalidine: 2, Maystro: 0, autres: 1 });
    assert.equal(s.expirentBientot, 1);
    assert.equal(s.funnel.recues, 20);
    assert.equal(s.tauxLivraison, 4 / 6);
  });

  test('returns list: open returns from engine-a, with order and shipment details', async () => {
    ctx.engineCalls.length = 0;
    const OTHER_ORDER = '9d1e2f3a-4b5c-4d6e-8f70-819203a4b5c6';
    const ret = (id, orderId, status, reasonCode, lines, reasonMessage = null) => ({
      returnId: id, orderId, status, reasonCode, reasonMessage, carrierCode: null,
      createdAt: '2026-12-10T10:00:00', lines,
    });
    respond = ({ url }) => {
      if (url.startsWith('/oms/v1/returns?')) {
        return { json: { success: true, pagination: { totalElements: 3 }, data: [
          ret('r1', ORDER_ID, 'IN_INSPECTION', 'WRONG_SIZE', [{ skuCode: 'SKU-1', quantity: 1 }, { skuCode: 'SKU-2', quantity: 2 }]),
          ret('r2', ORDER_ID, 'REQUESTED', 'CHANGED_MIND', [{ skuCode: 'SKU-2', quantity: 1 }], 'Le client a changé d’avis'),
          ret('r3', OTHER_ORDER, 'PICKUP_ARRANGED', 'DAMAGED', [{ skuCode: 'X', quantity: 1 }]),
        ] } };
      }
      if (url === `/oms/v1/orders/${ORDER_ID}`) return { json: { success: true, data: engineOrder() } };
      if (url === `/oms/v1/shipments/by-order/${ORDER_ID}`) {
        return { json: { success: true, data: { carrierCode: 'YALIDINE', trackingNumber: 'YAL-778' } } };
      }
      return { status: 404, json: { success: false, message: 'introuvable' } }; // other order: nothing
    };

    const { status, json } = await call('/bff/oms/retours', { roles: ['ANALYST'] });
    assert.equal(status, 200);
    const returnsCall = ctx.engineCalls.find((c) => c.url.startsWith('/oms/v1/returns'));
    assert.equal(returnsCall.url, '/oms/v1/returns?page=0&size=100&status=REQUESTED&status=PICKUP_ARRANGED&status=IN_INSPECTION');
    // one order + one shipment lookup per distinct order, not per return
    assert.equal(ctx.engineCalls.filter((c) => c.url === `/oms/v1/orders/${ORDER_ID}`).length, 1);

    const d = json.data;
    assert.equal(d.totalRetours, 3);
    assert.equal(d.litigesDisponibles, false);
    const [r1, r2, r3] = d.retours;
    assert.deepEqual(
      [r1.orderRef, r1.customerPhone, r1.produit, r1.produitQty, r1.carrier, r1.trackingNumber],
      ['#WEB-1042', '0555123456', 'Robe (+1)', 3, 'Yalidine', 'YAL-778'],
    );
    assert.deepEqual([r1.raisonCategory, r1.raisonRetour, r1.etatReceptionKey], ['mauvaise_taille', 'Mauvaise taille', 'quarantaine']);
    assert.deepEqual([r2.raisonCategory, r2.raisonRetour, r2.etatReception], [null, 'Le client a changé d’avis', 'Retour demandé']);
    // missing order/shipment: still listed, with placeholders
    assert.deepEqual([r3.orderRef, r3.customerPhone, r3.trackingNumber, r3.raisonCategory], ['#9D1E2F3A', '—', '—', 'endommage']);

    const { transformReturn } = require('../src/transformers/return.transformer');
    const pickedUp = transformReturn(
      { returnId: 'r', orderId: ORDER_ID, status: 'IN_INSPECTION', reasonCode: 'DAMAGED', carrierCode: 'MANUAL', lines: [] },
      null,
      { carrierCode: 'YALIDINE', trackingNumber: 'YAL-778' },
    );
    assert.deepEqual([pickedUp.carrier, pickedUp.trackingNumber, pickedUp.etatReceptionKey], ['Manuel', '—', 'quarantaine']);
  });

  test('returns list: an engine failure is an error, never mock returns', async () => {
    respond = () => ({ status: 500, json: { success: false } });
    assert.equal((await call('/bff/oms/retours')).status, 502);
  });

  test('assign carrier: UI name sent as engine code, order comes back with its carrier', async () => {
    ctx.engineCalls.length = 0;
    respond = () => ({ json: { success: true, data: engineOrder({ status: 'CONFIRMED', carrierCode: 'ZREXPRESS' }) } });
    const { status, json } = await call(`/bff/oms/${ORDER_ID}/assign-carrier`, {
      method: 'PATCH', body: { carrier: 'Procolis' }, roles: ['SALES_MANAGER'],
    });
    assert.equal(status, 200);
    assert.deepEqual(
      [ctx.engineCalls[0].method, ctx.engineCalls[0].url],
      ['POST', `/oms/v1/orders/${ORDER_ID}/carrier?carrierCode=ZREXPRESS`],
    );
    assert.equal(json.data.carrier, 'Procolis');
    assert.equal(json.data.status, 'Confirmed'); // engine truth: not shipped until packed
  });

  test('assign carrier: a carrier the engine has not enabled is refused with its message', async () => {
    respond = () => ({ status: 422, json: { success: false, message: 'Transporteur non configuré : YALIDINE' } });
    const { status, json } = await call(`/bff/oms/${ORDER_ID}/assign-carrier`, {
      method: 'PATCH', body: { carrier: 'Yalidine' },
    });
    assert.equal(status, 422);
    assert.match(json.error.message, /non configuré/);
  });

  test('available carriers: engine codes become UI names; MANUAL is not offered', async () => {
    respond = () => ({ json: { success: true, data: ['ECOTRACK', 'MANUAL', 'YALIDINE'] } });
    const { status, json } = await call('/bff/oms/carriers', { roles: ['CS_AGENT'] });
    assert.equal(status, 200);
    assert.deepEqual(json.data, ['Ecotrack', 'Yalidine']);
    assert.equal((await call('/bff/oms/carriers', { roles: ['ANALYST'] })).status, 403);
  });

  test('order list shows the carrier engine-a recorded', () => {
    assert.equal(transformOrder(engineOrder({ carrierCode: 'YALIDINE' })).carrier, 'Yalidine');
    assert.equal(transformOrder(engineOrder({ carrierCode: 'MANUAL' })).carrier, 'Manuel');
    assert.equal(transformOrder(engineOrder()).carrier, null);
  });

  test('carrier tracking: engine summaries become the four carrier cards', async () => {
    ctx.engineCalls.length = 0;
    respond = () => ({ json: { success: true, data: [
      { carrierCode: 'MANUAL', enabled: true, countsByOrderStatus: { SHIPMENT_REQUESTED: 2 }, avgDeliveryHours: null,
        wilayaCount: 1, recentShipments: [] },
      { carrierCode: 'MAYSTRO', enabled: false, countsByOrderStatus: { DELIVERED: 1 }, avgDeliveryHours: 72,
        wilayaCount: 1, recentShipments: [] },
      { carrierCode: 'YALIDINE', enabled: true,
        countsByOrderStatus: { SHIPMENT_REQUESTED: 1, HANDED_TO_CARRIER: 1, IN_TRANSIT: 2, DELIVERED: 3, COMPLETED: 1, DELIVERY_FAILED: 1, RETURNED: 1 },
        avgDeliveryHours: 40, wilayaCount: 5,
        recentShipments: [{ trackingNumber: 'YAL-9', orderId: ORDER_ID, orderRef: 'WEB-9', wilayaCode: '16', orderStatus: 'IN_TRANSIT' }] },
    ] } });
    const { status, json } = await call('/bff/oms/suivi', { roles: ['ANALYST'] });
    assert.equal(status, 200);
    assert.equal(ctx.engineCalls[0].url, '/oms/v1/shipments/summary');
    const { carriers, totalActiveCarriers, totalShipments } = json.data;
    assert.deepEqual(Object.keys(carriers), ['Yalidine', 'Maystro', 'Ecotrack', 'Procolis']);
    const y = carriers.Yalidine;
    assert.deepEqual(
      [y.connected, y.enTransit, y.livres, y.echecs, y.tauxLivraison, y.delaiMoyen, y.wilayas],
      [true, 4, 4, 2, 4 / 6, 2, 5],
    );
    assert.deepEqual(y.recentShipments, [{ trk: 'YAL-9', orderRef: '#WEB-9', wilaya: '16', status: 'OutForDelivery' }]);
    assert.equal(carriers.Maystro.connected, false); // disabled, but its past shipment still counts
    assert.equal(carriers.Maystro.livres, 1);
    assert.match(carriers.Maystro.note, /non activée/);
    assert.deepEqual([carriers.Ecotrack.connected, carriers.Ecotrack.livres], [false, 0]);
    assert.equal(totalActiveCarriers, 1); // MANUAL has no card
    assert.equal(totalShipments, 13); // includes the 2 manual shipments
  });

  test('analytics: engine groups feed the same charts as mock mode', async () => {
    ctx.engineCalls.length = 0;
    const day = (back) => new Date(Date.now() - back * 864e5).toISOString().slice(0, 10);
    const g = (back, status, extra = {}) => ({
      day: day(back), status, wilayaCode: '16', carrierCode: null, confirmedBy: null,
      cancelledBy: null, cancelReason: null, count: 1, ...extra,
    });
    respond = () => ({ json: { success: true, data: [
      g(0, 'RESERVED', { count: 3 }),
      g(0, 'DELIVERED', { count: 2, carrierCode: 'YALIDINE', confirmedBy: 'aaaaaaaa-1111', wilayaCode: '31' }),
      g(6, 'IN_TRANSIT', { carrierCode: 'YALIDINE', confirmedBy: 'aaaaaaaa-1111' }),       // first day of 7d
      g(1, 'CANCELLED', { count: 2, cancelledBy: 'system-oms', cancelReason: 'SOFT reservation expired for SKU X' }),
      g(1, 'CANCELLED', { cancelledBy: 'bbbbbbbb-2222', cancelReason: 'Client injoignable' }),
    ] } });

    const { status, json } = await call('/bff/oms/analytics?period=7d', { roles: ['ANALYST'] });
    assert.equal(status, 200);
    assert.equal(ctx.engineCalls[0].url, `/oms/v1/orders/analytics?from=${day(6)}`);
    const a = json.data;
    assert.equal(a.volume.data.length, 7);
    assert.equal(a.volume.data.reduce((n, d) => n + d.total, 0), 9); // first-day group not lost
    assert.equal(a.volume.data[6].total, 5);
    assert.equal(a.volume.data[6].livrees, 2);
    assert.deepEqual(a.carrierRepartition.donut.map((d) => [d.name, d.value]), [['Yalidine', 3]]);
    assert.equal(a.carrierRepartition.tauxLivraison.find((t) => t.name === 'Yalidine').taux, 100);
    assert.deepEqual(a.wilayas.data.map((w) => [w.code, w.count]), [['16', 7], ['31', 2]]);
    assert.equal(a.annulations.totalAnnulations, 3);
    assert.equal(a.annulations.autoExpire, 2);
    const ops = Object.fromEntries(a.operateurs.data.map((o) => [o.name, [o.appelees, o.confirmees]]));
    assert.deepEqual(ops, { 'Opérateur aaaaaaaa': [3, 3], 'Opérateur bbbbbbbb': [1, 0] });
  });
});
