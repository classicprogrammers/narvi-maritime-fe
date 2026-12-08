import { filterSoInvoices } from "./ledgerSoInvoices";

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

// Active cost records that belong to the given Shipping Order (same rule as its invoices)
export const filterSoCosts = filterSoInvoices;

// Totals shown under the Shipping Order's booked cost list (USD)
export const summarizeSoCosts = (records) =>
  (records || []).reduce(
    (sum, r) => ({ count: sum.count + 1, usdCost: sum.usdCost + num(r.usd_cost) }),
    { count: 0, usdCost: 0 }
  );
