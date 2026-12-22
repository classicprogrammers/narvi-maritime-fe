// Pure helpers for the Master Ledger "Active items" dashboard.
// Contract confirmed by backend: GET /api/ledger/dashboard/active-items (docs/API_CONTRACT.md).
// series = overall buckets; rows[] = one per client with buckets[]. A bucket's active_items / weight_kg are the stock
// at its end; totals.active_items / weight_kg are today's, the *_at_date_to ones the stock at date_to.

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
  // Bucket end, clipped to the filter's date_to
  ...(has(bucket?.date_to) ? { date_to: String(bucket.date_to) } : {}),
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

// A client counts as active in a period when they held items at its end, or received or closed any during it.
const isActiveBucket = (b) => b.active_items > 0 || b.items_received > 0 || b.items_closed > 0;

export const countActiveClients = (rows = []) => rows.filter((row) => row.buckets.some(isActiveBucket)).length;

export const activeItemsByPeriod = (series = [], rows = []) =>
  series.map((period) => ({
    key: period.key,
    label: period.label,
    active_clients: rows.filter((row) => row.buckets.some((b) => b.key === period.key && isActiveBucket(b))).length,
    active_items: period.active_items,
    weight_kg: period.weight_kg,
    date_to: period.date_to || "",
  }));

// totals are always today's stock. For a period that has ended, show the stock of its last bucket instead.
export const activeItemsSnapshot = (data, dateTo, today) => {
  const last = lastOf(data.series);
  const ended = Boolean(dateTo) && dateTo < today && Boolean(last);
  // Ended period: the backend's balance at date_to, else the last bucket (the same figure)
  const atEnd = data.totals.at_date_to || last;
  const source = ended ? atEnd : data.totals;
  return { ended, active_items: source.active_items, weight_kg: source.weight_kg };
};

const balanceAtDateTo = (totals) =>
  has(totals?.active_items_at_date_to)
    ? { active_items: num(totals.active_items_at_date_to), weight_kg: num(totals.weight_kg_at_date_to) }
    : null;

export const normalizeActiveItems = (payload) => {
  const atDateTo = balanceAtDateTo(payload?.totals);
  const series = list(payload?.series).map(normalizeActiveItemsBucket);
  return {
    series,
    rows: list(payload?.rows).map(normalizeActiveItemsRow),
    totals: {
      active_items: num(payload?.totals?.active_items),
      weight_kg: num(payload?.totals?.weight_kg),
      ...(atDateTo ? { at_date_to: atDateTo } : {}),
    },
    watch: isStockUpTurnoverDown(series),
  };
};
