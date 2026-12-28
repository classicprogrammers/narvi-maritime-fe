// List columns (same order as the forms) and table-view entry columns.
// key: record field shown. sortKey: backend sort_by value (omit = not sortable).
// type: text | longtext | number | date | badge | roe | due | bool | link | invoiceLink
// covers: form state keys this column represents (used by the parity test).

// Agent invoice file of a cost (the cell uploads / downloads it). The server sends this column after Invoice Number.
export const COST_FILE_COLUMN = { key: "invoice_file", label: "Invoice File", type: "file", minW: "200px" };

export const COST_COLUMNS = [
  { key: "so_number", label: "SO Number", sortKey: "so_number", type: "text", minW: "120px", covers: ["sale_order_id"] },
  { key: "so_create_date", label: "SO Create Date", sortKey: "so_create_date", type: "date", minW: "120px" },
  { key: "so_done_status", label: "SO Status", sortKey: "so_done_status", type: "badge", minW: "130px", covers: ["so_status", "so_status_label", "so_done_status_label"] },
  { key: "client_case_invoice_ref", label: "Client Case / Invoice Ref", type: "longtext", minW: "170px" },
  { key: "agent_label", label: "Agent", sortKey: "agent", type: "text", minW: "320px", covers: ["agent_id", "agent_detail"] },
  // Agent of the shipping order; flagged when it differs from the cost agent (so_agent_mismatch)
  { key: "so_agent", label: "SO Agent", type: "text", minW: "200px", covers: ["so_agent_id", "so_agent_mismatch"] },
  { key: "client", label: "Client", sortKey: "client", type: "text", minW: "260px" },
  { key: "vessel_name", label: "Vessel", sortKey: "vessel_name", type: "text", minW: "220px" },
  { key: "destination", label: "Destination", sortKey: "destination", type: "text", minW: "160px", covers: ["destination_type", "destination_type_label", "destination_name", "destination_country"] },
  { key: "biz_category", label: "Biz Category", sortKey: "biz_category", type: "text", minW: "120px" },
  { key: "currency_code", label: "Currency", sortKey: "currency_code", type: "text", minW: "90px", covers: ["currency_id"] },
  { key: "currency_amount", label: "Amount", sortKey: "currency_amount", type: "number", minW: "120px" },
  { key: "roe_invoice_date", label: "ROE", sortKey: "roe_invoice_date", type: "roe", minW: "110px", covers: ["roe_manual", "roe_date"] },
  { key: "usd_cost", label: "USD Cost", sortKey: "usd_cost", type: "number", minW: "110px" },
  { key: "gst_in_amount", label: "GST In Amount", type: "number", minW: "110px" },
  { key: "invoice_number", label: "Invoice Number", sortKey: "invoices", type: "text", minW: "140px", covers: ["invoices"] },
  { key: "issued_by", label: "Issued By", sortKey: "issued_by", type: "text", minW: "150px", covers: ["issued_by_id"] },
  COST_FILE_COLUMN,
  { key: "internal_remarks", label: "Internal Remarks", type: "longtext", minW: "200px" },
  { key: "date_agent_invoice", label: "Invoice Date", sortKey: "date_agent_invoice", type: "date", minW: "110px" },
  { key: "date_due_agent", label: "Due", sortKey: "date_due_agent", type: "due", minW: "110px", covers: ["date_due_manual"] },
  { key: "date_agent_paid", label: "Paid", sortKey: "date_agent_paid", type: "date", minW: "110px", covers: ["agent_paid_pending"] },
  { key: "invoice_link", label: "Invoice Link", type: "invoiceLink", minW: "90px" },
];

// Order and labels come from the server `columns` array ([{ key, label }], already in the client's order).
// Local entries supply sortKey / type / minW; unknown keys render as plain text.
// With no server columns the local list is used as is.
export const mergeServerColumns = (serverColumns, localColumns) => {
  if (!Array.isArray(serverColumns) || serverColumns.length === 0) return localColumns;
  const local = new Map(localColumns.map((col) => [col.key, col]));
  const seen = new Set();
  const merged = [];
  serverColumns.forEach((col) => {
    const key = col?.key == null ? "" : String(col.key);
    if (!key || seen.has(key)) return;
    seen.add(key);
    const base = local.get(key) || { type: "text", minW: "140px" };
    merged.push({ ...base, key, label: col.label || base.label || key });
  });
  return merged.length ? merged : localColumns;
};

