/**
 * Which proxies may set X-Forwarded-For (Express "trust proxy"). The rate limits key on
 * the client IP; without this, everyone behind a reverse proxy shares one budget.
 * Default: proxies on loopback and private networks (Docker, a local reverse proxy).
 * TRUST_PROXY=false turns it off; a number means that many proxy hops; anything else is
 * passed to Express as-is (e.g. "10.0.0.5" or "loopback").
 */
const parseTrustProxy = (raw) => {
  if (raw == null || raw === '') return 'loopback, linklocal, uniquelocal';
  if (raw === 'false') return false;
  if (/^\d+$/.test(raw)) return parseInt(raw, 10);
  return raw;
};

const env = {
  port: parseInt(process.env.PORT ?? '4000', 10),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  useMock: process.env.USE_MOCK === 'true',

  engineAUrl: process.env.ENGINE_A_URL ?? 'http://localhost:8082',
  engineBUrl: process.env.ENGINE_B_URL ?? 'http://localhost:8083',

  keycloak: {
    realm: process.env.KEYCLOAK_REALM ?? 'ferza',
    // Required "aud" value; the realm's audience mapper adds it to ferza-web tokens.
    audience: process.env.KEYCLOAK_AUDIENCE ?? 'ferza-api',
    issuer: process.env.KEYCLOAK_ISSUER ?? 'http://localhost:8180/realms/ferza',
    jwksUri: process.env.KEYCLOAK_JWKS_URI ?? 'http://localhost:8180/realms/ferza/protocol/openid-connect/certs',
  },

  mock: {
    userId: process.env.MOCK_USER_ID ?? 'usr-dev-001',
    role: process.env.MOCK_USER_ROLE ?? 'SUPER_ADMIN',
    nameFr: process.env.MOCK_USER_NAME_FR ?? 'Haroun Développeur',
    nameAr: process.env.MOCK_USER_NAME_AR ?? 'هارون مطور',
  },

  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  corsOrigin: (process.env.CORS_ORIGIN ?? 'http://localhost:3000,http://localhost:3000').split(','),
};

module.exports = env;
