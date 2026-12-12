'use strict';
// Values from the request must never change which engine endpoint the BFF calls.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startRealModeBff } = require('./helpers');

let ctx;
before(async () => {
  ctx = await startRealModeBff(() => ({ status: 404, json: { success: false } }));
});
after(() => ctx.close());

test('a path value is encoded, so it cannot climb to another engine endpoint', async () => {
  ctx.engineCalls.length = 0;
  // Express decodes %2F, so the route sees the SKU "x/../../oms/v1/orders".
  const res = await fetch(`${ctx.url}/bff/inventory/x%2F..%2F..%2Foms%2Fv1%2Forders`, {
    headers: { Authorization: `Bearer ${await ctx.token(['INVENTORY_MANAGER'])}` },
  });
  assert.equal(res.status, 404);
  assert.equal(ctx.engineCalls.length, 1);
  assert.equal(ctx.engineCalls[0].url, '/inventory/v1/stock-records/by-sku/x%2F..%2F..%2Foms%2Fv1%2Forders');
});
