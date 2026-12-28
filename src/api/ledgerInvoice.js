import api from "./axios";
import { readFileErrors, toRelativeApiPath } from "../utils/ledgerEconomy";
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

export const getLedgerInvoices = async (params = {}) => {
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
    "client_id",
    "invoice_number",
    "payment_status",
    "destination",
    "search",
    "sort_by",
    "sort_order",
    "so_done_status",
    "client_case_invoice_ref",
    "state",
    "fields",
    "issued_by_id",
    "date_sales_invoice_from",
    "date_sales_invoice_to",
    "date_due_from",
    "date_due_to",
    "date_paid_from",
    "date_paid_to",
  ];
  optionalKeys.forEach((key) => {
    const value = params[key];
    if (value != null && String(value).trim() !== "") {
      requestParams[key] = typeof value === "string" ? value.trim() : value;
    }
  });

  const response = await api.get("/api/ledger/invoice", { params: requestParams });
  const data = response.data || response;
  unwrapError(data, "Failed to fetch ledger invoices");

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
    columns: Array.isArray(data.columns) ? data.columns : [],
  };
};

export const getLedgerInvoiceById = async (id) => {
  const result = await getLedgerInvoices({ id });
  if (!result.record) {
    throw new Error("Ledger invoice record not found");
  }
  return result.record;
};

export const createLedgerInvoice = async (payload) => {
  const response = await api.post("/api/ledger/invoice/create", payload);
  const data = response.data || response;
  unwrapError(data, "Failed to create ledger invoice");
  return data;
};

export const updateLedgerInvoice = async (payload) => {
  const response = await api.post("/api/ledger/invoice/update", payload);
  const data = response.data || response;
  unwrapError(data, "Failed to update ledger invoice");
  return data;
};

// Submitted records are never deleted; the backend only allows cancelling them
export const cancelLedgerInvoice = async (id) => {
  const response = await api.post("/api/ledger/invoice/cancel", { id });
  const data = response.data || response;
  unwrapError(data, "Failed to cancel ledger invoice");
  return data;
};

// Files only: attachments are tagged "invoice" by the backend. Resolves to the list of per-file errors (empty = all saved).
export const uploadLedgerInvoiceFiles = async (id, attachments) => {
  const data = await updateLedgerInvoice({ id, attachments });
  return readFileErrors(data);
};

export const deleteLedgerInvoiceFile = async (id, fileId) => {
  await updateLedgerInvoice({ id, attachment_to_delete: [fileId] });
};

// GET <file.download_url> (staff and client links differ, so it is used as given);
// without one, the invoice attachment route. Resolves to { data: Blob, filename }.
export const downloadLedgerInvoiceFileApi = async (file, invoiceId) => {
  const path =
    toRelativeApiPath(file?.download_url) ||
    (invoiceId != null && file?.id != null
      ? `/api/ledger/invoice/${invoiceId}/attachment/${file.id}/download`
      : null);
  if (!path) throw new Error("This file has no download link.");
  const response = await api.get(path, { responseType: "blob" });
  if (response.data instanceof Blob && response.data.type === "application/json") {
    const json = JSON.parse(await response.data.text());
    throw new Error(json?.result?.message || json?.message || "Failed to download file");
  }
  return {
    data: response.data,
    type: response.headers["content-type"] || "application/octet-stream",
    filename: parseContentDispositionFilename(response.headers["content-disposition"]),
  };
};

export const bulkUpdateLedgerInvoices = async ({ ids, values }) => {
  const response = await api.post("/api/ledger/invoice/bulk-update", { ids, values });
  const data = response.data || response;
  unwrapError(data, "Failed to update selected records");
  const payload = data?.result && data.result.updated_count != null ? data.result : data;
  return {
    updated_count: payload.updated_count ?? 0,
    ids: payload.ids ?? ids,
    updated_fields: payload.updated_fields ?? [],
  };
};

// Warns when an invoice number is already booked on another record (the server still refuses duplicates on save)
export const checkLedgerInvoiceNumber = async ({ invoice_number, exclude_id }) => {
  const body = { invoice_number };
  if (exclude_id != null && exclude_id !== "") body.exclude_id = exclude_id;
  const response = await api.post("/api/ledger/invoice/check-number", body);
  const data = response.data || response;
  unwrapError(data, "Failed to check the invoice number");
  const payload = data?.result && data.result.has_duplicates != null ? data.result : data;
  const duplicates = Array.isArray(payload.duplicates) ? payload.duplicates : [];
  return { has_duplicates: Boolean(payload.has_duplicates) || duplicates.length > 0, duplicates };
};

// People who can issue an invoice; resolves to [{ id, name }], optionally filtered by name
export const getLedgerInvoiceIssuers = async ({ q } = {}) => {
  const term = typeof q === "string" ? q.trim() : "";
  const response = await api.post("/api/ledger/invoice/issuers", term ? { q: term } : {});
  const data = response.data || response;
  unwrapError(data, "Failed to load invoice issuers");
  const issuers = data?.result?.issuers ?? data?.issuers;
  return Array.isArray(issuers) ? issuers : [];
};

// Body of POST /api/ledger/invoice/summary: the list filters (empty ones left out) plus the ticked ids.
// The endpoint ignores state, page and sort, so they are never sent; cancelled invoices are always excluded.
const SUMMARY_IGNORED_KEYS = ["state", "page", "page_size", "sort_by", "sort_order"];
export const buildInvoiceSummaryBody = (filters = {}, ids = []) => {
  const body = {};
  Object.entries(filters || {}).forEach(([key, value]) => {
    if (SUMMARY_IGNORED_KEYS.includes(key)) return;
    if (value == null || String(value).trim() === "") return;
    body[key] = typeof value === "string" ? value.trim() : value;
  });
  const idList = Array.isArray(ids) ? ids.filter((id) => id != null && id !== "") : [];
  if (idList.length > 0) body.ids = idList;
  return body;
};

// Totals for all matching invoices (narrowed to the ticked rows when ids are sent), one line per currency
export const getLedgerInvoiceSummary = async ({ filters, ids } = {}) => {
  const response = await api.post("/api/ledger/invoice/summary", buildInvoiceSummaryBody(filters, ids));
  const data = response.data || response;
  unwrapError(data, "Failed to load the invoice totals");
  const payload = data?.result && data.result.by_currency != null ? data.result : data;
  return {
    count: Number(payload.count) || 0,
    by_currency: Array.isArray(payload.by_currency) ? payload.by_currency : [],
    total_usd_amount: Number(payload.total_usd_amount) || 0,
    total_usd_balance: Number(payload.total_usd_balance) || 0,
    total_bank_change_usd: Number(payload.total_bank_change_usd) || 0,
    mixed_currencies: Boolean(payload.mixed_currencies),
  };
};

export default {
  getLedgerInvoiceSummary,
  getLedgerInvoices,
  getLedgerInvoiceIssuers,
  getLedgerInvoiceById,
  createLedgerInvoice,
  updateLedgerInvoice,
  cancelLedgerInvoice,
  uploadLedgerInvoiceFiles,
  deleteLedgerInvoiceFile,
  downloadLedgerInvoiceFileApi,
  bulkUpdateLedgerInvoices,
  checkLedgerInvoiceNumber,
};
