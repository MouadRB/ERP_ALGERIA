const { createRemoteJWKSet, jwtVerify } = require('jose');
const env = require('../config/env');
const { ROLES } = require('../config/roles');
const { AppError } = require('../errors/AppError');
const { runWithAccessToken } = require('../lib/engineClient');

const MOCK_USER = {
  id: env.mock.userId,
  role: env.mock.role,
  roles: [env.mock.role],
  tenantId: 'default',
  nameFr: env.mock.nameFr,
  nameAr: env.mock.nameAr,
};

let jwks = null;

const getJWKS = () => {
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(env.keycloak.jwksUri));
  }
  return jwks;
};

/**
 * Verifies a Keycloak access token and returns the user it describes.
 * Throws AppError 401 for a bad token, 403 when the user has no Ferza role.
 */
const verifyAccessToken = async (token) => {
  let payload;
  try {
    ({ payload } = await jwtVerify(token, getJWKS(), {
      issuer: env.keycloak.issuer,
      audience: env.keycloak.audience,
    }));
  } catch {
    throw new AppError('UNAUTHORIZED', 'Token invalide.', 401);
  }

  // Keycloak puts realm roles under realm_access.roles
  const realmRoles = payload.realm_access?.roles ?? [];
  const roles = ROLES.filter((r) => realmRoles.includes(r));
  if (roles.length === 0) {
    throw new AppError('FORBIDDEN', 'Rôle FERZA non attribué.', 403);
  }

  return {
    id: payload.sub,
    role: roles[0], // primary role, for display
    roles,
    tenantId: payload.tenant_id ?? 'default',
    nameFr: payload.name ?? payload.preferred_username ?? '',
    nameAr: payload.name_ar ?? '',
  };
};

/**
 * Validates the Bearer JWT from Keycloak and attaches req.user.
 * The token is kept in the request context so engineFetch() can forward it.
 * In mock mode (USE_MOCK=true), injects the MOCK_USER from env instead.
 *
 * req.user shape:
 *   { id, role, roles, tenantId, nameFr, nameAr }
 */
const auth = async (req, _res, next) => {
  if (env.useMock) {
    req.user = MOCK_USER;
    return next();
  }

  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return next(new AppError('UNAUTHORIZED', 'Token manquant.', 401));
  }
  const token = authHeader.slice(7);

  try {
    req.user = await verifyAccessToken(token);
  } catch (err) {
    return next(err);
  }
  // Outside the try: errors from later handlers must not be reported as auth failures.
  return runWithAccessToken(token, () => next());
};

module.exports = auth;
