const env = require('../config/env');
const { engineRequest } = require('../lib/engineClient');
const pimMock = require('../mocks/pim.mock');
const {
  transformProduct,
  transformProductList,
  transformProductSearchItem,
} = require('../transformers/pim.transformer');

const PRODUCTS = () => `${env.engineAUrl}/pim/v1/products`;

/** A product's price, or null when none is set yet (the engine answers 404). */
const getPrice = async (productId) => {
  try {
    const body = await engineRequest(`${PRODUCTS()}/${encodeURIComponent(productId)}/pricing`);
    return body?.data ?? null;
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
};

const getProducts = async ({ page = 1, pageSize = 20, status, search } = {}) => {
  if (env.useMock) {
    let results = [...pimMock];
    if (status) results = results.filter((p) => p.status === status);
    if (search) {
      const q = search.toLowerCase();
      results = results.filter((p) => p.nameFr.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
    }
    const total = results.length;
    return { data: results.slice((page - 1) * pageSize, page * pageSize), meta: { total, page, pageSize } };
  }
  // The engine pages from 0 and spells statuses in upper case (ACTIVE, DRAFT…).
  const params = new URLSearchParams({ page: String(page - 1), size: String(pageSize) });
  if (status) params.set('status', status.toUpperCase());
  if (search) params.set('search', search);
  const body = await engineRequest(`${PRODUCTS()}?${params}`);
  return {
    data: transformProductList(body?.data ?? []),
    meta: { total: body?.pagination?.totalElements ?? 0, page, pageSize },
  };
};

const getProductById = async (id) => {
  if (env.useMock) return pimMock.find((p) => p.id === id) ?? null;
  let full;
  try {
    full = (await engineRequest(`${PRODUCTS()}/${encodeURIComponent(id)}/full`))?.data;
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
  if (!full?.product) return null;
  const price = await getPrice(id);
  return transformProduct(full.product, { price, variants: full.variants ?? [] });
};

/** Active products matching `search`, with prices, for the OMS order form. */
const searchForOrder = async (search, limit = 20) => {
  const params = new URLSearchParams({ status: 'ACTIVE', page: '0', size: String(limit) });
  if (search) params.set('search', search);
  const body = await engineRequest(`${PRODUCTS()}?${params}`);
  const products = body?.data ?? [];
  const prices = await Promise.all(products.map((p) => getPrice(p.productId)));
  return {
    data: products.map((p, i) => transformProductSearchItem(p, prices[i])),
    meta: { total: body?.pagination?.totalElements ?? products.length },
  };
};

module.exports = { getProducts, getProductById, searchForOrder };
