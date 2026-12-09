import {
  DEFAULT_SO_DONE_SORT,
  fillSoDoneMonths,
  formatSoDoneUndatedNote,
  nextSoDoneSort,
  soDoneClientGroups,
  soDoneDetailPath,
  soDonePageInfo,
} from "./ledgerSoDone";

const PERIOD = { date_from: "2026-03-01", date_to: "2026-05-31" };

describe("nextSoDoneSort", () => {
  it("toggles the order on the same key", () => {
    expect(nextSoDoneSort({ sortBy: "sale_usd", sortOrder: "desc" }, "sale_usd")).toEqual({
      sortBy: "sale_usd",
      sortOrder: "asc",
    });
    expect(nextSoDoneSort({ sortBy: "client", sortOrder: "asc" }, "client")).toEqual({
      sortBy: "client",
      sortOrder: "desc",
    });
  });
  it("starts text keys asc and number / date keys desc", () => {
    const cur = { sortBy: "sale_usd", sortOrder: "asc" };
    expect(nextSoDoneSort(cur, "so_number")).toEqual({ sortBy: "so_number", sortOrder: "asc" });
    expect(nextSoDoneSort(cur, "vessel")).toEqual({ sortBy: "vessel", sortOrder: "asc" });
    expect(nextSoDoneSort(cur, "margin")).toEqual({ sortBy: "margin", sortOrder: "desc" });
    expect(nextSoDoneSort(cur, "last_invoice_date")).toEqual({ sortBy: "last_invoice_date", sortOrder: "desc" });
  });
  it("falls back to the default for an unknown key", () => {
    expect(nextSoDoneSort({ sortBy: "sale_usd", sortOrder: "asc" }, "nope")).toEqual(DEFAULT_SO_DONE_SORT);
  });
});

describe("soDonePageInfo", () => {
  it("handles 0 rows", () => {
    expect(soDonePageInfo(0, 1, 50)).toEqual({ totalPages: 0, from: 0, to: 0, hasPrevious: false, hasNext: false });
  });
  it("handles an exact multiple", () => {
    expect(soDonePageInfo(100, 2, 50)).toEqual({ totalPages: 2, from: 51, to: 100, hasPrevious: true, hasNext: false });
  });
  it("handles a last partial page", () => {
    expect(soDonePageInfo(120, 3, 50)).toEqual({ totalPages: 3, from: 101, to: 120, hasPrevious: true, hasNext: false });
  });
  it("gives 51-100 on page 2 of 50", () => {
    expect(soDonePageInfo(230, 2, 50)).toEqual({ totalPages: 5, from: 51, to: 100, hasPrevious: true, hasNext: true });
  });
});

describe("soDoneClientGroups", () => {
  it("labels a missing client No client and builds keys", () => {
    const groups = soDoneClientGroups([
      { client_id: 10, client: "Alpha", so_count: 2 },
      { client_id: null, client: "", so_count: 1 },
    ]);
    expect(groups.map((g) => g.key)).toEqual(["id:10", "none"]);
    expect(groups[0]).toMatchObject({ client: "Alpha", so_count: 2 });
    expect(groups[1]).toMatchObject({ client: "No client", client_id: null });
  });
  it("handles a non-array", () => {
    expect(soDoneClientGroups(null)).toEqual([]);
  });
});

describe("fillSoDoneMonths", () => {
  const server = [
    { key: "2026-03", label: "Mar 2026", so_count: 2, sale_usd: 10, cost_usd: 4, profit_usd: 6, margin: 0.6 },
    { key: "2026-05", label: "May 2026", so_count: 1, sale_usd: 5, cost_usd: 5, profit_usd: 0, margin: 0 },
  ];
  it("fills months the server omits with zeros, in date order", () => {
    const groups = fillSoDoneMonths(server, PERIOD);
    expect(groups.map((g) => g.key)).toEqual(["2026-03", "2026-04", "2026-05"]);
    expect(groups[0]).toBe(server[0]);
    expect(groups[1]).toEqual({
      key: "2026-04",
      label: "Apr 2026",
      so_count: 0,
      sale_usd: 0,
      cost_usd: 0,
      profit_usd: 0,
      margin: null,
    });
  });
  it("keeps a server month outside the period after the period months", () => {
    const groups = fillSoDoneMonths([...server, { ...server[0], key: "2027-01", label: "Jan 2027" }], PERIOD);
    expect(groups.map((g) => g.key)).toEqual(["2026-03", "2026-04", "2026-05", "2027-01"]);
  });
  it("returns all zero months for no groups", () => {
    expect(fillSoDoneMonths(null, PERIOD)).toHaveLength(3);
  });
});

describe("formatSoDoneUndatedNote", () => {
  it("uses the singular form", () => {
    expect(formatSoDoneUndatedNote({ count: 1, sale_usd: 1000, cost_usd: 250.5 })).toBe(
      "1 done order without a client invoice date is not included (Sale $1,000.00, Cost $250.50)."
    );
  });
  it("uses the plural form", () => {
    expect(formatSoDoneUndatedNote({ count: 3, sale_usd: 10, cost_usd: 5 })).toBe(
      "3 done orders without a client invoice date are not included (Sale $10.00, Cost $5.00)."
    );
  });
  it("returns an empty string when absent or count 0", () => {
    expect(formatSoDoneUndatedNote(undefined)).toBe("");
    expect(formatSoDoneUndatedNote(null)).toBe("");
    expect(formatSoDoneUndatedNote({ count: 0, sale_usd: 5, cost_usd: 5 })).toBe("");
  });
});

describe("soDoneDetailPath", () => {
  it("builds the shipping order path", () => {
    expect(soDoneDetailPath(42)).toBe("/admin/shipping-orders/42");
    expect(soDoneDetailPath("42")).toBe("/admin/shipping-orders/42");
  });
  it("returns an empty string without an id", () => {
    expect(soDoneDetailPath(null)).toBe("");
    expect(soDoneDetailPath(false)).toBe("");
    expect(soDoneDetailPath(undefined)).toBe("");
    expect(soDoneDetailPath("")).toBe("");
  });
});
