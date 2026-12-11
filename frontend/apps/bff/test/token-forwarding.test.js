const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { generateKeyPair, exportJWK, SignJWT } = require('jose');
const { freePort, startBff } = require('./helpers');

const ISSUER = 'http://keycloak.test/realms/ferza';
const AUDIENCE = 'ferza-api';

/** Tiny HTTP server; returns its URL. */
const serve = async (handler) => {
  const port = await freePort();
  const server = http.createServer(handler);
  await new Promise((r) => server.listen(port, r));
  return { server, url: `http://localhost:${port}` };
};

describe('real mode: Keycloak token checks and forwarding to engines', () => {
  let keycloakKey;
  let attackerKey;
  let jwksServer;
  let engine;
  let bff;
  const engineCalls = [];

  const token = async ({ key = keycloakKey, roles = ['INVENTORY_MANAGER'], aud = AUDIENCE, iss = ISSUER } = {}) =>
    new SignJWT({ realm_access: { roles }, tenant_id: 'default', preferred_username: 'demo' })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setSubject('user-1')
      .setIssuer(iss)
      .setAudience(aud)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(key.privateKey);

  const getInventory = (bearer) =>
    fetch(`${bff.url}/bff/inventory`, bearer ? { headers: { Authorization: `Bearer ${bearer}` } } : {});

  before(async () => {
    keycloakKey = await generateKeyPair('RS256');
    attackerKey = await generateKeyPair('RS256');
    const jwk = { ...(await exportJWK(keycloakKey.publicKey)), kid: 'test-key', alg: 'RS256', use: 'sig' };

    jwksServer = await serve((_req, res) => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ keys: [jwk] }));
    });
    engine = await serve((req, res) => {
      engineCalls.push({ url: req.url, authorization: req.headers.authorization });
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ data: [], meta: { total: 0 } }));
    });
    bff = await startBff({
      NODE_ENV: 'production',
      USE_MOCK: 'false',
      KEYCLOAK_ISSUER: ISSUER,
      KEYCLOAK_JWKS_URI: jwksServer.url,
      KEYCLOAK_AUDIENCE: AUDIENCE,
      ENGINE_A_URL: engine.url,
    });
  });

  after(() => {
    bff?.child.kill();
    jwksServer?.server.close();
    engine?.server.close();
  });

  test('forwards the caller\'s token to the engine', async () => {
    const t = await token();
    engineCalls.length = 0;
    const res = await getInventory(t);
    assert.equal(res.status, 200);
    assert.equal(engineCalls.length, 1);
    assert.equal(engineCalls[0].authorization, `Bearer ${t}`);
  });

  test('each request forwards its own token (no leaking between users)', async () => {
    const [a, b] = await Promise.all([token(), token({ roles: ['SUPER_ADMIN'] })]);
    engineCalls.length = 0;
    await Promise.all([getInventory(a), getInventory(b), getInventory(a)]);
    assert.deepEqual(engineCalls.map((c) => c.authorization).sort(), [`Bearer ${a}`, `Bearer ${a}`, `Bearer ${b}`].sort());
  });

  const rejected = [
    ['no token', async () => null, 401],
    ['token signed by another key', async () => token({ key: attackerKey }), 401],
    ['wrong audience', async () => token({ aud: 'account' }), 401],
    ['wrong issuer', async () => token({ iss: 'http://evil.test/realms/ferza' }), 401],
    ['no Ferza role', async () => token({ roles: ['offline_access'] }), 403],
    ['role not allowed on this route', async () => token({ roles: ['CS_AGENT'] }), 403],
  ];
  for (const [name, make, status] of rejected) {
    test(`rejects ${name} with ${status} and never calls the engine`, async () => {
      engineCalls.length = 0;
      const res = await getInventory(await make());
      assert.equal(res.status, status);
      assert.equal(engineCalls.length, 0);
    });
  }

  test('accepts a user with several roles if any is allowed', async () => {
    const res = await getInventory(await token({ roles: ['CS_AGENT', 'ANALYST'] }));
    assert.equal(res.status, 200);
  });
});
