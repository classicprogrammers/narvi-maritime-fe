import {
  activeItemsByPeriod,
  activeItemsSnapshot,
  countActiveClients,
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

describe("per period figures", () => {
  const idle = { items_received: 0 };
  const data = normalizeActiveItems({
    series: [bucket("2024", 5, 100), bucket("2025", 8, 50)],
    rows: [
      { client_name: "A", buckets: [bucket("2024", 5, 100), bucket("2025", 0, 0, idle)] },
      { client_name: "B", buckets: [bucket("2024", 0, 0, idle), bucket("2025", 8, 50)] },
      { client_name: "C", buckets: [bucket("2025", 0, 10, idle)] },
    ],
    totals: { active_items: 20, weight_kg: 200 },
  });

  it("counts active clients per period and over the whole range", () => {
    expect(activeItemsByPeriod(data.series, data.rows).map((p) => p.active_clients)).toEqual([1, 1]);
    expect(countActiveClients(data.rows)).toBe(2);
  });

  it("uses the last bucket for an ended period and today's totals otherwise", () => {
    expect(activeItemsSnapshot(data, "2026-02-28", "2026-12-22")).toEqual({ ended: true, active_items: 8, weight_kg: 80 });
    expect(activeItemsSnapshot(data, "2027-02-28", "2026-12-22")).toEqual({ ended: false, active_items: 20, weight_kg: 200 });
    expect(activeItemsSnapshot(data, undefined, "2026-12-22").ended).toBe(false);
    const withBalance = normalizeActiveItems({
      series: [bucket("2025", 8, 50, { date_to: "2026-02-28" })],
      totals: { active_items: 20, weight_kg: 200, active_items_at_date_to: 9, weight_kg_at_date_to: 90 },
    });
    expect(activeItemsSnapshot(withBalance, "2026-02-28", "2026-12-22")).toMatchObject({ active_items: 9, weight_kg: 90 });
    expect(activeItemsByPeriod(withBalance.series, [])[0].date_to).toBe("2026-02-28");
  });
});
