// Pure helpers for the Vessel Turnover dashboard (admin Master Ledger tab and client portal card).
// Contract confirmed by backend: GET /api/ledger/dashboard/vessel-turnover and GET /api/client/dashboard/vessel-turnover
// (docs/API_CONTRACT.md). The portal never reads cost / profit / margin.

export const VESSEL_TURNOVER_PAGE_SIZE = 50;
export const VESSEL_TURNOVER_NO_VESSEL = "No vessel";
export const VESSEL_TURNOVER_SORT_KEYS = ["vessel", "so_number", "sale_usd"];
export const VESSEL_TURNOVER_COST_SORT_KEYS = ["cost_usd", "profit_usd", "margin"];
export const DEFAULT_VESSEL_TURNOVER_SORT = { sortBy: "sale_usd", sortOrder: "desc" };

const TEXT_SORT_KEYS = ["vessel", "so_number"];

const has = (value) => value !== null && value !== undefined && value !== false && value !== "";
const num = (value) => {
  if (!has(value)) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
const numOrNull = (value) => {
  if (!has(value)) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};
const str = (value) => (has(value) ? String(value) : "");
const idOrNull = (value) => (has(value) ? value : null);

export const sortKeysFor = (includeCost) =>
  includeCost ? [...VESSEL_TURNOVER_SORT_KEYS, ...VESSEL_TURNOVER_COST_SORT_KEYS] : VESSEL_TURNOVER_SORT_KEYS;

// Same key toggles the order; a new text key starts asc, a new number key starts desc; unknown key -> default.
export const nextVesselTurnoverSort = (current, key, includeCost = true) => {
  if (!sortKeysFor(includeCost).includes(key)) return { ...DEFAULT_VESSEL_TURNOVER_SORT };
  if (current?.sortBy === key) return { sortBy: key, sortOrder: current.sortOrder === "asc" ? "desc" : "asc" };
  return { sortBy: key, sortOrder: TEXT_SORT_KEYS.includes(key) ? "asc" : "desc" };
};

// Request params: empty values are left out; cost fields are only requested for staff (include_cost=false otherwise).
export const buildVesselTurnoverParams = (params = {}, { includeCost = true } = {}) => {
  const out = {};
  ["date_from", "date_to", "client_id", "currency_id", "basis", "so_date"].forEach((key) => {
    const value = params[key];
    if (has(value) && String(value).trim() !== "") out[key] = typeof value === "string" ? value.trim() : value;
  });
  const page = Math.floor(Number(params.page));
  if (Number.isFinite(page) && page >= 1) out.page = page;
  const pageSize = Math.floor(Number(params.page_size));
  if (has(params.page_size) && Number.isFinite(pageSize)) out.page_size = Math.min(500, Math.max(1, pageSize));
  if (sortKeysFor(includeCost).includes(params.sort_by)) out.sort_by = params.sort_by;
  if (params.sort_order === "asc" || params.sort_order === "desc") out.sort_order = params.sort_order;
  if (!includeCost) out.include_cost = false;
  return out;
};

const readCountry = (country) => (country && typeof country === "object" ? str(country.name) : str(country));

const normalizeMoney = (row, includeCost) => ({
  sale_usd: num(row?.sale_usd),
  ...(includeCost
    ? { cost_usd: num(row?.cost_usd), profit_usd: num(row?.profit_usd), margin: numOrNull(row?.margin) }
    : {}),
});

export const normalizeVesselTurnover = (payload, { includeCost = true } = {}) => {
  const list = (value) => (Array.isArray(value) ? value : []);
  const rows = list(payload?.rows).map((row) => ({
    vessel_id: idOrNull(row?.vessel_id),
    vessel: str(row?.vessel),
    sale_order_id: idOrNull(row?.sale_order_id),
    so_number: str(row?.so_number),
    client_id: idOrNull(row?.client_id),
    client: str(row?.client),
    destination: str(row?.destination),
    country: readCountry(row?.country),
    invoice_count: num(row?.invoice_count),
    ...normalizeMoney(row, includeCost),
  }));
  const vessels = list(payload?.vessels).map((v) => ({
    vessel_id: idOrNull(v?.vessel_id),
    vessel: str(v?.vessel),
    so_count: num(v?.so_count),
    invoice_count: num(v?.invoice_count),
    ...normalizeMoney(v, includeCost),
  }));
  const t = payload?.totals;
  const totals = t
    ? {
        vessel_count: num(t.vessel_count),
        so_count: num(t.so_count),
        invoice_count: num(t.invoice_count),
        ...normalizeMoney(t, includeCost),
      }
    : null;
  // The page size / count fields of the response are not in the confirmed contract text: fall back to the rows.
  const totalCount = [payload?.total_count, payload?.count].find(has);
  return {
    rows,
    vessels,
    totals,
    total_count: has(totalCount) ? num(totalCount) : rows.length,
    page: num(payload?.page) || 1,
    page_size: num(payload?.page_size) || VESSEL_TURNOVER_PAGE_SIZE,
  };
};

export const vesselLabel = (row) => row?.vessel || VESSEL_TURNOVER_NO_VESSEL;

// "Destination" cell text: country is only added when the destination text does not already contain it
export const destinationText = (row) => {
  const destination = str(row?.destination);
  const country = str(row?.country);
  if (!destination) return country;
  if (!country || destination.toLowerCase().includes(country.toLowerCase())) return destination;
  return `${destination}, ${country}`;
};
