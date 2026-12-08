import { filterSoCosts, summarizeSoCosts } from "./ledgerSoCosts";

describe("ledgerSoCosts", () => {
  test("keeps active costs of the shipping order only", () => {
    const records = [
      { id: 1, sale_order_id: { id: 5, name: "SO-5" } },
      { id: 2, sale_order_id: [6, "SO-6"] },
      { id: 3, sale_order_id: 5, state: "cancelled" },
      { id: 4, sale_order_id: 5, is_cancelled: true },
    ];
    expect(filterSoCosts(records, 5).map((r) => r.id)).toEqual([1]);
  });

  test("sums USD cost", () => {
    expect(summarizeSoCosts([{ usd_cost: "100.50" }, { usd_cost: 20 }, { usd_cost: null }])).toEqual({
      count: 3,
      usdCost: 120.5,
    });
    expect(summarizeSoCosts(undefined)).toEqual({ count: 0, usdCost: 0 });
  });
});
