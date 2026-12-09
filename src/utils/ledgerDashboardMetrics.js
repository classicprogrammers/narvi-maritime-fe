import { normalizeDashboardBasis } from "./ledgerDashboardFilters";

// Cost / Profit / Margin are shown on the money dashboards only when they are matched per shipping order (spec 012).
// Master switch: false shows every metric under every basis (old behaviour).
export const SHOW_MATCHED_ONLY_METRICS = true;

// "Count by" values whose figures are matched per shipping order. Set to [] to hide the metrics under every basis.
export const MATCHED_METRIC_BASES = ["so-created", "so-invoice"];

export const MATCHED_ONLY_METRIC_KEYS = ["cost", "profit", "margin", "cost_usd", "profit_usd"];

export const showMatchedMetrics = (
  basis,
  { enabled = SHOW_MATCHED_ONLY_METRICS, bases = MATCHED_METRIC_BASES } = {}
) => !enabled || bases.includes(normalizeDashboardBasis(basis));

export const isMatchedOnlyMetric = (key) => MATCHED_ONLY_METRIC_KEYS.includes(key);

// Drops the matched-only items when show is false; same array when show is true.
// keep: keys that stay visible even though they are matched-only (e.g. Agents keeps "cost").
export const visibleMetrics = (items, show, getKey = (item) => item.key, { keep = [] } = {}) => {
  if (!Array.isArray(items)) return [];
  if (show) return items;
  return items.filter((item) => {
    const key = getKey(item);
    return keep.includes(key) || !isMatchedOnlyMetric(key);
  });
};

// Sort key / metric to use at render time: the fallback when the key is hidden, so user state is never overwritten.
export const visibleSortKey = (key, show, fallback = "sale_usd") =>
  !show && isMatchedOnlyMetric(key) ? fallback : key;

export const matchedMetricsHint = (show, basis, { bases = MATCHED_METRIC_BASES } = {}) => {
  if (show) return "";
  if (!bases.length) return "Cost, profit and margin are hidden: sales and costs of one order can fall in different months.";
  return "Cost, profit and margin are shown only when counting by Shipping Order, because sales and costs of one order can fall in different months.";
};
