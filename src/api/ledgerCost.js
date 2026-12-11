import api from "./axios";
import { findOtherAgentDuplicates, splitInvoiceNumbers } from "../utils/ledgerInvoiceNumbers";
import { toRelativeApiPath } from "../utils/ledgerEconomy";
import { parseContentDispositionFilename } from "../utils/shippingOrderAttachments";
import { formatIdsParam } from "./ledgerShared";

const unwrapError = (data, fallback) => {
  if (data?.result?.status === "error") {
    throw new Error(data.result.message || fallback);
  }
  if (data?.status === "error") {
    throw new Error(data.message || fallback);
  }
};

export const getLedgerCosts = async (params = {}) => {
  const requestParams = {};
  const page = params.page != null && params.page >= 1 ? params.page : 1;
  const pageSize =
    params.page_size === "all"
      ? "all"
      : params.page_size != null && params.page_size > 0
        ? params.page_size
        : 50;

  const idsParam = formatIdsParam(params.ids);

  if (params.id != null && params.id !== "") {
    requestParams.id = params.id;
  } else {
    if (idsParam) requestParams.ids = idsParam;
    requestParams.page = page;
    requestParams.page_size = pageSize;
  }

  const optionalKeys = [
    "sale_order_id",
    "so_number",
    "agent_id",
    "client_id",
    "vessel_id",
    "currency_id",
    "agent_paid_status",
    "biz_category",
    "destination",
    "search",
    "sort_by",
    "sort_order",
    "so_done_status",
    "client_case_invoice_ref",
    "state",
    "fields",
    "date_agent_invoice_from",
    "date_agent_invoice_to",
    "date_due_agent_from",
    "date_due_agent_to",
    "date_agent_paid_from",
    "date_agent_paid_to",
  ];
  optionalKeys.forEach((key) => {
    const value = params[key];
    if (value != null && String(value).trim() !== "") {
      requestParams[key] = typeof value === "string" ? value.trim() : value;
    }
  });

  const response = await api.get("/api/ledger/cost", { params: requestParams });
  const data = response.data || response;
  unwrapError(data, "Failed to fetch ledger costs");

  if (requestParams.id != null) {
    const record = data?.data && !Array.isArray(data.data) ? data.data : null;
    return {
      status: data.status || "success",
      data: record,
      record,
    };
  }

  const list = Array.isArray(data?.data)
    ? data.data
    : Array.isArray(data?.result?.data)
      ? data.result.data
      : [];

  return {
    status: data.status || "success",
    data: list,
    columns: Array.isArray(data.columns)
      ? data.columns
      : Array.isArray(data?.result?.columns)
        ? data.result.columns
        : null,
    count: data.count ?? list.length,
    total_count: data.total_count ?? list.length,
    truncated: Boolean(data.truncated),
    page: data.page ?? page,
    page_size: data.page_size ?? pageSize,
    total_pages: data.total_pages ?? 1,
    has_next: data.has_next ?? false,
    has_previous: data.has_previous ?? false,
    sort_by: data.sort_by ?? null,
    sort_order: data.sort_order ?? null,
  };
};

export const getLedgerCostById = async (id) => {
  const result = await getLedgerCosts({ id });
  if (!result.record) {
    throw new Error("Ledger cost record not found");
  }
  return result.record;
};

export const createLedgerCost = async (payload) => {
  const response = await api.post("/api/ledger/cost/create", payload);
  const data = response.data || response;
  unwrapError(data, "Failed to create ledger cost");
  return data;
};

export const updateLedgerCost = async (payload) => {
  const response = await api.post("/api/ledger/cost/update", payload);
  const data = response.data || response;
  unwrapError(data, "Failed to update ledger cost");
  return data;
};

