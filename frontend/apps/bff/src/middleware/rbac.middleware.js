const { AppError } = require('../errors/AppError');

/**
 * Factory that returns an Express middleware enforcing role-based access.
 *
 * Usage:
 *   router.get('/', requireRole('CS_AGENT', 'SUPER_ADMIN'), handler)
 *   router.post('/', requireRole('PRODUCT_MANAGER', 'SUPER_ADMIN'), handler)
 */
const requireRole = (...allowedRoles) => {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('UNAUTHORIZED', 'Utilisateur non authentifié.', 401));
    }

    const userRoles = req.user.roles ?? [req.user.role];
    if (!allowedRoles.some((r) => userRoles.includes(r))) {
      return next(
        new AppError(
          'FORBIDDEN',
          `Accès refusé. Rôles autorisés : ${allowedRoles.join(', ')}.`,
          403,
        ),
      );
    }

    next();
  };
};

module.exports = { requireRole };