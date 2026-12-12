// Maps engine-a's StockRecordResponse (/inventory/v1/stock-records) to the shape the
// web app uses (the same shape as mocks/inventory.mock.js).
const transformInventoryItem = (raw) => ({
  sku: raw.skuCode,
  stockRecordId: raw.stockRecordId,
  productId: raw.productId,
  variantId: raw.variantId ?? null,
  // Stock records carry no product name; the PIM product has it.
  nameFr: raw.nameFr ?? raw.skuCode,
  nameAr: raw.nameAr ?? '',
  warehouseId: raw.warehouseId ?? null,
  quantityOnHand: raw.totalQuantity ?? 0,
  quantityReserved: (raw.softReserved ?? 0) + (raw.hardReserved ?? 0),
  quantityAvailable: raw.available ?? 0,
  quantityQuarantined: raw.quarantine ?? 0,
  reorderPoint: raw.reorderThreshold ?? 0,
  status: raw.status,
  stockValue: raw.stockValue ?? null,
  // FIFO layers and reservations have their own engine endpoints.
  fifoLayers: [],
  reservations: [],
  lastMovementAt: raw.updatedAt ?? null,
});

const transformInventoryList = (rawList) => rawList.map(transformInventoryItem);

module.exports = { transformInventoryItem, transformInventoryList };