// Agent invoice file: one per cost, a new upload replaces the old one. The cost must already exist.
export const uploadLedgerCostInvoiceFile = async (id, file) => {
  const body = new FormData();
  body.append("file", file);
  // The shared client defaults to JSON, which would turn the FormData into JSON
  const response = await api.post(`/api/ledger/cost/${id}/invoice-file`, body, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  const data = response.data || response;
  unwrapError(data, "Failed to upload the invoice file");
  return data;
};

export const deleteLedgerCostInvoiceFile = async (id) => {
  const response = await api.delete(`/api/ledger/cost/${id}/invoice-file`);
  const data = response.data || response;
  unwrapError(data, "Failed to remove the invoice file");
  return data;
};

// GET <file.download_url> as a blob (needs the Bearer header, so a plain link cannot be used).
// Resolves to { data: Blob, filename }.
export const downloadLedgerCostInvoiceFile = async (file, costId) => {
  const path =
    toRelativeApiPath(file?.download_url) ||
    (costId != null ? `/api/ledger/cost/${costId}/invoice-file` : null);
  if (!path) throw new Error("This file has no download link.");
  const response = await api.get(path, { responseType: "blob" });
  if (response.data instanceof Blob && response.data.type === "application/json") {
    const json = JSON.parse(await response.data.text());
    throw new Error(json?.result?.message || json?.message || "Failed to download the invoice file");
  }
  return {
    data: response.data,
    type: response.headers["content-type"] || "application/octet-stream",
    filename: parseContentDispositionFilename(response.headers["content-disposition"]),
  };
};

// Submitted records are never deleted; the backend only allows cancelling them
export const cancelLedgerCost = async (id) => {
  const response = await api.post("/api/ledger/cost/cancel", { id });
  const data = response.data || response;
  unwrapError(data, "Failed to cancel ledger cost");
  return data;
};

export const bulkUpdateLedgerCosts = async ({ ids, values }) => {
  const response = await api.post("/api/ledger/cost/bulk-update", { ids, values });
  const data = response.data || response;
  unwrapError(data, "Failed to update selected records");
  const payload = data?.result && data.result.updated_count != null ? data.result : data;
  return {
    updated_count: payload.updated_count ?? 0,
    ids: payload.ids ?? ids,
    updated_fields: payload.updated_fields ?? [],
  };
};

// duplicates: same agent + same SO (blocks saving). warnings: confirm-only matches (other SOs, or the same SO
// for agents flagged "Allow repeated invoice number"). sale_order_id is optional and left out when empty.
export const checkLedgerCostInvoices = async ({ agent_id, sale_order_id, invoices, exclude_id }) => {
  const body = { agent_id, invoices };
  if (sale_order_id != null && sale_order_id !== "") body.sale_order_id = Number(sale_order_id);
  if (exclude_id != null && exclude_id !== "") body.exclude_id = exclude_id;
  const response = await api.post("/api/ledger/cost/check-invoice", body);
  const data = response.data || response;
  unwrapError(data, "Failed to check invoice numbers");
  const payload = data?.result && data.result.has_duplicates != null ? data.result : data;
  const duplicates = Array.isArray(payload.duplicates) ? payload.duplicates : [];
  const warnings = Array.isArray(payload.warnings) ? payload.warnings : [];
  return { has_duplicates: Boolean(payload.has_duplicates) || duplicates.length > 0, duplicates, warnings };
};

// Body of POST /api/ledger/cost/summary: the same filter values the list uses (empty ones left out),
// plus the ticked ids when there are any
export const buildCostSummaryBody = (filters = {}, ids = []) => {
  const body = {};
  Object.entries(filters || {}).forEach(([key, value]) => {
    if (value == null || String(value).trim() === "") return;
    body[key] = typeof value === "string" ? value.trim() : value;
  });
  const idList = Array.isArray(ids) ? ids.filter((id) => id != null && id !== "") : [];
  if (idList.length > 0) body.ids = idList;
  return body;
};

// Totals for the filtered records (narrowed to the ticked rows when ids are sent), one line per currency
// (cancelled rows are skipped by the server)
export const getLedgerCostSummary = async ({ filters, ids } = {}) => {
  const response = await api.post("/api/ledger/cost/summary", buildCostSummaryBody(filters, ids));
  const data = response.data || response;
  unwrapError(data, "Failed to load the selection totals");
  const payload = data?.result && data.result.by_currency != null ? data.result : data;
  return {
    count: Number(payload.count) || 0,
    by_currency: Array.isArray(payload.by_currency) ? payload.by_currency : [],
    total_usd_cost: Number(payload.total_usd_cost) || 0,
    mixed_currencies: Boolean(payload.mixed_currencies),
  };
};

// Invoice numbers already booked under another agent (agents sometimes reuse a number, so this only warns)
export const findCostInvoicesUnderOtherAgents = async ({ invoices, agent_id, exclude_id }) => {
  const numbers = splitInvoiceNumbers(invoices).slice(0, 10);
  const lists = await Promise.all(
    numbers.map((number) => getLedgerCosts({ search: number, state: "active", page_size: "all" }))
  );
  return findOtherAgentDuplicates(
    lists.flatMap((list) => list.data || []),
    numbers,
    { agentId: agent_id, excludeId: exclude_id }
  );
};

export default {
  getLedgerCosts,
  getLedgerCostById,
  createLedgerCost,
  updateLedgerCost,
  uploadLedgerCostInvoiceFile,
  deleteLedgerCostInvoiceFile,
  downloadLedgerCostInvoiceFile,
  cancelLedgerCost,
  bulkUpdateLedgerCosts,
  checkLedgerCostInvoices,
  getLedgerCostSummary,
  findCostInvoicesUnderOtherAgents,
};
