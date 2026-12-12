const env = require('../config/env');
const { engineRequest } = require('../lib/engineClient');
const inventoryMock = require('../mocks/inventory.mock');
const { transformInventoryItem, transformInventoryList } = require('../transformers/inventory.transformer');

const STOCK_RECORDS = () => `${env.engineAUrl}/inventory/v1/stock-records`;

const getStock = async ({ page = 1, pageSize = 20 } = {}) => {
  if (env.useMock) {
    const total = inventoryMock.length;
    return { data: inventoryMock.slice((page - 1) * pageSize, page * pageSize), meta: { total, page, pageSize } };
  }
  // The engine pages from 0; the BFF and the web app page from 1.
  const params = new URLSearchParams({ page: String(page - 1), size: String(pageSize) });
  const body = await engineRequest(`${STOCK_RECORDS()}?${params}`);
  return {
    data: transformInventoryList(body?.data ?? []),
    meta: { total: body?.pagination?.totalElements ?? 0, page, pageSize },
  };
};

const getStockBySKU = async (sku) => {
  if (env.useMock) return inventoryMock.find((i) => i.sku === sku) ?? null;
  try {
    const body = await engineRequest(`${STOCK_RECORDS()}/by-sku/${encodeURIComponent(sku)}`);
    return body?.data ? transformInventoryItem(body.data) : null;
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
};

module.exports = { getStock, getStockBySKU };
