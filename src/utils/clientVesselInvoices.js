// Pure helpers for the client portal "Invoice value per vessel" card (feature 015, TB5).
// Calendar year (Jan-Dec), one column per month, by invoice date. USD sale amounts only: no cost / profit / margin is read.
import { bucketLabel } from "./ledgerDashboardPeriod";

export const NO_VESSEL_LABEL = "No vessel";
export const MAX_CHART_VESSELS = 12;
export const OTHER_VESSELS_LABEL = "Others";

export const FIRST_VESSEL_YEAR = 2024;

// Calendar year -> request range
export const yearRange = (year) => ({ date_from: `${year}-01-01`, date_to: `${year}-12-31` });

// Selectable years, newest first: current year down to the first one (at least the current year)
export const vesselYearOptions = (today = new Date(), first = FIRST_VESSEL_YEAR) => {
  const current = today.getFullYear();
  const years = [];
  for (let year = current; year >= Math.min(first, current); year -= 1) years.push(year);
  return years;
};

// The 12 month keys of a year: "2026-01" .. "2026-12"
export const monthKeys = (year) => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);

const num = (value) => {
  const n = Number(value);
  return value == null || value === "" || !Number.isFinite(n) ? 0 : n;
};

// "2026-03" -> "Mar"
export const vesselBucketLabel = (key) => bucketLabel(String(key ?? ""), "month").replace(/ \d{4}$/, "");

const isNoVessel = (row) => row.vessel_id == null || !String(row.vessel || "").trim();

const valuesFor = (buckets, keys) => {
  const byKey = new Map((buckets || []).map((b) => [String(b.key), num(b.sale_usd)]));
  return keys.map((key) => byKey.get(key) ?? 0);
};

/**
 * Normalised response + calendar year -> table model (always the 12 months Jan-Dec).
 * { columns: [{key, label}], rows: [{id, vessel, isNoVessel, values, total, invoiceCount}],
 *   totals: {values, total, invoiceCount}, isEmpty }
 * Rows keep the response order, with "No vessel" moved last. A missing totals block is summed from the rows.
 */
export const buildVesselPeriodTable = (data, year = new Date().getFullYear()) => {
  const keys = monthKeys(year);
  const columns = keys.map((key) => ({ key, label: vesselBucketLabel(key) }));
  const all = (data?.rows || []).map((row, index) => ({
    id: row.vessel_id ?? `row-${index}`,
    vessel: isNoVessel(row) ? NO_VESSEL_LABEL : String(row.vessel),
    isNoVessel: isNoVessel(row),
    values: valuesFor(row.buckets, keys),
    total: num(row.sale_usd),
    invoiceCount: num(row.invoice_count),
  }));
  const rows = [...all.filter((r) => !r.isNoVessel), ...all.filter((r) => r.isNoVessel)];
  const totals = data?.totals
    ? {
        values: valuesFor(data.totals.buckets, keys),
        total: num(data.totals.sale_usd),
        invoiceCount: num(data.totals.invoice_count),
      }
    : {
        values: keys.map((_, i) => rows.reduce((sum, r) => sum + r.values[i], 0)),
        total: rows.reduce((sum, r) => sum + r.total, 0),
        invoiceCount: rows.reduce((sum, r) => sum + r.invoiceCount, 0),
      };
  return { columns, rows, totals, isEmpty: rows.length === 0 };
};

/**
 * Table model -> stacked bar series { categories, series: [{name, data}] }, or null when no chart applies
 * (nothing to plot). More than maxVessels named vessels: top ones by total plus "Others";
 * "No vessel" always keeps its own series (last).
 */
export const buildVesselChartModel = (table, maxVessels = MAX_CHART_VESSELS) => {
  if (!table || table.isEmpty || !table.columns.length) return null;
  const named = table.rows.filter((r) => !r.isNoVessel);
  const noVessel = table.rows.filter((r) => r.isNoVessel);
  let shown = named;
  if (named.length > maxVessels) {
    const ranked = [...named].sort((a, b) => b.total - a.total);
    const rest = ranked.slice(maxVessels);
    shown = [
      ...ranked.slice(0, maxVessels),
      {
        vessel: OTHER_VESSELS_LABEL,
        values: table.columns.map((_, i) => rest.reduce((sum, r) => sum + r.values[i], 0)),
      },
    ];
  }
  return {
    categories: table.columns.map((c) => c.label),
    series: [...shown, ...noVessel].map((r) => ({ name: r.vessel, data: r.values })),
  };
};

// Tooltip text for the Total cell: "3 invoices"
export const invoiceCountText = (count) => {
  const n = num(count);
  return `${n} invoice${n === 1 ? "" : "s"}`;
};
