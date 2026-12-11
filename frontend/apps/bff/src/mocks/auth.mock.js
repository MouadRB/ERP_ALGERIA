const roles = [
  { id: "SUPER_ADMIN", label: "Super Admin", mfaRequired: true },
  { id: "PRODUCT_MANAGER", label: "Product Manager", mfaRequired: false },
  { id: "INVENTORY_MANAGER", label: "Inventory Manager", mfaRequired: false },
  { id: "PROCUREMENT_MANAGER", label: "Procurement Manager", mfaRequired: true },
  { id: "CRM_AGENT", label: "CRM Agent", mfaRequired: false },
  { id: "WAREHOUSE_OPERATOR", label: "Warehouse Operator", mfaRequired: false }
];

const accounts = [
  {
    id: "usr_super_admin",
    name: "Super Admin",
    roleId: "SUPER_ADMIN",
    phone: "+213 0555 111 222",
    password: "ferza123",
    mfaCode: "000000"
  },
  {
    id: "usr_product_manager",
    name: "Product Manager",
    roleId: "PRODUCT_MANAGER",
    phone: "+213 0555 222 333",
    password: "ferza123"
  },
  {
    id: "usr_inventory_manager",
    name: "Inventory Manager",
    roleId: "INVENTORY_MANAGER",
    phone: "+213 0555 333 444",
    password: "ferza123"
  },
  {
    id: "usr_procurement_manager",
    name: "Procurement Manager",
    roleId: "PROCUREMENT_MANAGER",
    phone: "+213 0555 444 555",
    password: "ferza123",
    mfaCode: "000000"
  },
  {
    id: "usr_crm_manager",
    name: "CRM Agent",
    roleId: "CRM_AGENT",
    phone: "+213 0555 555 666",
    password: "ferza123"
  },
  {
    id: "usr_warehouse_operator",
    name: "Warehouse Operator",
    roleId: "WAREHOUSE_OPERATOR",
    phone: "+213 0555 666 777",
    password: "ferza123"
  }
];

module.exports = { roles, accounts };
