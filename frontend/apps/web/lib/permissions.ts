import type { Role } from '@ferza/shared';

type ModuleKey =
  | 'dashboard'
  | 'oms'
  | 'pim'
  | 'catalogue'
  | 'inventory'
  | 'crm'
  | 'procurement'
  | 'rapports'
  | 'parametres';

/**
 * Which roles can READ each module.
 * SUPER_ADMIN has access to everything.
 */
const MODULE_READ_ROLES: Record<ModuleKey, Role[]> = {
  dashboard: ['SUPER_ADMIN', 'FINANCE_MANAGER', 'PRODUCT_MANAGER', 'INVENTORY_MANAGER', 'CS_AGENT', 'CRM_AGENT', 'PROCUREMENT_MANAGER', 'CATALOGUE_MANAGER', 'ANALYST'],
  oms: ['SUPER_ADMIN', 'CS_AGENT', 'ANALYST'],
  pim: ['SUPER_ADMIN', 'PRODUCT_MANAGER', 'CATALOGUE_MANAGER', 'ANALYST'],
  catalogue: ['SUPER_ADMIN', 'CATALOGUE_MANAGER', 'PRODUCT_MANAGER', 'ANALYST'],
  inventory: ['SUPER_ADMIN', 'INVENTORY_MANAGER', 'ANALYST'],
  crm: ['SUPER_ADMIN', 'CRM_AGENT', 'ANALYST'],
  procurement: ['SUPER_ADMIN', 'PROCUREMENT_MANAGER', 'FINANCE_MANAGER', 'ANALYST'],
  rapports: ['SUPER_ADMIN', 'FINANCE_MANAGER', 'ANALYST'],
  parametres: ['SUPER_ADMIN'],
};

/**
 * Which roles can perform WRITE actions per module.
 */
const MODULE_WRITE_ROLES: Record<ModuleKey, Role[]> = {
  dashboard: [],
  oms: ['SUPER_ADMIN', 'CS_AGENT'],
  pim: ['SUPER_ADMIN', 'PRODUCT_MANAGER'],
  catalogue: ['SUPER_ADMIN', 'CATALOGUE_MANAGER'],
  inventory: ['SUPER_ADMIN', 'INVENTORY_MANAGER'],
  crm: ['SUPER_ADMIN', 'CRM_AGENT'],
  procurement: ['SUPER_ADMIN', 'PROCUREMENT_MANAGER'],
  rapports: [],
  parametres: ['SUPER_ADMIN'],
};

/**
 * Only SUPER_ADMIN and FINANCE_MANAGER can approve BCs.
 * Used to conditionally render the Approve button.
 */
export const BC_APPROBATION_ROLES: Role[] = ['SUPER_ADMIN', 'FINANCE_MANAGER'];

export const canRead = (role: Role, module: ModuleKey): boolean =>
  role === 'SUPER_ADMIN' || MODULE_READ_ROLES[module].includes(role);

export const canWrite = (role: Role, module: ModuleKey): boolean =>
  role === 'SUPER_ADMIN' || MODULE_WRITE_ROLES[module].includes(role);

export const canApproveBC = (role: Role): boolean =>
  BC_APPROBATION_ROLES.includes(role);

/**
 * SoD check: returns true if the current user is NOT the BC creator.
 * Used to conditionally enable the Approve button.
 */
export const passesSOD = (currentUserId: string, bcCreatedBy: string): boolean =>
  currentUserId !== bcCreatedBy;