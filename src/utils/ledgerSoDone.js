// Pure helpers for the Master Ledger dashboard tab "SO case Done" (spec 013).
import { formatDashboardMoney } from "views/admin/default/dashboardUtils";
import { marginPct } from "./ledgerDashboardData";
import { bucketLabel, monthKeysBetween } from "./ledgerDashboardPeriod";

export const SO_DONE_SORT_KEYS = [
  "so_number",
  "client",
  "vessel",
  "sale_usd",
  "cost_usd",
  "profit_usd",
  "margin",
  "last_invoice_date",
];
export const DEFAULT_SO_DONE_SORT = { sortBy: "last_invoice_date", sortOrder: "desc" };
export const SO_DONE_PAGE_SIZE = 50;
export const SO_DONE_FETCH_PAGE_SIZE = 500; // contract max
export const SO_DONE_GROUP_MAX_ROWS = 5000;
export const SO_DONE_GROUP_BY = ["so", "client", "period"];

const TEXT_SORT_KEYS = ["so_number", "client", "vessel"];

const toNumber = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const hasValue = (value) => value !== null && value !== undefined && value !== false && value !== "";

// Same key toggles the order; a new text key starts asc, a new number / date key starts desc; unknown key -> default.
export const nextSoDoneSort = (current, key) => {
  if (!SO_DONE_SORT_KEYS.includes(key)) return { ...DEFAULT_SO_DONE_SORT };
  if (current?.sortBy === key) return { sortBy: key, sortOrder: current.sortOrder === "asc" ? "desc" : "asc" };
  return { sortBy: key, sortOrder: TEXT_SORT_KEYS.includes(key) ? "asc" : "desc" };
};

// 0 rows -> totalPages 0, from / to 0
export const soDonePageInfo = (totalCount, page, pageSize) => {
  const total = Math.max(0, toNumber(totalCount) ?? 0);
  const size = Math.max(1, toNumber(pageSize) ?? SO_DONE_PAGE_SIZE);
  const current = Math.max(1, toNumber(page) ?? 1);
  const totalPages = total === 0 ? 0 : Math.ceil(total / size);
  return {
    totalPages,
    from: total === 0 ? 0 : Math.min((current - 1) * size + 1, total),
    to: total === 0 ? 0 : Math.min(current * size, total),
    hasPrevious: current > 1,
    hasNext: current < totalPages,
  };
};

// First occurrence per sale_order_id is kept. Rows without an id are never merged (all kept).
export const dedupeSoDoneRows = (rows) => {
  const seen = new Set();
  return (Array.isArray(rows) ? rows : []).filter((row) => {
    if (!row) return false;
    if (!hasValue(row.sale_order_id)) return true;
    const id = String(row.sale_order_id);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
};

// Sums rows; profit is the summed row profit and margin = profit / sale of the sums (never an average of row margins).
export const sumSoDoneRows = (rows) => {
  const list = (Array.isArray(rows) ? rows : []).filter(Boolean);
  const sum = (key) => list.reduce((acc, row) => acc + (toNumber(row[key]) ?? 0), 0);
  const sale = sum("sale_usd");
  const profit = sum("profit_usd");
  return {
    so_count: list.length,
    sale_usd: sale,
    cost_usd: sum("cost_usd"),
    profit_usd: profit,
    margin: marginPct(profit, sale),
  };
};

export const NO_CLIENT_LABEL = "No client";

// [{ key, client_id, client, ...sum }] in first-seen order. Rows without a client go under "No client".
export const groupSoDoneByClient = (rows) => {
  const groups = new Map();
  (Array.isArray(rows) ? rows : []).filter(Boolean).forEach((row) => {
    const hasClient = hasValue(row.client_id) || hasValue(row.client);
    const key = hasClient ? (hasValue(row.client_id) ? `id:${row.client_id}` : `name:${row.client}`) : "none";
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        client_id: hasValue(row.client_id) ? row.client_id : null,
        client: hasValue(row.client) ? String(row.client) : NO_CLIENT_LABEL,
        rows: [],
      });
    }
    groups.get(key).rows.push(row);
  });
  return [...groups.values()].map(({ rows: groupRows, ...meta }) => ({ ...meta, ...sumSoDoneRows(groupRows) }));
};

// One entry per month of the period (date order, empty months = 0), from last_invoice_date.slice(0, 7).
// Rows outside the period (or without a date) go to one { key: "other", isOther: true } entry, only when needed.
export const groupSoDoneByMonth = (rows, { date_from, date_to } = {}) => {
  const keys = monthKeysBetween(date_from, date_to);
  const buckets = new Map(keys.map((key) => [key, []]));
  const other = [];
  (Array.isArray(rows) ? rows : []).filter(Boolean).forEach((row) => {
    const month = typeof row.last_invoice_date === "string" ? row.last_invoice_date.slice(0, 7) : "";
    if (buckets.has(month)) buckets.get(month).push(row);
    else other.push(row);
  });
  const result = keys.map((key) => ({ key, label: bucketLabel(key), ...sumSoDoneRows(buckets.get(key)) }));
  if (other.length) result.push({ key: "other", label: "Other", isOther: true, ...sumSoDoneRows(other) });
  return result;
};

// True when every order arrived exactly once: unique rows equal the server total_count and nothing was duplicated.
export const isSoDoneLoadComplete = (rows, totalCount) => {
  const list = Array.isArray(rows) ? rows : [];
  const total = toNumber(totalCount);
  if (total === null) return false;
  return dedupeSoDoneRows(list).length === list.length && list.length === total;
};

// "" when there are no undated orders
export const formatSoDoneUndatedNote = (undated) => {
  const count = toNumber(undated?.count);
  if (!count || count <= 0) return "";
  const amounts = [
    ["sale_usd", "Sale"],
    ["cost_usd", "Cost"],
  ]
    .filter(([key]) => toNumber(undated[key]) !== null)
    .map(([key, label]) => `${label} $${formatDashboardMoney(undated[key])}`);
  const text = `${count} done order${count === 1 ? "" : "s"} without a client invoice date ${
    count === 1 ? "is" : "are"
  } not included`;
  return `${text}${amounts.length ? ` (${amounts.join(", ")})` : ""}.`;
};

export const soDoneDetailPath = (id) => (hasValue(id) ? `/admin/shipping-orders/${id}` : "");
