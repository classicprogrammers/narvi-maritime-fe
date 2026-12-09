import {
  DEFAULT_SO_DONE_SORT,
  dedupeSoDoneRows,
  formatSoDoneUndatedNote,
  groupSoDoneByClient,
  groupSoDoneByMonth,
  isSoDoneLoadComplete,
  nextSoDoneSort,
  soDoneDetailPath,
  soDonePageInfo,
  sumSoDoneRows,
} from "./ledgerSoDone";

const row = (id, client_id, client, sale, cost, date) => ({
  sale_order_id: id,
  so_number: `SO-${id}`,
  client_id,
  client,
  sale_usd: sale,
  cost_usd: cost,
  profit_usd: sale - cost,
  last_invoice_date: date,
});

const FIXTURE = [
  row(1, 10, "Alpha", 1000, 600, "2026-03-05"),
  row(2, 10, "Alpha", 500, 700, "2026-03-20"),
  row(3, 20, "Beta", 2000, 1500, "2026-05-02"),
  row(4, 20, "Beta", 300, 100, "2026-05-30"),
  row(5, null, false, 400, 100, "2026-04-11"),
  row(6, 30, "Gamma", 100, 50, "2027-01-15"), // outside the period
];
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

describe("dedupeSoDoneRows", () => {
  it("keeps the first row per sale_order_id", () => {
    const rows = [row(1, 1, "A", 10, 5, "2026-03-01"), row(1, 1, "A", 99, 5, "2026-03-01"), row(2, 1, "A", 1, 1, "2026-03-01")];
    const result = dedupeSoDoneRows(rows);
    expect(result).toHaveLength(2);
    expect(result[0].sale_usd).toBe(10);
  });
  it("keeps rows without an id", () => {
    const rows = [
      { sale_order_id: null, so_number: "X" },
      { sale_order_id: false, so_number: "X" },
      { so_number: "X" },
    ];
    expect(dedupeSoDoneRows(rows)).toHaveLength(3);
  });
});

describe("sumSoDoneRows", () => {
  it("computes margin from the sums", () => {
    const sum = sumSoDoneRows([row(1, 1, "A", 1000, 800, "2026-03-01"), row(2, 1, "A", 3000, 1000, "2026-03-02")]);
    expect(sum).toEqual({ so_count: 2, sale_usd: 4000, cost_usd: 1800, profit_usd: 2200, margin: 2200 / 4000 });
  });
  it("gives a null margin when sale is 0", () => {
    expect(sumSoDoneRows([row(1, 1, "A", 0, 50, "2026-03-01")]).margin).toBeNull();
    expect(sumSoDoneRows([]).margin).toBeNull();
  });
  it("handles negative profit", () => {
    const sum = sumSoDoneRows([row(1, 1, "A", 100, 150, "2026-03-01")]);
    expect(sum.profit_usd).toBe(-50);
    expect(sum.margin).toBe(-0.5);
  });
});

describe("groupSoDoneByClient", () => {
  it("groups two clients", () => {
    const groups = groupSoDoneByClient(FIXTURE.slice(0, 4));
    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({ client_id: 10, client: "Alpha", so_count: 2, sale_usd: 1500, cost_usd: 1300 });
    expect(groups[1]).toMatchObject({ client_id: 20, client: "Beta", so_count: 2, sale_usd: 2300, profit_usd: 700 });
    expect(groups[1].margin).toBeCloseTo(700 / 2300);
  });
  it("groups rows without a client under No client", () => {
    const groups = groupSoDoneByClient([FIXTURE[4], { ...FIXTURE[4], sale_order_id: 55, client: "" }]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ client: "No client", client_id: null, so_count: 2 });
  });
});

describe("groupSoDoneByMonth", () => {
  it("fills empty months in date order", () => {
    const groups = groupSoDoneByMonth([FIXTURE[0], FIXTURE[2]], PERIOD);
    expect(groups.map((g) => g.key)).toEqual(["2026-03", "2026-04", "2026-05"]);
    expect(groups.map((g) => g.label)).toEqual(["Mar 2026", "Apr 2026", "May 2026"]);
    expect(groups[1]).toMatchObject({ so_count: 0, sale_usd: 0, cost_usd: 0, profit_usd: 0, margin: null });
  });
  it("puts out-of-period and undated rows in Other", () => {
    const groups = groupSoDoneByMonth([FIXTURE[5], { ...FIXTURE[0], last_invoice_date: null }], PERIOD);
    const other = groups[groups.length - 1];
    expect(other).toMatchObject({ key: "other", label: "Other", isOther: true, so_count: 2 });
    expect(groups).toHaveLength(4);
  });
  it("has no Other entry when not needed", () => {
    expect(groupSoDoneByMonth(FIXTURE.slice(0, 5), PERIOD).some((g) => g.isOther)).toBe(false);
  });
});

describe("isSoDoneLoadComplete", () => {
  it("is true when unique rows equal total_count", () => {
    expect(isSoDoneLoadComplete(FIXTURE, 6)).toBe(true);
    expect(isSoDoneLoadComplete([], 0)).toBe(true);
  });
  it("is false for missing rows, duplicates or an invalid total", () => {
    expect(isSoDoneLoadComplete(FIXTURE.slice(0, 5), 6)).toBe(false);
    expect(isSoDoneLoadComplete([...FIXTURE.slice(0, 5), FIXTURE[0]], 6)).toBe(false);
    expect(isSoDoneLoadComplete(FIXTURE, undefined)).toBe(false);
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

describe("6-row fixture consistency", () => {
  const total = sumSoDoneRows(FIXTURE);
  const sumGroups = (groups) => ({
    so_count: groups.reduce((a, g) => a + g.so_count, 0),
    sale_usd: groups.reduce((a, g) => a + g.sale_usd, 0),
    cost_usd: groups.reduce((a, g) => a + g.cost_usd, 0),
    profit_usd: groups.reduce((a, g) => a + g.profit_usd, 0),
  });
  const { margin, ...totalAmounts } = total;

  it("client groups sum to the total", () => {
    expect(sumGroups(groupSoDoneByClient(FIXTURE))).toEqual(totalAmounts);
    expect(margin).toBeCloseTo(total.profit_usd / total.sale_usd);
  });
  it("month groups (incl. Other) sum to the total", () => {
    expect(sumGroups(groupSoDoneByMonth(FIXTURE, PERIOD))).toEqual(totalAmounts);
  });
});
