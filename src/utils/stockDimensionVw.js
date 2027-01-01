/** Dimensions of the saved stock (matched by id in a stock list response, or a single-record response). */
export function findSavedDimensions(response, stockId = null) {
  const result = response?.result ?? response;
  const list = result?.stock_list ?? response?.stock_list;
  if (Array.isArray(list) && stockId != null) {
    const match = list.find((item) => String(item?.id) === String(stockId));
    if (match && Array.isArray(match.dimensions)) return match.dimensions;
  }
  const candidates = [
    result?.data,
    result?.stock,
    result?.stock_item,
    result,
    result?.data?.stock_list?.[0],
    result?.stock_list?.[0],
    result?.lines?.[0],
    response?.data,
  ];
  for (const candidate of candidates) {
    if (candidate && Array.isArray(candidate.dimensions)) return candidate.dimensions;
  }
  return [];
}

/** Chargeable weights the backend calculates per piece on save. */
const CW_FIELDS = ["cw_air_freight", "cw_courier", "cw_road", "cw_lcl"];

/**
 * VW (cw_air_freight) and the other chargeable weights are calculated by the backend on save, so form dimensions still hold the
 * pre-save value (0). Take the saved value per piece, matched by id or else by position.
 */
export function mergeSavedDimensionVw(dimensions = [], savedDimensions = []) {
  if (!Array.isArray(dimensions) || !Array.isArray(savedDimensions) || !savedDimensions.length) {
    return dimensions;
  }
  return dimensions.map((dim, index) => {
    const saved =
      (dim?.id != null && savedDimensions.find((s) => s?.id != null && String(s.id) === String(dim.id))) ||
      savedDimensions[index];
    const calculated = {};
    CW_FIELDS.forEach((field) => {
      const value = Number(saved?.[field]);
      if (Number.isFinite(value) && value > 0) calculated[field] = value;
    });
    return Object.keys(calculated).length ? { ...dim, ...calculated } : dim;
  });
}

/**
 * Chargeable weight totals of a stock item: the sum of its pieces, else the total sent by the
 * backend. null when neither has a value.
 */
export function resolveStockCwTotals(dimensions = [], item = {}) {
  const dims = Array.isArray(dimensions) ? dimensions : [];
  const total = (field, ...fallbacks) => {
    const summed = dims.reduce((sum, dim) => sum + (Number(dim?.[field]) || 0), 0);
    if (summed > 0) return summed;
    const fallback = fallbacks.map(Number).find((value) => Number.isFinite(value) && value > 0);
    return fallback ?? null;
  };
  return {
    air: total("cw_air_freight", item.total_cw_air_freight, item.cw_air_freight_new),
    courier: total("cw_courier", item.total_cw_courier),
    road: total("cw_road", item.total_cw_road),
    lcl: total("cw_lcl", item.total_cw_lcl),
  };
}
