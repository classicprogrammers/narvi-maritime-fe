// Pure helpers for the Master Ledger dashboard tab "SO case Done" (spec 013).
import { formatDashboardMoney } from "views/admin/default/dashboardUtils";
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

export const NO_CLIENT_LABEL = "No client";

// Server client groups: client_id null / name "" (backend false) -> "No client". Order is kept.
export const soDoneClientGroups = (groups) =>
  (Array.isArray(groups) ? groups : []).filter(Boolean).map((g) => ({
    ...g,
    key: hasValue(g.client_id) ? `id:${g.client_id}` : "none",
    client: hasValue(g.client) ? String(g.client) : NO_CLIENT_LABEL,
  }));

// Server month groups -> one entry per month of the period (date order, months the server omits = zeros).
// A server group outside the period (should not happen) is kept after them so the sums stay exact.
export const fillSoDoneMonths = (groups, { date_from, date_to } = {}) => {
  const byKey = new Map((Array.isArray(groups) ? groups : []).filter(Boolean).map((g) => [g.key, g]));
  const keys = monthKeysBetween(date_from, date_to);
  const empty = (key) => ({
    key,
    label: bucketLabel(key),
    so_count: 0,
    sale_usd: 0,
    cost_usd: 0,
    profit_usd: 0,
    margin: null,
  });
  const extra = [...byKey.keys()].filter((key) => !keys.includes(key)).sort();
  return [...keys, ...extra].map((key) => byKey.get(key) || empty(key));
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
