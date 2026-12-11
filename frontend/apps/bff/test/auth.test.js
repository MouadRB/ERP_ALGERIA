const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { ENTRY, startBff } = require('./helpers');

const login = (url, body) =>
  fetch(`${url}/bff/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

test('refuses to start with USE_MOCK=true in production', async () => {
  const child = spawn(process.execPath, [ENTRY], {
    env: { PATH: process.env.PATH, NODE_ENV: 'production', USE_MOCK: 'true', PORT: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', (d) => { stderr += d; });
  const code = await new Promise((resolve) => {
    const timer = setTimeout(() => { child.kill(); resolve('still running'); }, 5000);
    child.on('exit', (c) => { clearTimeout(timer); resolve(c); });
  });
  assert.notEqual(code, 'still running', 'BFF started in production with mock auth');
  assert.notEqual(code, 0);
  assert.match(stderr, /USE_MOCK=true is not allowed/);
});

describe('real mode (USE_MOCK=false)', () => {
  let bff;
  before(async () => { bff = await startBff({ NODE_ENV: 'production', USE_MOCK: 'false' }); });
  after(() => bff.child.kill());

  for (const route of ['/bff/auth/debug', '/bff/auth/roles']) {
    test(`does not expose ${route}`, async () => {
      const res = await fetch(bff.url + route);
      assert.notEqual(res.status, 200);
    });
  }

  test('does not expose the demo login', async () => {
    const res = await login(bff.url, { role: 'PRODUCT_MANAGER', phone: '0555222333', password: 'ferza123' });
    assert.notEqual(res.status, 200);
  });
});

describe('mock mode (USE_MOCK=true, development)', () => {
  let bff;
  before(async () => { bff = await startBff({ NODE_ENV: 'development', USE_MOCK: 'true' }); });
  after(() => bff.child.kill());

  test('debug endpoint is gone', async () => {
    assert.equal((await fetch(`${bff.url}/bff/auth/debug`)).status, 404);
  });

  test('logs in with matching role, phone and password', async () => {
    const res = await login(bff.url, { role: 'PRODUCT_MANAGER', phone: '0555 222 333', password: 'ferza123' });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).data.user.role, 'PRODUCT_MANAGER');
  });

  test('cannot claim a different role than the account has', async () => {
    const res = await login(bff.url, { role: 'INVENTORY_MANAGER', phone: '0555222333', password: 'ferza123' });
    assert.equal(res.status, 401);
  });

  for (const phone of ['3', '333', '22333', '']) {
    test(`rejects partial phone number "${phone}"`, async () => {
      const res = await login(bff.url, { phone, password: 'ferza123' });
      assert.equal(res.status, 401);
    });
  }

  test('still requires MFA for roles that need it', async () => {
    const res = await login(bff.url, { role: 'SUPER_ADMIN', phone: '0555111222', password: 'ferza123' });
    assert.equal(res.status, 401);
  });
});
