import api from "./axios";
import { getApiEndpoint } from "../config/api";
import { extractClientsFromPayload } from "../utils/portalClients";
import { buildVesselTurnoverParams, loadAllVesselTurnover } from "../utils/vesselTurnover";

export async function getClientDashboard() {
  const response = await api.get("/api/client/dashboard");
  const data = response.data || response;

  if (data.status === "error") {
    throw new Error(data.message || "Failed to load dashboard.");
  }

  return data;
}

export function normalizeClientDashboard(data) {
  const payload = data?.status ? data : data?.result ?? data;
  const charts = payload.charts ?? {};

  return {
    generatedAt: payload.generated_at ?? null,
    clients: extractClientsFromPayload(payload),
    client: payload.client ?? null,
    cards: Array.isArray(payload.cards) ? payload.cards : [],
    charts: {
      primary: charts.primary ?? null,
      jobsByStatus: charts.jobs_by_status ?? null,
    },
    summary: payload.summary ?? {},
    recent: {
      stockItems: Array.isArray(payload.recent?.stock_items) ? payload.recent.stock_items : [],
      shippingOrders: Array.isArray(payload.recent?.shipping_orders) ? payload.recent.shipping_orders : [],
    },
  };
}

const toNum = (value) => {
  const n = Number(value);
  return value == null || value === "" || value === false || !Number.isFinite(n) ? 0 : n;
};

const normalizeVesselBuckets = (buckets) =>
  (Array.isArray(buckets) ? buckets : [])
    .filter((b) => b && b.key != null)
    .map((b) => ({ key: String(b.key), sale_usd: toNum(b.sale_usd), invoice_count: toNum(b.invoice_count) }));

// Copies only the documented USD sale fields; cost / profit / margin are never read.
export function normalizeVesselInvoices(data) {
  const payload = [data?.result?.data, data?.data, data?.result, data].find(
    (c) => c && typeof c === "object" && !Array.isArray(c)
  ) || {};
  const totals = payload.totals && typeof payload.totals === "object" ? payload.totals : null;
  const undated = payload.undated && typeof payload.undated === "object" ? payload.undated : null;
  return {
    rows: (Array.isArray(payload.rows) ? payload.rows : []).map((row) => ({
      vessel_id: row?.vessel_id == null || row.vessel_id === false || row.vessel_id === "" ? null : row.vessel_id,
      vessel: row?.vessel == null || row.vessel === false ? "" : String(row.vessel),
      sale_usd: toNum(row?.sale_usd),
      invoice_count: toNum(row?.invoice_count),
      buckets: normalizeVesselBuckets(row?.buckets),
    })),
    totals: totals
      ? {
          sale_usd: toNum(totals.sale_usd),
          invoice_count: toNum(totals.invoice_count),
          buckets: normalizeVesselBuckets(totals.buckets),
        }
      : null,
    undated: undated ? { count: toNum(undated.count), sale_usd: toNum(undated.sale_usd) } : null,
  };
}

// GET /api/client/dashboard/vessel-invoices: date_from, date_to, interval (month|quarter|year|total), optional client_id
export async function getClientVesselInvoices(params = {}) {
  const requestParams = {};
  ["date_from", "date_to", "interval", "client_id"].forEach((key) => {
    const value = params[key];
    if (value != null && String(value).trim() !== "") requestParams[key] = value;
  });
  const response = await api.get(getApiEndpoint("CLIENT_DASHBOARD_VESSEL_INVOICES"), { params: requestParams });
  const data = response?.data || response;
  const failure = data?.result?.status === "error" ? data.result : data?.status === "error" ? data : null;
  if (failure) throw new Error(failure.message || "Failed to load vessel invoices.");
  return normalizeVesselInvoices(data);
}

// GET /api/client/dashboard/vessel-turnover: date_from, date_to, optional client_id / currency_id / page / page_size / sort.
// Turnover only: cost, profit and margin are never requested or read.
export async function getClientVesselTurnover(params = {}) {
  const loadPage = async (page, pageSize) => {
    const response = await api.get(getApiEndpoint("CLIENT_DASHBOARD_VESSEL_TURNOVER"), {
      params: buildVesselTurnoverParams({ ...params, page, page_size: pageSize }, { includeCost: false }),
    });
    const data = response?.data || response;
    const failure = data?.result?.status === "error" ? data.result : data?.status === "error" ? data : null;
    if (failure) throw new Error(failure.message || "Failed to load vessel turnover.");
    return (
      [data?.result?.data, data?.data, data?.result, data].find(
        (item) => item && typeof item === "object" && !Array.isArray(item)
      ) || {}
    );
  };
  // Every page of rows is loaded: the card groups, searches and sorts them in the browser.
  const { payload, data } = await loadAllVesselTurnover(loadPage, { includeCost: false });
  return {
    ...data,
    available_currencies: Array.isArray(payload.available_currencies)
      ? payload.available_currencies.filter((c) => c && c.id != null).map((c) => ({ id: String(c.id), code: String(c.code || c.id) }))
      : null,
    undated: payload.undated && typeof payload.undated === "object" ? { count: toNum(payload.undated.count), sale_usd: toNum(payload.undated.sale_usd) } : null,
  };
}

const clientDashboardApi = {
  getClientDashboard,
  normalizeClientDashboard,
  getClientVesselInvoices,
  getClientVesselTurnover,
  normalizeVesselInvoices,
};

export default clientDashboardApi;
