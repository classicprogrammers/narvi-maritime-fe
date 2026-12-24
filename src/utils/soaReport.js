import { formatDateDMY } from "utils/dateFormat";

// Statement of Account (SOA): outstanding sales invoices of one currency, up to a chosen date.
// Built from the Invoice DB rows; no SOA endpoint is involved.

export const SOA_COLUMNS = [
  { key: "client", label: "Client", type: "text" },
  { key: "dateInvoice", label: "Date Invoice", type: "date" },
  { key: "invoiceNumber", label: "Invoice Number", type: "text" },
  { key: "billingRef", label: "Customer Billing Ref.", type: "text" },
  { key: "vesselName", label: "Vessel Name", type: "text" },
  { key: "dateDue", label: "Date Due Customer", type: "date" },
  { key: "amount", label: "Invoice Amount", type: "number" },
  { key: "balance", label: "Account Balance", type: "number" },
  { key: "daysOverdue", label: "Days Overdue", type: "days" },
  { key: "overdueBalance", label: "Overdue Balance", type: "number" },
];

// Company block printed on every SOA (from the client's SOA sample). Client decision: there is ONE bank account
// number, followed by the code of the SOA currency, e.g. "0339059927(SGD)".
export const SOA_ACCOUNT_NUMBER = "0339059927";

export const soaBankDetails = (currency) => {
  const code = clean(currency).toUpperCase();
  return {
    title: "Banking Details",
    lines: ["DBS Bank Ltd", "ASIA Central MBFC Tower 3", "12 Marina Boulevard", "018982 Singapore"],
    extra: [
      "GST Reg. No. 202008258Z",
      `Account number : ${SOA_ACCOUNT_NUMBER}${code ? `(${code})` : ""}`,
      "SWIFT Code/BIG : DBSSSGSG",
    ],
  };
};

const clean = (value) => (value == null || value === false ? "" : String(value).trim());

const nameOf = (value) => {
  if (value == null || value === false || value === "") return "";
  if (Array.isArray(value)) return clean(value[1]);
  if (typeof value === "object") return clean(value.name || value.display_name || value.label);
  return clean(value);
};

