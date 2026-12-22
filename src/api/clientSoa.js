import api from "./axios";
import { getApiEndpoint } from "../config/api";

const text = (value) => (value == null || value === false ? "" : String(value).trim());

const toNum = (value) => {
  const n = Number(value);
  return value == null || value === "" || value === false || !Number.isFinite(n) ? 0 : n;
};

// Copies only the documented SOA fields. The portal client is attached by the axios interceptor.
export function normalizeClientSoa(data) {
  const payload = data?.result && typeof data.result === "object" && !Array.isArray(data.result) ? data.result : data || {};
  return {
    asAtDate: text(payload.as_at_date),
    count: toNum(payload.count),
    totalCount: toNum(payload.total_count ?? payload.count),
    truncated: payload.truncated === true,
    balanceBasis: text(payload.balance_basis),
    balanceNote: text(payload.balance_note),
    invoices: (Array.isArray(payload.data) ? payload.data : []).map((row) => ({
      id: row?.id ?? null,
      clientId: row?.client_id ?? null,
      invoiceDate: text(row?.invoice_date).slice(0, 10),
      invoiceNumber: text(row?.invoice_number),
      billingRef: text(row?.client_case_invoice_ref),
      vessel: text(row?.vessel),
      dueDate: text(row?.due_date).slice(0, 10),
      currency: text(row?.currency),
      invoiceAmount: toNum(row?.invoice_amount),
      balance: toNum(row?.balance),
      daysOverdue: toNum(row?.days_overdue),
      isCreditNote: row?.is_credit_note === true,
    })),
    totals: (Array.isArray(payload.totals) ? payload.totals : []).map((row) => ({
      currency: text(row?.currency),
      invoiceCount: toNum(row?.invoice_count),
      creditNoteCount: toNum(row?.credit_note_count),
      invoiceAmount: toNum(row?.invoice_amount),
      balance: toNum(row?.balance),
      overdueBalance: toNum(row?.overdue_balance),
    })),
  };
}

// GET /api/client/soa: date (YYYY-MM-DD, as-at), optional currency
export async function getClientSoa(params = {}) {
  const requestParams = {};
  ["date", "currency"].forEach((key) => {
    const value = params[key];
    if (value != null && String(value).trim() !== "") requestParams[key] = String(value).trim();
  });
  const response = await api.get(getApiEndpoint("CLIENT_SOA"), { params: requestParams });
  const data = response?.data || response;
  const failure = data?.result?.status === "error" ? data.result : data?.status === "error" ? data : null;
  if (failure) throw new Error(failure.message || "Failed to load the statement of account.");
  return normalizeClientSoa(data);
}

const clientSoaApi = { getClientSoa, normalizeClientSoa };

export default clientSoaApi;
