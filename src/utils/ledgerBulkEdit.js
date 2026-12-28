export const BULK_MAX_IDS = 500;

export const BULK_FORBIDDEN_KEYS = ["sale_order_id", "so_number", "invoices", "invoice_number"];

// type: select | agent | currency | number | date | text | textarea | flag
// flag: no value of its own, ticking it sends true. requires: field that must be ticked and filled with it.
// replaces: keys never sent together with the flag.
// auto: field can be set back to automatic (number -> null, date -> false)
export const COST_BULK_FIELDS = [
  {
    key: "biz_category",
    label: "Biz Category",
    type: "select",
    options: [
      { value: "Shipspares", label: "Shipspares" },
      { value: "bunker", label: "Bunker" },
      { value: "others", label: "Others" },
      { value: "innospec", label: "Innospec" },
    ],
  },
  { key: "agent_id", label: "Agent", type: "agent" },
  { key: "currency_id", label: "Currency", type: "currency" },
  { key: "roe_invoice_date", label: "ROE on Invoice Date", type: "number", auto: true },
  { key: "gst_in_amount", label: "GST In Amount", type: "number" },
  { key: "internal_remarks", label: "Internal Remarks", type: "textarea" },
  { key: "date_agent_invoice", label: "Agent Invoice Date", type: "date" },
  { key: "date_due_agent", label: "Due Date", type: "date", auto: true },
  { key: "date_agent_paid", label: "Agent Paid Date", type: "date" },
  // The server does not reset the flag when only the date changes: set both together
  {
    key: "agent_paid_pending",
    label: "Agent Paid: pending approval",
    type: "select",
    boolean: true,
    options: [
      { value: "true", label: "Pending approval (blue)" },
      { value: "false", label: "Processed" },
    ],
  },
];

export const INVOICE_BULK_FIELDS = [
  { key: "currency_id", label: "Currency", type: "currency" },
  { key: "roe", label: "ROE", type: "number", auto: true },
  { key: "date_sales_invoice", label: "Sales Invoice Date", type: "date" },
  { key: "date_due", label: "Due Date", type: "date", auto: true },
  { key: "date_paid", label: "Paid Date", type: "date" },
  // The server sets Client Amount Paid to each line's full invoice amount
  {
    key: "pay_balance",
    label: "Amount Paid = Invoice Balance (pay in full)",
    type: "flag",
    requires: "date_paid",
    replaces: ["client_amount_paid"],
  },
  { key: "gst_output_tax", label: "GST Output Tax %", type: "number" },
  { key: "invoice_soa", label: "Invoice SOA", type: "text" },
  { key: "customer_billing_remarks", label: "Customer Billing Remarks", type: "textarea" },
  { key: "payment_remark", label: "Payment Remark", type: "textarea" },
  { key: "so_remark", label: "SO Remark", type: "textarea" },
  { key: "internal_remarks", label: "Internal Remarks", type: "textarea" },
];

const FIELD_LOOKUP = [...COST_BULK_FIELDS, ...INVOICE_BULK_FIELDS].reduce((acc, f) => {
  acc[f.key] = f;
  return acc;
}, {});

const isEmpty = (v) => v == null || v === "" || v === false;

const coerceId = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== "" && v != null ? n : v;
};

// Value to send for one enabled field. Automatic or empty -> clear value for its type.
const valueForField = (field, raw) => {
  const type = field?.type;
  if (type === "flag") return true;
  const wantsAuto = raw && typeof raw === "object" && raw.auto === true;
  const value = raw && typeof raw === "object" ? raw.value : raw;
  if (field?.boolean) return value === true || value === "true";
  if (type === "number") {
    if (wantsAuto || isEmpty(value)) return null;
    const n = Number(value);
    if (!Number.isFinite(n)) return null;
    return field?.auto && n === 0 ? null : n;
  }
  if (type === "agent" || type === "currency") {
    return isEmpty(value) ? null : coerceId(value);
  }
  if (type === "date") {
    return wantsAuto || isEmpty(value) ? false : String(value);
  }
  // select, text, textarea (and unknown keys)
  return isEmpty(value) ? false : value;
};

// enabledValues: { [key]: value | { value } | { auto: true } } for ticked fields only
export const buildBulkUpdatePayload = (ids, enabledValues, fields) => {
  const lookup = fields
    ? fields.reduce((acc, f) => ({ ...acc, [f.key]: f }), {})
    : FIELD_LOOKUP;
  const values = {};
  Object.keys(enabledValues || {}).forEach((key) => {
    if (BULK_FORBIDDEN_KEYS.includes(key)) return;
    // A yes/no field left on the placeholder is not sent (it would silently mean "no")
    if (lookup[key]?.boolean) {
      const raw = enabledValues[key];
      const picked = raw && typeof raw === "object" ? raw.value : raw;
      if (picked !== true && picked !== false && picked !== "true" && picked !== "false") return;
    }
    values[key] = valueForField(lookup[key], enabledValues[key]);
  });
  Object.keys(values).forEach((key) => (lookup[key]?.replaces || []).forEach((other) => delete values[other]));
  return { ids: (ids || []).map(coerceId), values };
};

// Message when a ticked field lacks the field it must be sent with, else "".
// enabledValues as for buildBulkUpdatePayload.
export const getMissingRequirement = (enabledValues, fields) => {
  const field = fields.find((f) => f.requires && f.key in enabledValues && !enabledValues[f.requires]);
  if (!field) return "";
  const needed = fields.find((f) => f.key === field.requires);
  return `Tick and fill ${needed?.label || field.requires} to use "${field.label}".`;
};

// Returns an error message or null
// max: ids allowed in one bulk action (screens that send in chunks pass a larger limit)
export const validateBulkSelection = (ids, max = BULK_MAX_IDS) => {
  const count = (ids || []).length;
  if (count === 0) return "Select at least one record.";
  if (count > max) {
    return `Bulk edit supports up to ${max} records. Clear some rows.`;
  }
  return null;
};
