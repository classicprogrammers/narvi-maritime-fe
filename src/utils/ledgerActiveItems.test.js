import {
  activeItemsInterval,
  buildActiveItemsParams,
  isStockUpTurnoverDown,
  normalizeActiveItems,
} from "./ledgerActiveItems";

const bucket = (key, active, turnover, extra = {}) => ({
  key,
  items_received: 1,
  items_closed: 0,
  active_items: active,
  weight_kg: active * 10,
  turnover_usd: turnover,
  ...extra,
});

describe("buildActiveItemsParams", () => {
  it("maps total to year and leaves empty values out", () => {
    expect(
      buildActiveItemsParams({ date_from: "2025-03-01", date_to: "2026-02-28", interval: "total", client_id: "", vessel_id: 4 })
    ).toEqual({ date_from: "2025-03-01", date_to: "2026-02-28", interval: "year", vessel_id: 4 });
    expect(activeItemsInterval("quarter")).toBe("quarter");
    expect(activeItemsInterval(undefined)).toBe("month");
  });
});

describe("isStockUpTurnoverDown", () => {
  it("is true when stock grew and turnover fell", () => {
    expect(isStockUpTurnoverDown([bucket("a", 5, 100), bucket("b", 8, 50)])).toBe(true);
  });
  it("is false when stock fell, turnover rose or there is one period", () => {
    expect(isStockUpTurnoverDown([bucket("a", 8, 100), bucket("b", 5, 50)])).toBe(false);
    expect(isStockUpTurnoverDown([bucket("a", 5, 50), bucket("b", 8, 100)])).toBe(false);
    expect(isStockUpTurnoverDown([bucket("a", 5, 50)])).toBe(false);
  });
});

describe("normalizeActiveItems", () => {
  it("normalises series, client rows and totals", () => {
    const data = normalizeActiveItems({
      series: [bucket("2026-01", 5, 100), bucket("2026-02", 9, 40)],
      rows: [
        { client_id: 3, client: "Seahawk Gas", buckets: [bucket("2026-01", 2, 70), bucket("2026-02", 6, 10)] },
        { client_id: false, client_name: "Other", buckets: [] },
      ],
      totals: { active_items: "9", weight_kg: "90.5" },
    });
    expect(data.totals).toEqual({ active_items: 9, weight_kg: 90.5 });
    expect(data.watch).toBe(true);
    const [first, second] = data.rows;
    expect(first).toMatchObject({
      client_id: 3,
      client_name: "Seahawk Gas",
      items_received: 2,
      turnover_usd: 80,
      active_items: 6,
      active_change: 4,
      watch: true,
    });
    expect(second).toMatchObject({ client_id: null, client_name: "Other", active_items: 0, watch: false });
  });

  it("copes with an empty payload", () => {
    expect(normalizeActiveItems({})).toEqual({
      series: [],
      rows: [],
      totals: { active_items: 0, weight_kg: 0 },
      watch: false,
    });
  });
});
