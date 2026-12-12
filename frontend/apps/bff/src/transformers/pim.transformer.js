// Maps engine-a's PIM responses (/pim/v1/products…) to the shape the web app uses
// (the same shape as mocks/pim.mock.js and mocks/pim-products.mock.js).
const num = (v) => (v == null ? undefined : Number(v));

const transformVariant = (v) => ({
  variantId: v.variantId,
  sku: v.skuCode,
  label: v.label,
  attributes: v.attributes ?? {},
  priceTTC: num(v.priceOverride),
  stock: v.stockQuantity ?? 0,
});

/** raw: ProductResponse; price: PriceResponse or null; variants: VariantResponse[]. */
const transformProduct = (raw, { price = null, variants = [] } = {}) => ({
  id: raw.productId,
  sku: raw.skuCode,
  nameFr: raw.nameFr,
  nameAr: raw.nameAr ?? '',
  descriptionFr: raw.descriptionFr ?? '',
  descriptionAr: raw.descriptionAr ?? '',
  categoryId: raw.categoryCode,
  brandId: raw.brand ?? null,
  priceHT: num(price?.priceHt),
  tvaRate: price?.taxRuleCode ?? 'standard',
  priceTTC: num(price?.priceTtc),
  status: (raw.status ?? 'DRAFT').toLowerCase(),
  variantCount: raw.variantCount ?? variants.length,
  totalStock: raw.totalStock ?? 0,
  variants: variants.map(transformVariant),
  mediaUrls: [],
  weightKg: null,
  dimensions: null,
  createdBy: raw.createdBy,
  createdAt: raw.createdAt,
  updatedAt: raw.updatedAt,
});

const transformProductList = (rawList) => rawList.map((p) => transformProduct(p));

/** The short form the OMS order form searches (mocks/pim-products.mock.js). */
const transformProductSearchItem = (raw, price) => ({
  id: raw.productId,
  sku: raw.skuCode,
  nameFr: raw.nameFr,
  nameAr: raw.nameAr ?? '',
  priceHT: num(price?.priceHt),
  tvaRate: price?.taxRuleCode ?? 'standard',
  priceTTC: num(price?.priceTtc),
});

module.exports = { transformProduct, transformProductList, transformProductSearchItem };
