// Pure helpers for the Master Ledger "Active items" dashboard.
// Contract confirmed by backend: GET /api/ledger/dashboard/active-items (docs/API_CONTRACT.md).
// series = overall buckets; rows[] = one per client with buckets[]; totals = current active_items and weight_kg.

const has = (value) => value !== null && value !== undefined && value !== false && value !== "";
const num = (value) => {
  if (!has(value)) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
const str = (value) => (has(value) ? String(value) : "");
const list = (value) => (Array.isArray(value) ? value : []);
const firstDefined = (...values) => values.find(has);

// Backend intervals are month | quarter | year; the dashboard filter calls the whole range "total".
export const activeItemsInterval = (interval) => {
  if (interval === "quarter" || interval === "year") return interval;
  if (interval === "total") return "year";
  return "month";
};

export const buildActiveItemsParams = (params = {}) => {
  const out = {};
  ["date_from", "date_to", "client_id", "vessel_id"].forEach((key) => {
    const value = params[key];
    if (has(value) && String(value).trim() !== "") out[key] = typeof value === "string" ? value.trim() : value;
  });
  out.interval = activeItemsInterval(params.interval);
  return out;
};

export const normalizeActiveItemsBucket = (bucket) => ({
  key: str(bucket?.key),
  label: str(firstDefined(bucket?.label, bucket?.key)),
  items_received: num(bucket?.items_received),
  items_closed: num(bucket?.items_closed),
  active_items: num(bucket?.active_items),
  weight_kg: num(bucket?.weight_kg),
  turnover_usd: num(bucket?.turnover_usd),
});

const sum = (buckets, key) => buckets.reduce((acc, b) => acc + b[key], 0);

const lastOf = (buckets) => (buckets.length ? buckets[buckets.length - 1] : null);

// Stock went up while turnover went down: second half of the periods against the first half.
// Needs at least two periods.
export const isStockUpTurnoverDown = (buckets = []) => {
  if (buckets.length < 2) return false;
  const half = Math.floor(buckets.length / 2);
  const first = buckets.slice(0, half);
  const second = buckets.slice(buckets.length - half);
  const stockChange = lastOf(buckets).active_items - buckets[0].active_items;
  return stockChange > 0 && sum(second, "turnover_usd") < sum(first, "turnover_usd");
};

export const normalizeActiveItemsRow = (row) => {
  const buckets = list(row?.buckets).map(normalizeActiveItemsBucket);
  const last = lastOf(buckets);
  return {
    client_id: has(row?.client_id) ? row.client_id : null,
    client_name: str(firstDefined(row?.client_name, row?.client, row?.name)),
    buckets,
    items_received: sum(buckets, "items_received"),
    items_closed: sum(buckets, "items_closed"),
    turnover_usd: sum(buckets, "turnover_usd"),
    active_items: last ? last.active_items : 0,
    weight_kg: last ? last.weight_kg : 0,
    active_change: buckets.length ? last.active_items - buckets[0].active_items : 0,
    watch: isStockUpTurnoverDown(buckets),
  };
};

export const normalizeActiveItems = (payload) => {
  const series = list(payload?.series).map(normalizeActiveItemsBucket);
  return {
    series,
    rows: list(payload?.rows).map(normalizeActiveItemsRow),
    totals: {
      active_items: num(payload?.totals?.active_items),
      weight_kg: num(payload?.totals?.weight_kg),
    },
    watch: isStockUpTurnoverDown(series),
  };
};
