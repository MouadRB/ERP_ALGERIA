const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');

const ENTRY = path.resolve(__dirname, '..', 'src', 'index.js');

const freePort = () =>
  new Promise((resolve) => {
    const srv = net.createServer().listen(0, () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });

/** Starts the BFF with only the given env (plus PATH) and resolves once it is listening. */
const startBff = async (env) => {
  const port = await freePort();
  const child = spawn(process.execPath, [ENTRY], {
    env: { PATH: process.env.PATH, PORT: String(port), ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    child.stdout.on('data', (d) => d.toString().includes('BFF listening') && resolve());
    child.on('exit', (code) => reject(new Error(`BFF exited with ${code}`)));
  });
  return { child, url: `http://localhost:${port}` };
};

module.exports = { ENTRY, freePort, startBff };

/**
 * Real-mode BFF wired to a fake Keycloak (JWKS only) and a fake engine-a.
 * `engineHandler(req, body)` returns { status?, json } for each engine call.
 * Returns { url, token(roles), engineCalls, close() }.
 */
const startRealModeBff = async (engineHandler) => {
  const http = require('node:http');
  const { generateKeyPair, exportJWK, SignJWT } = require('jose');
  const issuer = 'http://keycloak.test/realms/ferza';
  const key = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(key.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  const engineCalls = [];

  const serve = async (handler) => {
    const port = await freePort();
    const server = http.createServer(handler);
    await new Promise((r) => server.listen(port, r));
    return { server, url: `http://localhost:${port}` };
  };
  const jwks = await serve((_q, s) => s.end(JSON.stringify({ keys: [jwk] })));
  const engine = await serve((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const call = { method: req.method, url: req.url, authorization: req.headers.authorization, body: raw };
      engineCalls.push(call);
      const { status = 200, json } = engineHandler(call);
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(json));
    });
  });
  const bff = await startBff({
    NODE_ENV: 'production',
    USE_MOCK: 'false',
    KEYCLOAK_ISSUER: issuer,
    KEYCLOAK_JWKS_URI: jwks.url,
    KEYCLOAK_AUDIENCE: 'ferza-api',
    ENGINE_A_URL: engine.url,
  });

  const token = (roles = ['SUPER_ADMIN']) =>
    new SignJWT({ realm_access: { roles }, tenant_id: 'default' })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setSubject('user-1').setIssuer(issuer).setAudience('ferza-api')
      .setIssuedAt().setExpirationTime('5m')
      .sign(key.privateKey);

  return {
    url: bff.url,
    token,
    engineCalls,
    close: () => { bff.child.kill(); jwks.server.close(); engine.server.close(); },
  };
};

module.exports.startRealModeBff = startRealModeBff;
