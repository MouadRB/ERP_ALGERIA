const env = require('../config/env');
const { notAvailableYet } = require('../lib/engineClient');
const parametresMock = require('../mocks/parametres.mock');

// No engine serves settings yet; in real mode this answers 501 instead of calling a
// URL that does not exist.
const getSettings = async () => {
  if (env.useMock) return parametresMock;
  throw notAvailableYet('Paramètres');
};

module.exports = { getSettings };