// Keep client-requested columns visible when the server `columns` array leaves them out.
// Each goes after the closest column that precedes it in the local list (first when there is none).
export const withRequiredColumns = (columns, localColumns, requiredKeys) => {
  const result = [...columns];
  requiredKeys.forEach((key) => {
    const index = localColumns.findIndex((col) => col.key === key);
    if (index === -1 || result.some((col) => col.key === key)) return;
    const before = localColumns.slice(0, index).map((col) => col.key).reverse();
    const anchor = before.find((k) => result.some((col) => col.key === k));
    const at = anchor ? result.findIndex((col) => col.key === anchor) + 1 : 0;
    result.splice(at, 0, localColumns[index]);
  });
  return result;
};

// Put column `key` straight after the first of `afterKeys` present, wherever the server sent it.
// Unchanged when the column or every anchor is missing.
export const placeColumnAfter = (columns, key, afterKeys) => {
  const moved = columns.find((col) => col.key === key);
  const rest = columns.filter((col) => col.key !== key);
  const at = rest.findIndex((col) => afterKeys.includes(col.key));
  if (!moved || at === -1) return columns;
  return [...rest.slice(0, at + 1), moved, ...rest.slice(at + 1)];
};

// Put the columns named in `keys` last, in that order; missing ones are skipped
export const moveColumnsToEnd = (columns, keys) => [
  ...columns.filter((col) => !keys.includes(col.key)),
  ...keys.map((key) => columns.find((col) => col.key === key)).filter(Boolean),
];

// Cost DB list order requested by the client. Columns the server sends that are not listed here keep their relative
// order and go after "Invoice File". SO Agent and the second "SO Created" column are not shown.
export const COST_LIST_ORDER = [
  "so_number",
  "invoice_number",
  "invoices",
  "currency_code",
  "currency_amount",
  "gst_in_amount",
  "roe_invoice_date",
  "usd_cost",
  "date_agent_invoice",
  "date_due_agent",
  "date_agent_paid",
  "internal_remarks",
  "agent_label",
  "agent",
  "client",
  "vessel_name",
  "destination",
  "destination_type",
  "destination_type_label",
  "so_done_status",
  "biz_category",
  "so_create_date",
  "invoice_file",
  "issued_by",
];

const COST_LIST_HIDDEN = ["so_agent", "so_agent_id", "so_agent_mismatch", "so_created"];

export const arrangeCostColumns = (columns) => {
  const visible = (Array.isArray(columns) ? columns : []).filter(
    (col) => !COST_LIST_HIDDEN.includes(col.key) && !/^so created$/i.test(String(col.label || "").trim())
  );
  const rank = (col) => {
    // Destination Type comes only from the server `columns`, so it is also recognised by its heading
    const key = /^destination type$/i.test(String(col.label || "").trim()) ? "destination_type" : col.key;
    const index = COST_LIST_ORDER.indexOf(key);
    return index === -1 ? COST_LIST_ORDER.length : index;
  };
  // Array.prototype.sort is stable: unlisted columns keep the order they came in
  return [...visible].sort((a, b) => rank(a) - rank(b));
};

