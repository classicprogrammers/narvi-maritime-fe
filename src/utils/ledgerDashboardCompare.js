// Previous-year comparison helpers for the Turnover dashboard.
import { fyLabel, fyRange, fyStartYearOf, toIsoDate } from "./ledgerDashboardPeriod";

// "2027-02-28" -> "2026-02-28". The end of February stays the end of February in leap years.
export const shiftYearBack = (iso) => {
  const [year, month, day] = String(iso || "").split("-").map(Number);
  if (!year || !month || !day) return "";
  const lastDay = (y) => new Date(y, month, 0).getDate();
  const shifted = day === lastDay(year) ? lastDay(year - 1) : Math.min(day, lastDay(year - 1));
  return toIsoDate({ year: year - 1, month, day: shifted });
};

// full: the same period one year earlier (drawn as the shadow).
// comparable: that range cut at the end of the current month, so a year in progress is compared
// with the same months only. null when the period has not started yet.
export const previousYearRanges = (dateFrom, dateTo, today = new Date()) => {
  if (!dateFrom || !dateTo) return { full: null, comparable: null, isPartial: false };
  const full = { date_from: shiftYearBack(dateFrom), date_to: shiftYearBack(dateTo) };
  const monthEnd = toIsoDate(new Date(today.getFullYear(), today.getMonth() + 1, 0));
  if (dateTo <= monthEnd) return { full, comparable: full, isPartial: false };
  if (dateFrom > monthEnd) return { full, comparable: null, isPartial: false };
  return { full, comparable: { date_from: full.date_from, date_to: shiftYearBack(monthEnd) }, isPartial: true };
};

// Bucket key of the same bucket one year earlier: "2026-03" -> "2025-03", "2026-Q1" -> "2025-Q1", "total" stays
export const previousYearKey = (key) =>
  String(key ?? "").replace(/^(\d{4})-/, (_, year) => `${Number(year) - 1}-`);

export const previousYearLabel = (dateFrom, dateTo) => {
  const startYear = fyStartYearOf(dateFrom);
  if (startYear == null) return "Previous year";
  const fy = fyRange(startYear);
  return fy.date_from === dateFrom && fy.date_to === dateTo ? `FY ${fyLabel(startYear - 1)}` : "Previous year";
};

// (current - previous) / |previous|. null when there is nothing to compare with.
export const changeRatio = (current, previous) => {
  const c = Number(current);
  const p = Number(previous);
  if (current == null || previous == null || !Number.isFinite(c) || !Number.isFinite(p) || p === 0) return null;
  return (c - p) / Math.abs(p);
};

// 0.123 -> "+12.3%", null -> "—"
export const formatChange = (ratio) => {
  if (ratio == null || !Number.isFinite(ratio)) return "—";
  return `${ratio > 0 ? "+" : ""}${(ratio * 100).toFixed(1)}%`;
};

// One y-axis for the two layered charts: { min, max, tickAmount } with round steps.
export const sharedAxis = (values, ticks = 5) => {
  const numbers = (values || []).map(Number).filter(Number.isFinite);
  const high = Math.max(0, ...numbers);
  const low = Math.min(0, ...numbers);
  const raw = (high - low) / ticks || 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find((m) => m * power >= raw) * power;
  const min = Math.floor(low / step) * step;
  const max = Math.ceil(high / step) * step || step;
  return { min, max, tickAmount: Math.round((max - min) / step) };
};