const toNumber = (value) => {
  if (value == null || value === false || value === "") return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

// Money is summed in cents so that 0.1 + 0.2 style float drift never reaches the grand total.
const round2 = (value) => Math.round(value * 100) / 100;

export const isIsoDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(clean(value));

/** Whole days from the due date to the as-at date; 0 when not overdue or a date is missing. */
export const daysOverdue = (dueDate, asOfDate) => {
  if (!isIsoDate(dueDate) || !isIsoDate(asOfDate)) return 0;
  const days = Math.floor((Date.parse(`${asOfDate}T00:00:00Z`) - Date.parse(`${dueDate}T00:00:00Z`)) / 86400000);
  return days > 0 ? days : 0;
};

const isCancelled = (row) => row?.is_cancelled === true || clean(row?.state) === "cancelled";

// An invoice marked Paid is never outstanding, even if its balance field was not zeroed.
const isPaid = (row) => clean(row?.payment_status).toLowerCase() === "paid";

// A credit note is an invoice with a negative amount.
const isCreditNote = (row) => toNumber(row?.currency_amount) < 0;

// Unticking "Invoice SOA" keeps an invoice or credit note off the SOA.
const isExcludedFromSoa = (row) => row?.invoice_soa === false || row?.invoice_soa === "false";

// Invoices: unpaid with something still owed. Credit notes: open while the balance is negative (0 once settled);
// their payment status is not used because a balance below zero can read as "paid".
const isOutstanding = (row) => {
  const balance = round2(toNumber(row.invoice_balance));
  if (isCreditNote(row)) return balance < 0;
  return !isPaid(row) && balance > 0;
};

export const invoiceCurrency = (row) => clean(row?.currency_code) || nameOf(row?.currency_id);

/** Sorted, unique currency codes found in the invoice rows. */
export function listSoaCurrencies(rows = []) {
  const set = new Set();
  rows.forEach((row) => {
    const code = invoiceCurrency(row);
    if (code) set.add(code);
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

/**
 * Rows of one SOA: the currency's invoices and credit notes dated on or before `asOfDate` (YYYY-MM-DD) that still
 * carry a balance. Credit notes reduce the totals and are never counted as overdue.
 * Cancelled, fully paid and unticked (Invoice SOA) invoices are left out. Sorted by client, then invoice date, then invoice number.
 */
export function buildSoaRows(invoices = [], { currency, asOfDate } = {}) {
  const wanted = clean(currency);
  return invoices
    .filter((row) => {
      if (isCancelled(row) || isExcludedFromSoa(row)) return false;
      if (wanted && invoiceCurrency(row) !== wanted) return false;
      const invoiceDate = clean(row.date_sales_invoice).slice(0, 10);
      if (isIsoDate(asOfDate) && invoiceDate && invoiceDate > asOfDate) return false;
      return isOutstanding(row);
    })
    .map((row) => {
      const dateDue = clean(row.date_due).slice(0, 10);
      const balance = round2(toNumber(row.invoice_balance));
      const days = isCreditNote(row) ? 0 : daysOverdue(dateDue, asOfDate);
      return {
        id: row.id,
        client: clean(row.client) || nameOf(row.client_id),
        currency: invoiceCurrency(row),
        dateInvoice: clean(row.date_sales_invoice).slice(0, 10),
        invoiceNumber: clean(row.invoice_number),
        // One SO can have several billing refs: the invoice's own text overrides the SO ref
        billingRef: clean(row.customer_billing_remarks) || clean(row.client_case_invoice_ref),
        vesselName: clean(row.vessel_name) || nameOf(row.vessel_id),
        dateDue,
        amount: round2(toNumber(row.currency_amount)),
        balance,
        daysOverdue: days,
        overdueBalance: days > 0 ? balance : 0,
      };
    })
    .sort(
      (a, b) =>
        a.client.localeCompare(b.client) ||
        a.dateInvoice.localeCompare(b.dateInvoice) ||
        a.invoiceNumber.localeCompare(b.invoiceNumber)
    );
}

export function soaGrandTotal(rows = []) {
  return {
    amount: round2(rows.reduce((sum, row) => sum + row.amount, 0)),
    balance: round2(rows.reduce((sum, row) => sum + row.balance, 0)),
    overdueBalance: round2(rows.reduce((sum, row) => sum + (row.overdueBalance || 0), 0)),
  };
}

export const formatSoaMoney = (value) =>
  Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const cellText = (row, column) => {
  const value = row[column.key];
  if (column.type === "number") return formatSoaMoney(value || 0);
  if (column.type === "days") return value > 0 ? String(value) : "-";
  if (column.type === "date") return value ? formatDateDMY(value) : "-";
  return value || "-";
};

/** Printable table (PDF and Excel share it): header labels, body rows and the grand total row. */
export function buildSoaTable(rows = []) {
  const total = soaGrandTotal(rows);
  const head = SOA_COLUMNS.map((column) => column.label);
  const body = rows.map((row) => SOA_COLUMNS.map((column) => cellText(row, column)));
  const totalRow = SOA_COLUMNS.map((column) => {
    if (column.key === "client") return "Grand Total";
    if (column.key === "amount") return formatSoaMoney(total.amount);
    if (column.key === "balance") return formatSoaMoney(total.balance);
    if (column.key === "overdueBalance") return formatSoaMoney(total.overdueBalance);
    return "";
  });
  return { head, body, totalRow, total };
}

export function soaFilenameBase({ currency, asOfDate, clientName } = {}) {
  const safe = (text) => clean(text).replace(/[^\w.-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return ["SOA", safe(clientName), safe(currency), isIsoDate(asOfDate) ? asOfDate : ""].filter(Boolean).join("-");
}