// Cost DB column view only: the client's short headings and narrow widths. ROE is left out of the table (it stays
// in the record view, which uses arrangeCostColumns).
const COST_LIST_COMPACT = {
  so_number: { label: "SO", minW: "90px" },
  invoice_number: { label: "Invoice Nos", minW: "110px" },
  invoices: { label: "Invoice Nos", minW: "110px" },
  currency_code: { label: "CUR", minW: "60px" },
  currency_amount: { label: "Amount", minW: "90px" },
  gst_in_amount: { label: "GST", minW: "70px" },
  usd_cost: { label: "USD Cost", minW: "90px" },
  internal_remarks: { label: "Internal Remarks", minW: "140px" },
  date_agent_invoice: { label: "Date Agent Inv", minW: "100px" },
  date_due_agent: { label: "Date Due Agent", minW: "100px" },
  date_agent_paid: { label: "Date Paid Agent", minW: "100px" },
  client: { label: "Client", minW: "140px" },
  vessel_name: { label: "Vessel Name", minW: "120px" },
  destination: { label: "Destination", minW: "110px" },
  so_done_status: { label: "SO Status", minW: "100px" },
  biz_category: { label: "Biz Category", minW: "100px" },
  so_create_date: { label: "SO Create Date", minW: "100px" },
  agent_label: { label: "Agent", minW: "150px" },
  agent: { label: "Agent", minW: "150px" },
  invoice_file: { label: "Invoice File", minW: "140px" },
  issued_by: { minW: "110px" },
};

const toCompactColumns = (columns, roeKey, compact) =>
  columns
    .filter((col) => col.key !== roeKey)
    .map((col) => ({ ...col, minW: "110px", ...compact[col.key] }));

export const toCostListColumns = (columns) => toCompactColumns(columns, "roe_invoice_date", COST_LIST_COMPACT);

export const INVOICE_COLUMNS = [
  { key: "so_number", label: "SO Number", sortKey: "so_number", type: "text", minW: "120px", covers: ["sale_order_id"] },
  { key: "so_create_date", label: "SO Date Created", sortKey: "so_create_date", type: "date", minW: "120px" },
  { key: "so_done_status", label: "SO Status", sortKey: "so_done_status", type: "badge", minW: "130px", covers: ["so_status", "so_status_label", "so_done_status_label"] },
  { key: "client_case_invoice_ref", label: "Client Case / Invoice Ref", type: "longtext", minW: "170px" },
  { key: "client", label: "Client", sortKey: "client", type: "text", minW: "260px", covers: ["client_id"] },
  { key: "vessel_name", label: "Vessel", sortKey: "vessel_name", type: "text", minW: "220px" },
  { key: "destination", label: "Destination", sortKey: "destination", type: "text", minW: "160px", covers: ["destination_type", "destination_type_label", "destination_name", "destination_country"] },
  { key: "biz_category", label: "Biz Category", sortKey: "biz_category", type: "text", minW: "120px", covers: ["biz_category_label"] },
  { key: "invoice_number", label: "Invoice Number", sortKey: "invoice_number", type: "text", minW: "130px" },
  { key: "issued_by", label: "Issued By", type: "text", minW: "150px", covers: ["issued_by_id"] },
  { key: "currency_code", label: "Currency", sortKey: "currency_code", type: "text", minW: "90px", covers: ["currency_id"] },
  { key: "currency_amount", label: "Amount", sortKey: "currency_amount", type: "number", minW: "120px" },
  { key: "roe", label: "ROE", sortKey: "roe", type: "roe", minW: "110px", covers: ["roe_manual", "roe_date"] },
  { key: "usd_amount", label: "USD Amount", sortKey: "usd_amount", type: "number", minW: "110px" },
  { key: "date_sales_invoice", label: "Invoice Date", sortKey: "date_sales_invoice", type: "date", minW: "110px" },
  { key: "date_due", label: "Due", sortKey: "date_due", type: "due", minW: "110px", covers: ["date_due_manual"] },
  { key: "date_paid", label: "Paid", sortKey: "date_paid", type: "date", minW: "110px" },
  { key: "client_amount_paid", label: "Client Amount Paid", sortKey: "client_amount_paid", type: "number", minW: "130px" },
  { key: "invoice_balance", label: "Invoice Balance", sortKey: "invoice_balance", type: "number", minW: "120px" },
  { key: "invoice_balance_usd", label: "Invoice Balance USD", type: "number", minW: "130px" },
  { key: "payment_status", label: "Payment Status", sortKey: "payment_status", type: "badge", minW: "110px", covers: ["payment_status_label"] },
  { key: "bank_change_usd", label: "Bank Charges USD", type: "number", minW: "120px" },
  { key: "gst_output_tax", label: "GST Output Tax", type: "text", minW: "110px" },
  { key: "gst_out_amount", label: "GST Out Amount", type: "number", minW: "120px" },
  { key: "invoice_soa", label: "Invoice SOA", type: "bool", minW: "100px" },
  { key: "customer_billing_remarks", label: "Customer Billing Remarks", type: "longtext", minW: "180px" },
  { key: "payment_remark", label: "Payment Remark", type: "longtext", minW: "160px" },
  { key: "so_remark", label: "SO Remark", type: "longtext", minW: "160px" },
  { key: "internal_remarks", label: "Internal Remarks", type: "longtext", minW: "200px" },
];

