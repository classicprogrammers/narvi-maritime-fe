import {
  buildDateRangeParams,
  isValidIsoDate,
  sanitizeDateRanges,
} from "utils/ledgerListQuery";

// Local copies of getLocalTodayIso/normalizeToIsoDate from components/forms/DmyDateInput.jsx.
// They must stay in sync with that file (Jest cannot import that component).
const getLocalTodayIso = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
};

const normalizeToIsoDate = (value) => {
  if (value == null || value === false) return "";
  const text = String(value).trim();
  const dmy = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  return text;
};

// Same Enter behaviour as the Remarks textarea in the client edit modal (CustomerTable.js):
// Enter numbers the current line ("1. text") and starts a new line; Shift+Enter is a plain newline.
// Returns { value, cursor } for the new text, or null when Enter should be left alone.
export const applyNumberedListEnter = (text, cursor) => {
  const value = String(text ?? "");
  const pos = Number.isInteger(cursor) ? cursor : value.length;
  const before = value.substring(0, pos);
  const after = value.substring(pos);
  const lastNewline = before.lastIndexOf("\n");
  const currentLine = before.substring(lastNewline + 1);

  if (!currentLine.trim()) {
    return { value: `${before}\n${after}`, cursor: pos + 1 };
  }

  let maxNumber = 0;
  value.split("\n").forEach((line) => {
    const match = line.trim().match(/^(\d+)\.\s/);
    if (match) maxNumber = Math.max(maxNumber, parseInt(match[1], 10));
  });

  const trimmed = currentLine.trim();
  let newLine = currentLine;
  if (!/^\d+\.\s/.test(trimmed)) {
    const indent = currentLine.match(/^\s*/)?.[0] || "";
    newLine = `${indent}${maxNumber + 1}. ${trimmed}`;
  }
  const linesBefore = lastNewline >= 0 ? before.substring(0, lastNewline + 1) : "";
  const newValue = `${linesBefore}${newLine}\n${after}`;
  return { value: newValue, cursor: linesBefore.length + newLine.length + 1 };
};

export const SALES_DATE_FILTER_FIELDS = [
  { key: "entry_date", label: "Entry date" },
  { key: "follow_up_date", label: "Follow-up date" },
];

export const SALES_SORT_KEYS = ["entry_date", "follow_up_date", "client", "created_by", "id"];

export const DEFAULT_SALES_SORT = { sortBy: "entry_date", sortOrder: "desc" };

export const DEFAULT_SALES_PAGE_SIZE = 50;

export const SALES_CATEGORIES = [
  { value: "sales", label: "Sales" },
  { value: "quotation", label: "Quotation" },
  { value: "soa", label: "SOA" },
];
export const DEFAULT_SALES_CATEGORY = "sales";
export const isSalesCategory = (value) => SALES_CATEGORIES.some((c) => c.value === value);
export const getSalesCategoryLabel = (value) =>
  SALES_CATEGORIES.find((c) => c.value === value)?.label || "-";

const CONVERTED_FILTER_VALUES = ["true", "false"];

const trimText = (value) => String(value ?? "").trim();

// Optional list filters: category, vessel_id, so_number, converted (only valid, non-empty ones)
const buildExtraListParams = (state = {}) => {
  const params = {};
  if (isSalesCategory(state.category)) params.category = state.category;
  const vesselId = trimText(state.vesselId);
  if (vesselId) params.vessel_id = vesselId;
  const soNumber = trimText(state.soNumber);
  if (soNumber) params.so_number = soNumber;
  if (CONVERTED_FILTER_VALUES.includes(String(state.converted))) {
    params.converted = String(state.converted);
  }
  return params;
};

export const countActiveSalesExtraFilters = (state = {}) =>
  Object.keys(buildExtraListParams(state)).length;

// Quotation statistics: conversion_rate may arrive as a ratio (0-1) or a percent; show a percent
export const formatConversionRate = (rate) => {
  const n = Number(rate);
  if (!Number.isFinite(n)) return "-";
  const percent = n <= 1 ? n * 100 : n;
  return `${Math.round(percent * 10) / 10}%`;
};

export const buildSalesStatsParams = (state = {}) => {
  const params = {};
  const clientId = trimText(state.clientId);
  if (clientId) params.client_id = clientId;
  const vesselId = trimText(state.vesselId);
  if (vesselId) params.vessel_id = vesselId;
  if (isSalesCategory(state.category)) params.category = state.category;
  const from = trimText(state.dateFrom);
  const to = trimText(state.dateTo);
  if (from && isValidIsoDate(from)) params.entry_date_from = from;
  if (to && isValidIsoDate(to)) params.entry_date_to = to;
  return params;
};

// "2026-11-18" or "2026-11-18T10:00:00" -> "18/11/2026"; anything else -> ""
export const formatIsoToDdMmYy = (iso) => {
  if (iso == null || iso === false) return "";
  const date = String(iso).trim().slice(0, 10);
  if (!isValidIsoDate(date)) return "";
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
};

