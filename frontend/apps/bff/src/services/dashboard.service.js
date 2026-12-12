const env = require('../config/env');
const { notAvailableYet } = require('../lib/engineClient');
const dashboardMock = require('../mocks/dashboard.mock');

// No engine serves the combined dashboard yet: engine-a has only per-module figures
// (e.g. /inventory/v1/dashboard) and engine-b is empty. In real mode this answers 501
// instead of calling URLs that do not exist.
const getDashboard = async () => {
  if (env.useMock) return dashboardMock;
  throw notAvailableYet('Tableau de bord');
};

module.exports = { getDashboard };