// Invoice DB column view only: same treatment as Cost DB, in the server's column order.
const INVOICE_LIST_COMPACT = {
  so_number: { label: "SO", minW: "90px" },
  so_create_date: { label: "SO Create Date", minW: "100px" },
  so_done_status: { label: "SO Status", minW: "100px" },
  client_case_invoice_ref: { label: "Client Ref", minW: "110px" },
  client: { label: "Client", minW: "140px" },
  vessel_name: { label: "Vessel Name", minW: "120px" },
  destination: { label: "Destination", minW: "110px" },
  biz_category: { label: "Biz Category", minW: "100px" },
  invoice_number: { label: "Invoice Nos", minW: "110px" },
  issued_by: { label: "Issued By", minW: "110px" },
  currency_code: { label: "CUR", minW: "60px" },
  currency_amount: { label: "Amount", minW: "90px" },
  usd_amount: { label: "USD Amount", minW: "90px" },
  date_sales_invoice: { label: "Date Sales Inv", minW: "100px" },
  date_due: { label: "Date Due", minW: "100px" },
  date_paid: { label: "Date Paid", minW: "100px" },
  client_amount_paid: { label: "Amt Paid", minW: "90px" },
  invoice_balance: { label: "Balance", minW: "90px" },
  invoice_balance_usd: { label: "Balance USD", minW: "90px" },
  payment_status: { label: "Pay Status", minW: "90px" },
  bank_change_usd: { label: "Bank Charges", minW: "110px" },
  gst_output_tax: { label: "GST Tax", minW: "80px" },
  gst_out_amount: { label: "GST", minW: "70px" },
  invoice_soa: { label: "SOA", minW: "60px" },
  customer_billing_remarks: { label: "Billing Remarks", minW: "140px" },
  payment_remark: { label: "Payment Remark", minW: "120px" },
  so_remark: { label: "SO Remark", minW: "120px" },
  internal_remarks: { label: "Internal Remarks", minW: "140px" },
};

export const toInvoiceListColumns = (columns) => toCompactColumns(columns, "roe", INVOICE_LIST_COMPACT);

// Table-view entry columns = writable fields, in form order.
// type: so | agent | currency | number | roe | date | due | textarea | select | text | gst | bool
// derived: muted read-only columns filled after pick or save
export const COST_TABLE_ENTRY_COLUMNS = [
  { key: "sale_order_id", label: "SO Number", type: "so", minW: "200px" },
  { key: "so_done_status", label: "SO Status", derived: true, minW: "120px" },
  { key: "client_case_invoice_ref", label: "Client Case / Invoice Ref", derived: true, minW: "160px" },
  { key: "agent_id", label: "Agent", type: "agent", minW: "420px", required: true },
  { key: "biz_category", label: "Biz Category", type: "select", minW: "130px" },
  { key: "currency_id", label: "Currency", type: "currency", minW: "110px" },
  { key: "currency_amount", label: "Currency Amount", type: "number", minW: "120px", required: true },
  { key: "roe_invoice_date", label: "Rate of Exchange on Invoice Date", type: "roe", minW: "230px" },
  { key: "gst_in_amount", label: "GST in Amount", type: "number", minW: "110px" },
  { key: "invoices", label: "Invoice Number", type: "text", minW: "140px" },
  { key: "issued_by_id", label: "Issued By", type: "issuer", minW: "200px" },
  { key: "internal_remarks", label: "Internal Remarks", type: "textarea", minW: "220px" },
  { key: "date_agent_invoice", label: "Date Agent Invoice", type: "date", minW: "140px" },
  { key: "date_due_agent", label: "Date Due Agent", type: "due", minW: "140px" },
  { key: "date_agent_paid", label: "Date Agent Paid", type: "date", minW: "240px" },
  { key: "invoice_link", label: "Invoice Link", type: "text", minW: "160px" },
];

