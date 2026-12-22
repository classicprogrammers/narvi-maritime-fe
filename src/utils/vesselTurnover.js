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
    destination_key: str(row?.destination_key),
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

// ---- Client-side views (all rows are loaded; see getDashboardVesselTurnover fetchAll) ----

export const VESSEL_TURNOVER_FETCH_PAGE_SIZE = 500;
export const VESSEL_TURNOVER_MAX_PAGES = 20;

const bySaleDesc = (a, b) => b.sale_usd - a.sale_usd;

// Vessel name search: case-insensitive "contains", blank search keeps everything
export const matchesVesselSearch = (name, search) => {
  const needle = str(search).trim().toLowerCase();
  if (!needle) return true;
  return vesselLabel({ vessel: name }).toLowerCase().includes(needle);
};

// A full vessel name picks that vessel only ("Star" does not add "Star Two"); part of a name keeps every match
export const vesselSearchMatcher = (names = [], search = "") => {
  const needle = str(search).trim().toLowerCase();
  const exact = (name) => vesselLabel({ vessel: name }).toLowerCase() === needle;
  return needle && names.some(exact) ? exact : (name) => matchesVesselSearch(name, search);
};

// By Vessel: filtered by name, highest turnover first (ties by name)
export const sortVesselsByTurnover = (vessels = [], search = "") =>
{
  const matches = vesselSearchMatcher(vessels.map((v) => v.vessel), search);
  return vessels
    .filter((v) => matches(v.vessel))
    .sort((a, b) => bySaleDesc(a, b) || vesselLabel(a).localeCompare(vesselLabel(b)));
};

const sumRows = (rows, includeCost) => {
  const sale = rows.reduce((acc, r) => acc + r.sale_usd, 0);
  const out = { sale_usd: sale, invoice_count: rows.reduce((acc, r) => acc + r.invoice_count, 0) };
  if (includeCost) {
    out.cost_usd = rows.reduce((acc, r) => acc + (r.cost_usd || 0), 0);
    out.profit_usd = rows.reduce((acc, r) => acc + (r.profit_usd || 0), 0);
    out.margin = sale ? out.profit_usd / sale : null;
  }
  return out;
};

// By destination: one row per destination, highest turnover first, with the SO numbers (and vessels) behind it
export const groupByDestination = (rows = [], { search = "", includeCost = true } = {}) => {
  const groups = new Map();
  const matches = vesselSearchMatcher(rows.map((row) => row.vessel), search);
  rows
    .filter((row) => matches(row.vessel))
    .forEach((row) => {
      // destination_key (from the backend) merges spellings of the same place; without it, fall back to the text
      const text = destinationText(row) || "No destination";
      const key = row.destination_key || text.toLowerCase();
      if (!groups.has(key)) groups.set(key, { rows: [] });
      groups.get(key).rows.push(row);
    });
  return [...groups.values()]
    .map((group) => {
      // Shown spelling: the one of the SO with the highest turnover
      const top = group.rows.reduce((best, row) => (row.sale_usd > best.sale_usd ? row : best), group.rows[0]);
      group.destination = destinationText(top) || "No destination";
      const sos = [];
      group.rows.forEach((row) => {
        if (!sos.some((s) => s.sale_order_id === row.sale_order_id && s.so_number === row.so_number)) {
          sos.push({ sale_order_id: row.sale_order_id, so_number: row.so_number });
        }
      });
      const vessels = [...new Set(group.rows.map((row) => vesselLabel(row)))];
      return {
        destination: group.destination,
        sos,
        vessels,
        rows: [...group.rows].sort(bySaleDesc),
        ...sumRows(group.rows, includeCost),
      };
    })
    .sort((a, b) => bySaleDesc(a, b) || a.destination.localeCompare(b.destination));
};

// Totals of the destination groups (shown when a vessel search is active)
export const sumGroups = (groups = [], includeCost = true) => sumRows(groups, includeCost);

// Figures above the table: the server totals, or those of the searched vessel only
export const vesselScopedTotals = (data, search = "", includeCost = true) => {
  if (!str(search).trim()) return data?.totals ?? null;
  const all = data?.rows ?? [];
  const matches = vesselSearchMatcher(all.map((row) => row.vessel), search);
  const rows = all.filter((row) => matches(row.vessel));
  return {
    ...sumRows(rows, includeCost),
    so_count: new Set(rows.map((row) => row.sale_order_id ?? row.so_number)).size,
    vessel_count: new Set(rows.map(vesselLabel)).size,
  };
};

// Loads every page of rows. loadPage(page, pageSize) -> raw payload. vessels[] / totals come from the first page.
export const loadAllVesselTurnover = async (loadPage, { includeCost = true } = {}) => {
  const firstPayload = await loadPage(1, VESSEL_TURNOVER_FETCH_PAGE_SIZE);
  const first = normalizeVesselTurnover(firstPayload, { includeCost });
  const rows = [...first.rows];
  for (let page = 2; page <= VESSEL_TURNOVER_MAX_PAGES && rows.length < first.total_count; page += 1) {
    // eslint-disable-next-line no-await-in-loop
    const next = normalizeVesselTurnover(await loadPage(page, VESSEL_TURNOVER_FETCH_PAGE_SIZE), { includeCost });
    if (!next.rows.length) break;
    rows.push(...next.rows);
  }
  return { payload: firstPayload, data: { ...first, rows } };
};
