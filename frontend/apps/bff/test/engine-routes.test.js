'use strict';
// In real mode, the BFF must call engine-a routes that exist and turn engine-a's
// responses into the shapes the web app reads (the same shapes as the mocks).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startRealModeBff } = require('./helpers');

const STOCK = {
  stockRecordId: 'SR-1', skuCode: 'SKU-1', productId: 'P-1', variantId: null,
  totalQuantity: 40, softReserved: 3, hardReserved: 2, quarantine: 1, available: 34,
  reorderThreshold: 10, status: 'IN_STOCK', stockValue: 1200, updatedAt: '2026-01-01T00:00:00Z',
};
const PRODUCT = {
  productId: 'P-1', skuCode: 'SKU-1', nameFr: 'Produit', nameAr: 'منتج', categoryCode: 'CAT',
  brand: 'B', status: 'ACTIVE', variantCount: 1, totalStock: 40, createdAt: '2026-01-01T00:00:00Z',
};
const PRICE = { productId: 'P-1', priceTtc: 1190, priceHt: 1000, taxRuleCode: 'TVA_19' };
const PAGE = (data) => ({ success: true, data, pagination: { page: 0, size: 20, totalElements: data.length, totalPages: 1 } });

const engine = ({ url }) => {
  const path = url.split('?')[0];
  if (path === '/inventory/v1/stock-records') return { json: PAGE([STOCK]) };
  if (path === '/inventory/v1/stock-records/by-sku/SKU-1') return { json: { success: true, data: STOCK } };
  if (path === '/pim/v1/products') return { json: PAGE([PRODUCT]) };
  if (path === '/pim/v1/products/P-1/full') {
    return { json: { success: true, data: { product: PRODUCT, variants: [
      { variantId: 'V-1', skuCode: 'SKU-1-R', label: 'Rouge', priceOverride: 1300, stockQuantity: 5 },
    ] } } };
  }
  if (path === '/pim/v1/products/P-1/pricing') return { json: { success: true, data: PRICE } };
  if (path === '/v1/notifications') {
    return { json: PAGE([{ notificationId: 'N-1', module: 'OMS', eventType: 'ORDER_RISK', titleKey: 't.k',
      bodyKey: 'b.k', params: { id: 'O-1' }, referenceId: 'O-1', read: false, occurredAt: '2026-01-02T00:00:00Z' }]) };
  }
  return { status: 404, json: { success: false, message: 'not found' } };
};

let ctx;
let auth;
before(async () => {
  ctx = await startRealModeBff(engine);
  auth = { Authorization: `Bearer ${await ctx.token(['SUPER_ADMIN', 'CS_AGENT'])}` };
});
after(() => ctx.close());

const get = async (path) => {
  ctx.engineCalls.length = 0;
  const res = await fetch(`${ctx.url}${path}`, { headers: auth });
  return { status: res.status, body: await res.json(), calls: ctx.engineCalls.map((c) => c.url) };
};

test('inventory list: 1-based page becomes 0-based, stock record mapped', async () => {
  const { status, body, calls } = await get('/bff/inventory?page=2&pageSize=20');
  assert.equal(status, 200);
  assert.deepEqual(calls, ['/inventory/v1/stock-records?page=1&size=20']);
  assert.equal(body.meta.total, 1);
  assert.equal(body.data[0].sku, 'SKU-1');
  assert.equal(body.data[0].quantityOnHand, 40);
  assert.equal(body.data[0].quantityReserved, 5);
  assert.equal(body.data[0].quantityAvailable, 34);
  assert.equal(body.data[0].reorderPoint, 10);
});

test('inventory by SKU, and an unknown SKU is a 404', async () => {
  const ok = await get('/bff/inventory/SKU-1');
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.quantityQuarantined, 1);
  const missing = await get('/bff/inventory/NOPE');
  assert.equal(missing.status, 404);
  assert.deepEqual(missing.calls, ['/inventory/v1/stock-records/by-sku/NOPE']);
});

test('PIM list passes status in engine case', async () => {
  const { status, body, calls } = await get('/bff/pim?status=active');
  assert.equal(status, 200);
  assert.deepEqual(calls, ['/pim/v1/products?page=0&size=20&status=ACTIVE']);
  assert.equal(body.data[0].id, 'P-1');
  assert.equal(body.data[0].sku, 'SKU-1');
  assert.equal(body.data[0].status, 'active');
});

test('PIM product detail joins variants and price', async () => {
  const { status, body } = await get('/bff/pim/P-1');
  assert.equal(status, 200);
  assert.equal(body.data.priceTTC, 1190);
  assert.equal(body.data.priceHT, 1000);
  assert.equal(body.data.variants[0].sku, 'SKU-1-R');
  assert.equal((await get('/bff/pim/P-404')).status, 404);
});

test('OMS product search returns active products with prices', async () => {
  const { status, body, calls } = await get('/bff/pim/products?search=prod');
  assert.equal(status, 200);
  assert.deepEqual(calls, ['/pim/v1/products?status=ACTIVE&page=0&size=20&search=prod', '/pim/v1/products/P-1/pricing']);
  assert.deepEqual(body.data[0], {
    id: 'P-1', sku: 'SKU-1', nameFr: 'Produit', nameAr: 'منتج', priceHT: 1000, tvaRate: 'TVA_19', priceTTC: 1190,
  });
});

test('notifications come from /v1/notifications, mapped to the web shape', async () => {
  const { status, body, calls } = await get('/bff/notifications');
  assert.equal(status, 200);
  assert.deepEqual(calls, ['/v1/notifications?page=0&size=50']);
  assert.equal(body.data[0].id, 'N-1');
  assert.equal(body.data[0].type, 'ORDER_RISK');
  assert.equal(body.data[0].createdAt, '2026-01-02T00:00:00Z');
});

test('dashboard and settings answer 501 without calling a missing engine route', async () => {
  for (const path of ['/bff/dashboard', '/bff/parametres']) {
    const { status, body, calls } = await get(path);
    assert.equal(status, 501, path);
    assert.equal(body.error.code, 'NOT_AVAILABLE');
    assert.deepEqual(calls, []);
  }
});

test('warehouse staff cannot read the dashboard (same roles as the web app)', async () => {
  const res = await fetch(`${ctx.url}/bff/dashboard`, {
    headers: { Authorization: `Bearer ${await ctx.token(['WAREHOUSE_OPERATOR'])}` },
  });
  assert.equal(res.status, 403);
});
