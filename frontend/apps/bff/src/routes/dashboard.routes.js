const express = require('express');
const { requireRole } = require('../middleware/rbac.middleware');
const dashboardService = require('../services/dashboard.service');

const router = express.Router();

// Same roles as the web app's dashboard (apps/web/lib/permissions.ts): every business
// role except warehouse staff and service accounts. It shows sales and finance figures.
const DASHBOARD_ROLES = [
  'SUPER_ADMIN', 'FINANCE_MANAGER', 'PRODUCT_MANAGER', 'INVENTORY_MANAGER', 'CS_AGENT',
  'CRM_AGENT', 'PROCUREMENT_MANAGER', 'CATALOGUE_MANAGER', 'ANALYST',
];

router.get('/', requireRole(...DASHBOARD_ROLES), async (req, res, next) => {
  try {
    const data = await dashboardService.getDashboard();
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

module.exports = router;