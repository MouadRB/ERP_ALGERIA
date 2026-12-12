'use strict';
// Behind a reverse proxy every request comes from the proxy's address; the limits must
// still count per client (X-Forwarded-For), or a few busy users lock everyone out.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startBff } = require('./helpers');

let bff;
before(async () => { bff = await startBff({ NODE_ENV: 'development', USE_MOCK: 'true' }); });
after(() => bff.child.kill());

const hit = (ip, extra = {}) =>
  fetch(`${bff.url}/bff/auth/roles`, { headers: { 'X-Forwarded-For': ip, ...extra } }).then((r) => r.status);

test('each client behind a local proxy has its own login budget', async () => {
  for (let i = 0; i < 10; i += 1) assert.equal(await hit('203.0.113.1'), 200);
  assert.equal(await hit('203.0.113.1'), 429);
  // Another client through the same proxy is not affected.
  assert.equal(await hit('203.0.113.2'), 200);
});
