/**
 * Official role list: the same names as the Keycloak realm roles and the engines'
 * @PreAuthorize checks. Keep apps/bff/src/config/roles.js in sync (a BFF test checks it).
 * OMS_SERVICE is left out on purpose: it is a service-account role, not a person.
 */
export const ROLES = [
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
] as const;

export type Role = (typeof ROLES)[number];
