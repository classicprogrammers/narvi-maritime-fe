import api from "./axios";
import { getApiEndpoint } from "../config/api";
import { SO_DONE_SORT_KEYS } from "../utils/ledgerSoDone";
import { buildVesselTurnoverParams, loadAllVesselTurnover } from "../utils/vesselTurnover";
import { buildActiveItemsParams, normalizeActiveItems } from "../utils/ledgerActiveItems";

// Contract confirmed by backend (docs/specs/004-ledger-dashboards.md, "Backend answers (confirmed)").
// Endpoint knowledge lives only here and in src/config/api.js.

const unwrapError = (data, fallback) => {
  if (data?.result?.status === "error") {
    throw new Error(data.result.message || fallback);
  }
  if (data?.status === "error") {
    throw new Error(data.message || fallback);
  }
};

// Payload can sit in data, data.result, data.data or data.result.data
const pickPayload = (data) => {
  const candidates = [data?.result?.data, data?.data, data?.result, data];
  return candidates.find((c) => c && typeof c === "object" && !Array.isArray(c)) || {};
};

const num = (value) => {
  if (value == null || value === "" || value === false) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

// Margin is a ratio, or null when the backend has no value (sale = 0)
const marginOrNull = (value) => {
  if (value == null || value === "" || value === false) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const str = (value) => (value == null || value === false ? "" : String(value));
const strOrNull = (value) => (value == null || value === false || value === "" ? null : String(value));
const idOrNull = (value) => (value == null || value === false || value === "" ? null : value);
const isPlainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const list = (value) => (Array.isArray(value) ? value : []);

const request = async (endpointKey, params, fallback) => {
  const response = await api.get(getApiEndpoint(endpointKey), { params });
  const data = response?.data || response;
  unwrapError(data, fallback);
  return pickPayload(data);
};

// Common period params: omit empty values
const buildPeriodParams = (params = {}) => {
  const requestParams = {};
  ["date_from", "date_to", "interval", "client_id", "currency_id", "basis", "so_date"].forEach((key) => {
    const value = params[key];
    if (value != null && String(value).trim() !== "") {
      requestParams[key] = typeof value === "string" ? value.trim() : value;
    }
  });
  return requestParams;
};

// Implemented shape: top-level date_from / date_to / interval. Old shape: a `period` object.
const normalizePeriod = (payload) => {
  const source = isPlainObject(payload?.period) ? payload.period : payload;
  return {
    date_from: strOrNull(source?.date_from),
    date_to: strOrNull(source?.date_to),
    interval: strOrNull(source?.interval),
  };
};

const normalizeBuckets = (buckets) =>
  list(buckets).map((b) => ({
    key: str(b?.key),
    label: str(b?.label) || str(b?.key),
    date_from: strOrNull(b?.date_from),
    date_to: strOrNull(b?.date_to),
  }));

// Records without a date. Implemented shape: { sale: {count, usd}, cost: {count, usd} } -> kept as is
// (count = sale + cost). Old flat shape: { count, ...any *_usd numbers }. null when nothing usable.
const normalizeUndated = (undated) => {
  if (!isPlainObject(undated)) return null;
  if (isPlainObject(undated.sale) || isPlainObject(undated.cost)) {
    const side = (s) => ({ count: num(s?.count), usd: num(s?.usd ?? s?.usd_total ?? s?.total_usd) });
    const sale = side(undated.sale);
    const cost = side(undated.cost);
    return { count: sale.count + cost.count, sale, cost };
  }
  const result = { count: num(undated.count) };
  Object.keys(undated).forEach((key) => {
    if (key.endsWith("_usd") && undated[key] != null && Number.isFinite(Number(undated[key]))) {
      result[key] = Number(undated[key]);
    }
  });
  return result;
};

const isYear = (y) => y != null && y !== "" && y !== false && Number.isInteger(Number(y));

// Available FY start years -> { first, last }, else null. Accepts the implemented shape
// { from, to, from_label, to_label, fys: [{ fy, label }] } (min/max of fys, else numeric from/to),
// { first, last } or an array of years. FY 2025 = 2025/26.
const normalizeAvailableFy = (value) => {
  let candidates;
  if (Array.isArray(value)) {
    candidates = value;
  } else if (Array.isArray(value?.fys) && value.fys.length) {
    candidates = value.fys.map((f) => (isPlainObject(f) ? f.fy : f));
  } else if (typeof value?.from === "number" || typeof value?.to === "number") {
    candidates = [value.from, value.to];
  } else {
    candidates = [value?.first, value?.last];
  }
  const years = candidates.filter(isYear).map(Number);
  if (!years.length) return null;
  return { first: Math.min(...years), last: Math.max(...years) };
};

// [{ id, code, invoice_count, cost_count }]: currencies with data in the period (not narrowed by the chosen currency)
export const normalizeAvailableCurrencies = (value) =>
  Array.isArray(value)
    ? value
        .filter((c) => isPlainObject(c) && idOrNull(c.id) !== null)
        .map((c) => ({
          id: String(c.id),
          code: str(c.code) || String(c.id),
          invoice_count: num(c.invoice_count),
          cost_count: num(c.cost_count),
        }))
    : null;

const normalizeMeta = (payload) => ({
  undated: normalizeUndated(payload.undated),
  available_fy: normalizeAvailableFy(payload.available_fy),
  available_currencies: normalizeAvailableCurrencies(payload.available_currencies),
});

const normalizeMoneyTotals = (totals) => ({
  sale_usd: num(totals?.sale_usd),
  cost_usd: num(totals?.cost_usd),
  profit_usd: num(totals?.profit_usd),
  margin: marginOrNull(totals?.margin),
});

const normalizeMoneyBucket = (row) => ({
  key: str(row?.key),
  sale_usd: num(row?.sale_usd),
  cost_usd: num(row?.cost_usd),
  profit_usd: num(row?.profit_usd),
  margin: marginOrNull(row?.margin),
});

// Per-bucket list: implemented name is `buckets`, old name `by_bucket`. Always exposed as the array.
const pickBuckets = (item) => (Array.isArray(item?.buckets) ? item.buckets : item?.by_bucket);

// Totals only get by_bucket when the backend sent a list
const withBuckets = (totals, source) =>
  Array.isArray(source?.buckets) || Array.isArray(source?.by_bucket)
    ? { ...totals, by_bucket: list(pickBuckets(source)).map(normalizeMoneyBucket) }
    : totals;

const firstDefined = (...values) => values.find((v) => v != null && v !== "");

// Group totals may sit in `totals` (implemented) or directly on the group (old); rows are tolerant of field names
// countKey: agent_count / client_count (number of agents / clients); oldest_due_date may be `false` (no due date)
const normalizeCashGroup = (group, idKey, nameKey, altNameKey, countKey) => {
  const t = isPlainObject(group?.totals) ? group.totals : group;
  const rows = list(group?.rows).map((row) => ({
    [idKey]: idOrNull(firstDefined(row?.[idKey], row?.id)),
    [nameKey]: str(firstDefined(row?.[nameKey], row?.[altNameKey], row?.name)),
    outstanding_usd: num(firstDefined(row?.outstanding_usd, row?.total_usd, row?.usd)),
    overdue_usd: num(row?.overdue_usd),
    invoice_count: num(firstDefined(row?.invoice_count, row?.count)),
    oldest_due_date: strOrNull(row?.oldest_due_date),
  }));
  const count = firstDefined(t?.[countKey], t?.count);
  return {
    total_usd: num(firstDefined(t?.outstanding_usd, t?.total_usd, t?.usd)),
    overdue_usd: num(t?.overdue_usd),
    count: count == null ? rows.length : num(count),
    invoice_count: num(t?.invoice_count),
    rows,
  };
};

export const getDashboardCash = async ({ as_of, currency_id } = {}) => {
  const params = {};
  if (currency_id != null && String(currency_id).trim() !== "") params.currency_id = String(currency_id).trim();
  if (as_of != null && String(as_of).trim() !== "") params.as_of = String(as_of).trim();
  const payload = await request("LEDGER_DASHBOARD_CASH", params, "Failed to load the cash dashboard");
  return {
    as_of: strOrNull(payload.as_of),
    ...(Array.isArray(payload.available_currencies)
      ? { available_currencies: normalizeAvailableCurrencies(payload.available_currencies) }
      : {}),
    agents: normalizeCashGroup(payload.agents, "agent_id", "agent_name", "agent", "agent_count"),
    clients: normalizeCashGroup(payload.clients, "client_id", "client_name", "client", "client_count"),
  };
};

export const getDashboardClientStats = async (params = {}) => {
  const payload = await request(
    "LEDGER_DASHBOARD_CLIENT_STATS",
    buildPeriodParams(params),
    "Failed to load client stats"
  );
  return {
    period: normalizePeriod(payload),
    buckets: normalizeBuckets(payload.buckets),
    ...normalizeMeta(payload),
    totals: withBuckets(normalizeMoneyTotals(payload.totals), payload.totals),
    rows: list(payload.rows).map((row) => ({
      client_id: idOrNull(row?.client_id),
      client_name: str(firstDefined(row?.client_name, row?.client, row?.name)),
      ...normalizeMoneyTotals(row),
      by_bucket: list(pickBuckets(row)).map(normalizeMoneyBucket),
    })),
  };
};

export const getDashboardDestinations = async (params = {}) => {
  const payload = await request(
    "LEDGER_DASHBOARD_DESTINATIONS",
    buildPeriodParams(params),
    "Failed to load destinations"
  );
  return {
    period: normalizePeriod(payload),
    buckets: normalizeBuckets(payload.buckets),
    ...normalizeMeta(payload),
    totals: withBuckets(
      {
        sale_usd: num(payload.totals?.sale_usd),
        cost_usd: num(payload.totals?.cost_usd),
        profit_usd: num(payload.totals?.profit_usd),
        margin: marginOrNull(payload.totals?.margin),
        invoice_count: num(payload.totals?.invoice_count),
        agent_count: num(payload.totals?.agent_count),
      },
      payload.totals
    ),
    rows: list(payload.rows).map((row) => ({
      destination: str(firstDefined(row?.destination, row?.destination_name, row?.name)),
      destination_country: str(firstDefined(row?.destination_country, row?.country)),
      agent_count: num(row?.agent_count),
      invoice_count: num(row?.invoice_count),
      sale_usd: num(row?.sale_usd),
      cost_usd: num(row?.cost_usd),
      profit_usd: num(row?.profit_usd),
      margin: marginOrNull(row?.margin),
      by_bucket: list(pickBuckets(row)).map((b) => ({
        key: str(b?.key),
        cost_usd: num(b?.cost_usd),
        invoice_count: num(b?.invoice_count),
      })),
    })),
  };
};

// Confirmed by backend: T/O per agent, same params as the other period dashboards.
// rows: [{ agent_id, agent_name, invoice_count, sale_usd, cost_usd, profit_usd, margin, buckets: [{ key, cost_usd, invoice_count }] }]
export const getDashboardAgents = async (params = {}) => {
  const payload = await request(
    "LEDGER_DASHBOARD_AGENTS",
    buildPeriodParams(params),
    "Failed to load the agent dashboard"
  );
  return {
    period: normalizePeriod(payload),
    buckets: normalizeBuckets(payload.buckets),
    ...normalizeMeta(payload),
    totals: withBuckets(
      {
        sale_usd: num(payload.totals?.sale_usd),
        cost_usd: num(payload.totals?.cost_usd),
        profit_usd: num(payload.totals?.profit_usd),
        margin: marginOrNull(payload.totals?.margin),
        invoice_count: num(payload.totals?.invoice_count),
        agent_count: num(payload.totals?.agent_count),
      },
      payload.totals
    ),
    rows: list(payload.rows).map((row) => ({
      agent_id: idOrNull(row?.agent_id),
      agent_name: str(firstDefined(row?.agent_name, row?.agent, row?.name)),
      invoice_count: num(row?.invoice_count),
      sale_usd: num(row?.sale_usd),
      cost_usd: num(row?.cost_usd),
      profit_usd: num(row?.profit_usd),
      margin: marginOrNull(row?.margin),
      by_bucket: list(pickBuckets(row)).map((b) => ({
        key: str(b?.key),
        cost_usd: num(b?.cost_usd),
        invoice_count: num(b?.invoice_count),
      })),
    })),
  };
};

// Confirmed by backend: shipping orders per destination / origin with their total stock weight.
// rows: [{ destination | origin, so_count, weight_kg }], totals: { so_count, weight_kg }.
// Only date_from / date_to apply (no buckets).
const getSoVolume = async (endpointKey, nameKeys, fallback, params = {}) => {
  const { date_from, date_to } = buildPeriodParams(params);
  const requestParams = {};
  if (date_from) requestParams.date_from = date_from;
  if (date_to) requestParams.date_to = date_to;
  const payload = await request(endpointKey, requestParams, fallback);
  return {
    period: normalizePeriod(payload),
    totals: {
      so_count: num(payload.totals?.so_count),
      weight_kg: num(payload.totals?.weight_kg),
    },
    rows: list(payload.rows).map((row) => ({
      name: str(firstDefined(...nameKeys.map((k) => row?.[k]), row?.name)),
      so_count: num(row?.so_count),
      weight_kg: num(row?.weight_kg),
    })),
  };
};

export const getDashboardSoDestinations = (params) =>
  getSoVolume("LEDGER_DASHBOARD_SO_DESTINATIONS", ["destination"], "Failed to load destinations", params);

export const getDashboardSoOrigins = (params) =>
  getSoVolume("LEDGER_DASHBOARD_SO_ORIGINS", ["origin", "origin_country"], "Failed to load origins", params);

// Per-bucket figures: `series`, else totals.buckets / totals.by_bucket, else rows that carry a key
const pickTurnoverSeries = (payload) => {
  const candidates = [
    payload.series,
    payload.totals?.buckets,
    payload.totals?.by_bucket,
    list(payload.rows).filter((row) => row?.key != null && row.key !== ""),
  ];
  return candidates.find((c) => Array.isArray(c) && c.length) || [];
};

export const getDashboardTurnover = async (params = {}) => {
  const payload = await request(
    "LEDGER_DASHBOARD_TURNOVER",
    buildPeriodParams(params),
    "Failed to load turnover"
  );
  return {
    period: normalizePeriod(payload),
    buckets: normalizeBuckets(payload.buckets),
    ...normalizeMeta(payload),
    totals: withBuckets(normalizeMoneyTotals(payload.totals), payload.totals),
    series: pickTurnoverSeries(payload).map(normalizeMoneyBucket),
  };
};

// Spec 010 (BR5, confirmed): why money is not assigned to a team. unassigned_breakdown
// { no_so_usd, no_pic_usd, other_pic_usd } plus other_pics: [{ pic_id, pic, usd }] per FY. null when no part is sent.
const BREAKDOWN_FIELDS = ["no_so_usd", "no_pic_usd", "other_pic_usd"];

const readBreakdown = (breakdown, otherPics) => {
  if (!isPlainObject(breakdown) || !BREAKDOWN_FIELDS.some((f) => breakdown[f] != null)) return null;
  return {
    no_so_usd: num(breakdown.no_so_usd),
    no_pic_usd: num(breakdown.no_pic_usd),
    other_pic_usd: num(breakdown.other_pic_usd),
    other_pics: list(firstDefined(breakdown.other_pics, otherPics))
      .filter(isPlainObject)
      .map((p) => ({ pic_id: idOrNull(p.pic_id), pic: str(firstDefined(p.pic, p.pic_name, p.name)), usd: num(p.usd) })),
  };
};

// Sums the per-FY breakdowns; other PICs are merged by id (else name) and sorted by amount, largest first
const sumBreakdowns = (items) => {
  const found = items.filter(Boolean);
  if (!found.length) return null;
  const merged = new Map();
  found.forEach((b) =>
    b.other_pics.forEach((p) => {
      const id = String(p.pic_id ?? p.pic);
      merged.set(id, { ...p, usd: (merged.get(id)?.usd || 0) + p.usd });
    })
  );
  return {
    ...Object.fromEntries(BREAKDOWN_FIELDS.map((f) => [f, found.reduce((s, b) => s + b[f], 0)])),
    other_pics: [...merged.values()].sort((a, b) => b.usd - a.usd),
  };
};

// Spec 010 (BR4 / BR6, confirmed): teams: [{ key, label, pic_ids, pic_names }] and undated: { count, usd }.
// Keys are only present when the backend sent them, so the response stays as before without them.
const normalizeRegionExtras = (payload) => {
  const extras = {};
  if (Array.isArray(payload.teams)) {
    extras.teams = payload.teams.filter(isPlainObject).map((t) => ({
      key: str(t.key),
      label: str(t.label) || str(t.key),
      pic_ids: list(t.pic_ids).map(idOrNull).filter((id) => id !== null),
      pic_names: list(t.pic_names).filter((n) => typeof n === "string"),
    }));
  }
  const undated = normalizeUndated(payload.undated);
  if (undated) {
    // Flat shape { count, usd }: normalizeUndated only keeps `*_usd` keys, so read `usd` here
    if (undated.usd === undefined && undated.sale === undefined && payload.undated.usd != null) {
      undated.usd = num(payload.undated.usd);
    }
    extras.undated = undated;
  }
  return extras;
};

const REGION_MONTH_FIELDS = [
  ["singapore", "Singapore", "singapore_usd"],
  ["greece", "Greece", "greece_usd"],
];

// Confirmed by backend: fys[].clients = { singapore: [...], greece: [...], unassigned: [...] }, each
// { client_id, client, months: [{ key, usd }] (Mar..Feb), total_usd }.
const normalizeTeamClients = (rows) =>
  list(rows)
    .filter(isPlainObject)
    .map((row) => ({
      client_id: idOrNull(row.client_id),
      client: str(row.client),
      months: list(row.months)
        .filter(isPlainObject)
        .map((m) => ({ key: str(m.key), usd: num(m.usd) })),
    }));

// Tolerant reader for the implemented shape: FY entries under `years` or `fys` (or the payload itself when it has
// `months`), each holding months with singapore_usd / greece_usd / unassigned_usd / total_usd. The exact nesting
// is not confirmed: an unrecognised payload gives empty regions instead of throwing.
const normalizeRegionSalesByMonth = (payload) => {
  const rawEntries = [payload.years, payload.fys].find((v) => Array.isArray(v) && v.length);
  const entries = list(rawEntries || (Array.isArray(payload.months) ? [payload] : [])).filter(isPlainObject);
  const fyEntries = entries.map((entry) => {
    const fyRaw = firstDefined(entry.fy, entry.year, entry.start_year);
    const fy = isYear(fyRaw) ? Number(fyRaw) : 0;
    const months = list(entry.months)
      .filter(isPlainObject)
      .map((m) => ({ ...m, key: str(firstDefined(m.key, m.month, m.month_key)) }));
    return {
      fy,
      label: str(entry.label) || (fy ? `${fy}/${String(fy + 1).slice(-2)}` : ""),
      months,
      totals: isPlainObject(entry.totals) ? entry.totals : null,
      other_pics: entry.other_pics,
      clients: isPlainObject(entry.clients) ? entry.clients : null,
    };
  });
  const recognised = fyEntries.some((e) =>
    e.months.some((m) => [...REGION_MONTH_FIELDS.map((r) => r[2]), "unassigned_usd"].some((f) => f in m))
  );
  if (!recognised) return { regions: [], unassigned: { total_usd: 0 } };
  const regions = REGION_MONTH_FIELDS.map(([key, label, field]) => ({
    key,
    label,
    years: fyEntries.map((e) => {
      const months = e.months.map((m) => ({ key: m.key, sale_usd: num(m[field]) }));
      const fyTotal = e.totals && e.totals[field] != null ? num(e.totals[field]) : null;
      return {
        fy: e.fy,
        label: e.label,
        total_usd: fyTotal ?? months.reduce((s, m) => s + m.sale_usd, 0),
        months,
        ...(e.clients ? { clients: normalizeTeamClients(e.clients[key]) } : {}),
      };
    }),
  }));
  const unassignedTotal = fyEntries.reduce(
    (sum, e) =>
      sum +
      (e.totals && e.totals.unassigned_usd != null
        ? num(e.totals.unassigned_usd)
        : e.months.reduce((s, m) => s + num(m.unassigned_usd), 0)),
    0
  );
  // Per FY: totals.unassigned_breakdown and other_pics (on the FY entry; totals.other_pics also accepted)
  const breakdown = sumBreakdowns(
    fyEntries.map((e) =>
      readBreakdown(e.totals?.unassigned_breakdown, firstDefined(e.other_pics, e.totals?.other_pics))
    )
  );
  return { regions, unassigned: { total_usd: unassignedTotal, ...breakdown } };
};

// fys: FY start years, sent as repeated `fy` keys (axios serialises arrays that way)
export const getDashboardRegionSales = async ({ fys, currency_id } = {}) => {
  const params = {};
  if (currency_id != null && String(currency_id).trim() !== "") params.currency_id = String(currency_id).trim();
  const years = list(fys).filter((fy) => fy != null && fy !== "" && Number.isFinite(Number(fy)));
  if (years.length) params.fy = years.map(Number);
  const payload = await request(
    "LEDGER_DASHBOARD_REGION_SALES",
    params,
    "Failed to load Singapore / Greece sales"
  );
  const available_fy = normalizeAvailableFy(payload.available_fy);
  const available_currencies = normalizeAvailableCurrencies(payload.available_currencies);
  const extras = { ...normalizeRegionExtras(payload), ...(available_currencies ? { available_currencies } : {}) };
  // `regions` as an array of strings (implemented shape) is not the old region objects
  if (Array.isArray(payload.regions) && payload.regions.some(isPlainObject)) {
    return {
      available_fy,
      regions: list(payload.regions).filter(isPlainObject).map((region) => ({
        key: str(region?.key),
        label: str(region?.label) || str(region?.key),
        years: list(region?.years).map((year) => ({
          fy: num(year?.fy),
          label: str(year?.label),
          total_usd: num(year?.total_usd),
          months: list(year?.months).map((m) => ({
            key: str(m?.key),
            sale_usd: num(m?.sale_usd),
          })),
        })),
      })),
      unassigned: {
        total_usd: num(payload.unassigned?.total_usd),
        ...sumBreakdowns([readBreakdown(payload.unassigned, payload.other_pics)]),
      },
      ...extras,
    };
  }
  return { ...normalizeRegionSalesByMonth(payload), available_fy, ...extras };
};

// Spec 013 (confirmed by backend): own whitelist, never interval / basis / so_date.
const SO_DONE_MAX_PAGE_SIZE = 500;
const SO_DONE_GROUP_BY_KEYS = ["client", "month"];

const buildSoDoneParams = (params = {}) => {
  const requestParams = {};
  ["date_from", "date_to", "client_id", "currency_id"].forEach((key) => {
    const value = params[key];
    if (value != null && String(value).trim() !== "") {
      requestParams[key] = typeof value === "string" ? value.trim() : value;
    }
  });
  const page = Math.floor(Number(params.page));
  if (Number.isFinite(page) && page >= 1) requestParams.page = page;
  const pageSize = Math.floor(Number(params.page_size));
  if (params.page_size != null && params.page_size !== "" && Number.isFinite(pageSize)) {
    requestParams.page_size = Math.min(SO_DONE_MAX_PAGE_SIZE, Math.max(1, pageSize));
  }
  if (SO_DONE_SORT_KEYS.includes(params.sort_by)) requestParams.sort_by = params.sort_by;
  if (params.sort_order === "asc" || params.sort_order === "desc") requestParams.sort_order = params.sort_order;
  if (SO_DONE_GROUP_BY_KEYS.includes(params.group_by)) requestParams.group_by = params.group_by;
  return requestParams;
};

const isTrueFlag = (value) => value === true || value === 1 || value === "1" || value === "true";

const normalizeSoDoneRow = (row) => ({
  sale_order_id: idOrNull(row?.sale_order_id),
  so_number: str(row?.so_number),
  client_id: idOrNull(row?.client_id),
  client: str(row?.client),
  vessel_id: idOrNull(row?.vessel_id),
  vessel: str(row?.vessel),
  is_mso: isTrueFlag(row?.is_mso),
  so_done_status: str(row?.so_done_status),
  sale_usd: num(row?.sale_usd),
  cost_usd: num(row?.cost_usd),
  profit_usd: num(row?.profit_usd),
  margin: marginOrNull(row?.margin),
  last_invoice_date: strOrNull(row?.last_invoice_date),
});

// Server groups cover ALL matching rows (not only the page). Client group: { client_id (false -> null), client, ... },
// month group: { key "YYYY-MM", label, ... }. margin is a ratio, null when sale is 0. null when group_by was not sent.
const normalizeSoDoneGroups = (groups, groupBy) =>
  Array.isArray(groups)
    ? groups.filter(isPlainObject).map((g) => ({
        ...(groupBy === "month"
          ? { key: str(g.key), label: str(g.label) || str(g.key) }
          : { client_id: idOrNull(g.client_id), client: str(g.client) }),
        so_count: num(g.so_count),
        sale_usd: num(g.sale_usd),
        cost_usd: num(g.cost_usd),
        profit_usd: num(g.profit_usd),
        margin: marginOrNull(g.margin),
      }))
    : null;

export const getDashboardSoDone = async (params = {}) => {
  const requestParams = buildSoDoneParams(params);
  const payload = await request("LEDGER_DASHBOARD_SO_DONE", requestParams, "Failed to load SO case Done");
  const groupBy = SO_DONE_GROUP_BY_KEYS.includes(payload.group_by) ? payload.group_by : requestParams.group_by || null;
  const rows = list(payload.rows).map(normalizeSoDoneRow);
  const totals = {
    so_count: num(payload.totals?.so_count),
    sale_usd: num(payload.totals?.sale_usd),
    cost_usd: num(payload.totals?.cost_usd),
    profit_usd: num(payload.totals?.profit_usd),
    margin: marginOrNull(payload.totals?.margin),
  };
  const totalCount = firstDefined(payload.total_count, payload.totals?.so_count);
  return {
    period: normalizePeriod(payload),
    rows,
    totals,
    total_count: totalCount == null ? rows.length : num(totalCount),
    page: num(payload.page),
    page_size: num(payload.page_size),
    sort_by: strOrNull(payload.sort_by),
    sort_order: strOrNull(payload.sort_order),
    group_by: groupBy,
    groups: normalizeSoDoneGroups(payload.groups, groupBy),
    ...normalizeMeta(payload),
  };
};

export const getDashboardClientTurnover = async (params = {}) => {
  const payload = await request(
    "LEDGER_DASHBOARD_CLIENT_TURNOVER",
    buildPeriodParams(params),
    "Failed to load client turnover"
  );
  return {
    period: normalizePeriod(payload),
    buckets: normalizeBuckets(payload.buckets),
    ...normalizeMeta(payload),
    client: {
      id: idOrNull(payload.client?.id),
      name: str(payload.client?.name),
    },
    totals: withBuckets(normalizeMoneyTotals(payload.totals), payload.totals),
    // Implemented name is `rows` (old: `vessels`, used when present). vessel_id is boolean false for the "No vessel" row -> null.
    vessels: list(Array.isArray(payload.vessels) ? payload.vessels : payload.rows).map((v) => ({
      vessel_id: idOrNull(v?.vessel_id),
      vessel_name: str(firstDefined(v?.vessel_name, v?.vessel, v?.name)),
      ...normalizeMoneyTotals(v),
      by_bucket: list(pickBuckets(v)).map(normalizeMoneyBucket),
    })),
  };
};

// Confirmed by backend: series (overall), rows[].buckets per client, totals { active_items, weight_kg }.
export const getDashboardActiveItems = async (params = {}) => {
  const payload = await request(
    "LEDGER_DASHBOARD_ACTIVE_ITEMS",
    buildActiveItemsParams(params),
    "Failed to load active items"
  );
  return {
    period: normalizePeriod(payload),
    ...normalizeActiveItems(payload),
    ...normalizeMeta(payload),
  };
};

// Confirmed by backend (feature 018): one row per vessel and SO with destination, plus vessels[] and totals over
// all rows of the filter; paging applies to rows only. Margin is a ratio.
// includeCost: false asks the backend to leave out cost, profit and margin (include_cost=false).
export const getDashboardVesselTurnover = async (params = {}) => {
  const includeCost = params.includeCost !== false;
  // Every page of rows is loaded (500 per request): the dashboard groups, searches and sorts them in the browser.
  const { payload, data } = await loadAllVesselTurnover(
    (page, pageSize) =>
      request(
        "LEDGER_DASHBOARD_VESSEL_TURNOVER",
        buildVesselTurnoverParams({ ...params, page, page_size: pageSize }, { includeCost }),
        "Failed to load vessel turnover"
      ),
    { includeCost }
  );
  return {
    period: normalizePeriod(payload),
    ...data,
    ...normalizeMeta(payload),
  };
};