export const INVOICE_TABLE_ENTRY_COLUMNS = [
  { key: "sale_order_id", label: "SO Number", type: "so", minW: "200px", required: true },
  { key: "so_done_status", label: "SO Status", derived: true, minW: "120px" },
  { key: "client_case_invoice_ref", label: "Client Case / Invoice Ref", derived: true, minW: "160px" },
  { key: "invoice_number", label: "Invoice Number", type: "text", minW: "140px" },
  { key: "date_sales_invoice", label: "Date Sales Invoice", type: "date", minW: "140px" },
  { key: "currency_id", label: "Currency", type: "currency", minW: "110px" },
  { key: "currency_amount", label: "Currency Amount", type: "number", minW: "120px", required: true },
  { key: "roe", label: "ROE", type: "roe", minW: "130px" },
  { key: "date_due", label: "Date Due", type: "due", minW: "140px" },
  { key: "date_paid", label: "Date Paid", type: "date", minW: "140px" },
  { key: "client_amount_paid", label: "Client Amount Paid", type: "number", minW: "130px" },
  { key: "bank_change_usd", label: "Bank Charges USD", type: "number", minW: "120px" },
  { key: "gst_output_tax", label: "GST Output Tax", type: "gst", minW: "130px" },
  { key: "gst_out_amount", label: "GST Out Amount", type: "number", minW: "120px" },
  { key: "invoice_soa", label: "Invoice SOA", type: "bool", minW: "100px" },
  { key: "customer_billing_remarks", label: "Customer Billing Remarks", type: "textarea", minW: "180px" },
  { key: "payment_remark", label: "Payment Remark", type: "textarea", minW: "160px" },
  { key: "so_remark", label: "SO Remark", type: "textarea", minW: "160px" },
  { key: "internal_remarks", label: "Internal Remarks", type: "textarea", minW: "220px" },
];

// Edit-table columns: the entry columns with SO Number / Invoice Number read-only (still editable in Form view),
// plus read-only derived columns shown from the saved record.
const READ_ONLY_KEYS = { cost: ["sale_order_id", "invoices"], invoice: ["sale_order_id", "invoice_number"] };

const toEditColumns = (entryColumns, readOnlyKeys, extrasAfter) =>
  entryColumns.flatMap((col) => {
    const base = readOnlyKeys.includes(col.key) ? { ...col, derived: true, required: undefined } : col;
    return [base, ...(extrasAfter[col.key] || [])];
  });

export const COST_TABLE_EDIT_COLUMNS = toEditColumns(COST_TABLE_ENTRY_COLUMNS, READ_ONLY_KEYS.cost, {
  client_case_invoice_ref: [
    { key: "client", label: "Client", derived: true, minW: "160px" },
    { key: "vessel_name", label: "Vessel", derived: true, minW: "140px" },
  ],
  roe_invoice_date: [{ key: "usd_cost", label: "USD Cost", derived: true, money: true, minW: "110px" }],
  invoices: [{ ...COST_FILE_COLUMN, derived: true }],
});

export const INVOICE_TABLE_EDIT_COLUMNS = toEditColumns(INVOICE_TABLE_ENTRY_COLUMNS, READ_ONLY_KEYS.invoice, {
  client_case_invoice_ref: [
    { key: "client", label: "Client", derived: true, minW: "160px" },
    { key: "vessel_name", label: "Vessel Name", derived: true, minW: "140px" },
  ],
  invoice_number: [{ key: "issued_by_id", label: "Issued By", type: "issuer", minW: "200px" }],
  roe: [{ key: "usd_amount", label: "USD Amount", derived: true, money: true, minW: "110px" }],
  client_amount_paid: [{ key: "invoice_balance", label: "Invoice Balance", derived: true, money: true, minW: "120px" }],
  bank_change_usd: [{ key: "payment_status", label: "Payment Status", derived: true, minW: "110px" }],
});
