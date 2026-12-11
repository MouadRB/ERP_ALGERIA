/**
 * Official role list (Keycloak realm roles = engine @PreAuthorize names).
 * Mirror of packages/shared/src/constants/roles.ts; test/roles.test.js fails if they drift.
 * Order matters: the first role a user has is used as their primary role.
 */
const ROLES = Object.freeze([
  'SUPER_ADMIN',
  'PRODUCT_MANAGER',
  'CATALOGUE_MANAGER',
  'INVENTORY_MANAGER',
  'WAREHOUSE_MANAGER',
  'WAREHOUSE_OPERATOR',
  'WAREHOUSE_STAFF',
  'LOGISTICS_MANAGER',
  'SALES_MANAGER',
  'CS_AGENT',
  'CRM_AGENT',
  'PROCUREMENT_MANAGER',
  'FINANCE_MANAGER',
  'ANALYST',
]);

module.exports = { ROLES };
