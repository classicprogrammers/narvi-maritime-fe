import {
  isMatchedOnlyMetric,
  matchedMetricsHint,
  showMatchedMetrics,
  visibleMetrics,
  visibleSortKey,
} from "./ledgerDashboardMetrics";

describe("showMatchedMetrics", () => {
  test("hidden under the invoice basis, shown under the SO bases", () => {
    expect(showMatchedMetrics("invoice")).toBe(false);
    expect(showMatchedMetrics("so-created")).toBe(true);
    expect(showMatchedMetrics("so-invoice")).toBe(true);
  });
  test("unknown or missing basis counts as invoice", () => {
    expect(showMatchedMetrics("nope")).toBe(false);
    expect(showMatchedMetrics(undefined)).toBe(false);
  });
  test("bases [] hides everywhere, enabled false shows everywhere", () => {
    expect(showMatchedMetrics("so-created", { bases: [] })).toBe(false);
    expect(showMatchedMetrics("invoice", { enabled: false })).toBe(true);
    expect(showMatchedMetrics("invoice", { enabled: false, bases: [] })).toBe(true);
  });
});

describe("isMatchedOnlyMetric", () => {
  test("flags cost, profit and margin keys", () => {
    ["cost", "cost_usd", "profit", "profit_usd", "margin"].forEach((key) => {
      expect(isMatchedOnlyMetric(key)).toBe(true);
    });
    ["sale", "sale_usd", "invoices"].forEach((key) => {
      expect(isMatchedOnlyMetric(key)).toBe(false);
    });
  });
});

describe("visibleMetrics", () => {
  const items = [{ key: "sale" }, { key: "cost" }, { key: "profit" }, { key: "margin" }];
  test("filters when show is false", () => {
    expect(visibleMetrics(items, false)).toEqual([{ key: "sale" }]);
  });
  test("returns the same reference when show is true", () => {
    expect(visibleMetrics(items, true)).toBe(items);
  });
  test("supports a custom getKey", () => {
    const cols = [{ id: "sale_usd" }, { id: "profit_usd" }];
    expect(visibleMetrics(cols, false, (c) => c.id)).toEqual([{ id: "sale_usd" }]);
  });
  test("keep leaves listed keys visible", () => {
    expect(visibleMetrics(items, false, undefined, { keep: ["cost"] })).toEqual([{ key: "sale" }, { key: "cost" }]);
  });
  test("non-array gives []", () => {
    expect(visibleMetrics(null, false)).toEqual([]);
    expect(visibleMetrics(undefined, true)).toEqual([]);
  });
});

describe("visibleSortKey", () => {
  test("maps hidden keys to the fallback", () => {
    expect(visibleSortKey("profit_usd", false)).toBe("sale_usd");
    expect(visibleSortKey("margin", false, "turnover")).toBe("turnover");
  });
  test("keeps visible keys and shown mode", () => {
    expect(visibleSortKey("sale_usd", false)).toBe("sale_usd");
    expect(visibleSortKey("client_name", false)).toBe("client_name");
    expect(visibleSortKey("profit_usd", true)).toBe("profit_usd");
  });
});

describe("matchedMetricsHint", () => {
  test("empty when shown", () => {
    expect(matchedMetricsHint(true, "so-created")).toBe("");
  });
  test("hidden with SO bases allowed", () => {
    expect(matchedMetricsHint(false, "invoice")).toMatch(/shown only when counting by Shipping Order/);
  });
  test("hidden everywhere", () => {
    expect(matchedMetricsHint(false, "invoice", { bases: [] })).toMatch(/are hidden/);
  });
});