// state: { page, pageSize, search, dateRanges, sort: { sortBy, sortOrder } }
export const buildSalesListParams = (state = {}) => {
  const sortBy = SALES_SORT_KEYS.includes(state.sort?.sortBy)
    ? state.sort.sortBy
    : DEFAULT_SALES_SORT.sortBy;
  const sortOrder = state.sort?.sortOrder === "asc" ? "asc" : state.sort?.sortOrder === "desc"
    ? "desc"
    : DEFAULT_SALES_SORT.sortOrder;
  const page = Number(state.page);
  const pageSize = Number(state.pageSize);
  const params = {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    page_size: Number.isInteger(pageSize) && pageSize > 0 ? pageSize : DEFAULT_SALES_PAGE_SIZE,
    sort_by: sortBy,
    sort_order: sortOrder,
  };
  const search = String(state.search ?? "").trim();
  if (search) params.search = search;
  return {
    ...params,
    ...buildExtraListParams(state),
    ...buildDateRangeParams(state.dateRanges, SALES_DATE_FILTER_FIELDS),
  };
};

// form: { client_id, remarks, entry_date, follow_up_date }. Returns { <field>: message }; empty when valid.
export const validateSalesNoteForm = (form = {}, mode = "create") => {
  const errors = {};
  if (mode !== "edit" && mode !== "update") {
    const clientId = form.client_id;
    if (clientId == null || clientId === "" || clientId === false) {
      errors.client_id = "Client is required";
    }
  }

  const entry = normalizeToIsoDate(form.entry_date);
  if (entry) {
    if (!isValidIsoDate(entry)) errors.entry_date = "Entry date is not a valid date";
  } else if (mode === "edit" || mode === "update") {
    errors.entry_date = "Entry date is required";
  }

  const followUp = normalizeToIsoDate(form.follow_up_date);
  if (followUp && !isValidIsoDate(followUp)) {
    errors.follow_up_date = "Follow-up date is not a valid date";
  }
  // The backend needs remarks or quotation text (only enforced when the form has the quotation field)
  if (
    form.quotation_text !== undefined &&
    !trimText(form.remarks) &&
    !trimText(form.quotation_text)
  ) {
    errors.remarks = "Enter remarks or the quotation text";
  }
  return errors;
};

// New fields are sent only when the form has them. so_number "" clears the SO link;
// vessel_id null clears the vessel. Create leaves empty values out.
const buildQuotationFields = (form, { forUpdate }) => {
  const out = {};
  if (form.category !== undefined && isSalesCategory(form.category)) out.category = form.category;
  if (form.vessel_id !== undefined) {
    const vessel = trimText(form.vessel_id);
    if (vessel) out.vessel_id = Number(vessel);
    else if (forUpdate) out.vessel_id = null;
  }
  if (form.quotation_text !== undefined) {
    const quotation = trimText(form.quotation_text);
    if (quotation || forUpdate) out.quotation_text = quotation;
  }
  ["so_number", "si_number", "di_number"].forEach((key) => {
    if (form[key] === undefined) return;
    const value = trimText(form[key]);
    if (value || forUpdate) out[key] = value;
  });
  return out;
};

export const buildSalesNoteCreatePayload = (form = {}) => {
  const payload = {
    client_id: Number(form.client_id),
    remarks: String(form.remarks ?? "").trim(),
    entry_date: normalizeToIsoDate(form.entry_date) || getLocalTodayIso(),
  };
  const followUp = normalizeToIsoDate(form.follow_up_date);
  if (followUp) payload.follow_up_date = followUp;
  const todoRemarks = String(form.todo_remarks ?? "").trim();
  if (todoRemarks) payload.todo_remarks = todoRemarks;
  return { ...payload, ...buildQuotationFields(form, { forUpdate: false }) };
};

// Empty todo_remarks is sent as null: the backend clears it
export const buildSalesNoteUpdatePayload = (form = {}) => ({
  id: form.id,
  remarks: String(form.remarks ?? "").trim(),
  entry_date: normalizeToIsoDate(form.entry_date),
  follow_up_date: normalizeToIsoDate(form.follow_up_date) || null,
  todo_remarks: String(form.todo_remarks ?? "").trim() || null,
  ...buildQuotationFields(form, { forUpdate: true }),
});

// Restore persisted list state; invalid pieces fall back to defaults
export const sanitizeSalesListState = (raw) => {
  const src = raw && typeof raw === "object" ? raw : {};
  const page = Number(src.page);
  const pageSize = Number(src.pageSize);
  const sortBy = SALES_SORT_KEYS.includes(src.sort?.sortBy)
    ? src.sort.sortBy
    : DEFAULT_SALES_SORT.sortBy;
  const sortOrder = ["asc", "desc"].includes(src.sort?.sortOrder)
    ? src.sort.sortOrder
    : DEFAULT_SALES_SORT.sortOrder;
  return {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: Number.isInteger(pageSize) && pageSize > 0 ? pageSize : DEFAULT_SALES_PAGE_SIZE,
    search: typeof src.search === "string" ? src.search : "",
    dateRanges: sanitizeDateRanges(src.dateRanges, SALES_DATE_FILTER_FIELDS),
    sort: { sortBy, sortOrder },
    ...(isSalesCategory(src.category) ? { category: src.category } : {}),
    ...(trimText(src.vesselId) ? { vesselId: trimText(src.vesselId) } : {}),
    ...(trimText(src.soNumber) ? { soNumber: trimText(src.soNumber) } : {}),
    ...(CONVERTED_FILTER_VALUES.includes(String(src.converted))
      ? { converted: String(src.converted) }
      : {}),
  };
};
