import { sumStockValuesByCurrency } from "./stockValue";

describe("sumStockValuesByCurrency", () => {
  it("totals each currency separately and counts items without a value", () => {
    const items = [
      { value: "1,200.10", currency_id: { id: 1, name: "USD" } },
      { value: 0.2, currency_id: { id: 1, name: "USD" } },
      { value: 50, currency: "EUR" },
      { value: false, currency: "EUR" },
      { value: 5 },
    ];
    expect(sumStockValuesByCurrency(items)).toEqual({
      rows: [
        { currency: "EUR", total: 50 },
        { currency: "No currency", total: 5 },
        { currency: "USD", total: 1200.3 },
      ],
      missingCount: 1,
    });
  });
});
