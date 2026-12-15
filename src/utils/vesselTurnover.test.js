import {
  buildVesselTurnoverParams,
  destinationText,
  nextVesselTurnoverSort,
  normalizeVesselTurnover,
} from "./vesselTurnover";

describe("buildVesselTurnoverParams", () => {
  test("keeps filled values, drops empty ones and unknown sort keys", () => {
    expect(
      buildVesselTurnoverParams({
        date_from: "2025-03-01",
        date_to: "2026-02-28",
        client_id: "",
        currency_id: "3",
        page: 2,
        page_size: 9999,
        sort_by: "bogus",
        sort_order: "asc",
      })
    ).toEqual({ date_from: "2025-03-01", date_to: "2026-02-28", currency_id: "3", page: 2, page_size: 500, sort_order: "asc" });
  });

  test("portal: no cost sort keys, include_cost=false", () => {
    const out = buildVesselTurnoverParams({ sort_by: "cost_usd" }, { includeCost: false });
    expect(out).toEqual({ include_cost: false });
    expect(buildVesselTurnoverParams({ sort_by: "cost_usd" }).sort_by).toBe("cost_usd");
  });
});

describe("nextVesselTurnoverSort", () => {
  test("toggles the active key and picks a start order for a new one", () => {
    expect(nextVesselTurnoverSort({ sortBy: "vessel", sortOrder: "asc" }, "vessel")).toEqual({ sortBy: "vessel", sortOrder: "desc" });
    expect(nextVesselTurnoverSort({ sortBy: "sale_usd", sortOrder: "desc" }, "so_number")).toEqual({ sortBy: "so_number", sortOrder: "asc" });
    expect(nextVesselTurnoverSort({ sortBy: "vessel", sortOrder: "asc" }, "margin")).toEqual({ sortBy: "margin", sortOrder: "desc" });
    expect(nextVesselTurnoverSort({ sortBy: "vessel", sortOrder: "asc" }, "margin", false)).toEqual({ sortBy: "sale_usd", sortOrder: "desc" });
  });
});

describe("normalizeVesselTurnover", () => {
  const payload = {
    rows: [
      {
        vessel_id: 4,
        vessel: "MV Star",
        sale_order_id: 9,
        so_number: "SO-1",
        destination: "Singapore",
        country: { id: 1, name: "Singapore" },
        invoice_count: 2,
        sale_usd: "100.5",
        cost_usd: "40",
        profit_usd: "60.5",
        margin: 0.6,
      },
      { vessel_id: false, vessel: "No vessel", sale_usd: 5 },
    ],
    vessels: [{ vessel_id: 4, vessel: "MV Star", so_count: 1, invoice_count: 2, sale_usd: 100.5, cost_usd: 40 }],
    totals: { vessel_count: 1, so_count: 1, invoice_count: 2, sale_usd: 105.5, cost_usd: 40, profit_usd: 65.5, margin: 0.62 },
    total_count: 2,
  };

  test("staff view keeps cost fields", () => {
    const data = normalizeVesselTurnover(payload);
    expect(data.rows[0]).toMatchObject({ vessel: "MV Star", country: "Singapore", sale_usd: 100.5, cost_usd: 40, margin: 0.6 });
    expect(data.rows[1].vessel_id).toBeNull();
    expect(data.totals.so_count).toBe(1);
    expect(data.total_count).toBe(2);
  });

  test("portal view never copies cost, profit or margin", () => {
    const data = normalizeVesselTurnover(payload, { includeCost: false });
    [data.rows[0], data.vessels[0], data.totals].forEach((item) => {
      expect(item).not.toHaveProperty("cost_usd");
      expect(item).not.toHaveProperty("profit_usd");
      expect(item).not.toHaveProperty("margin");
    });
  });

  test("empty payload gives empty lists", () => {
    expect(normalizeVesselTurnover({})).toMatchObject({ rows: [], vessels: [], totals: null, total_count: 0 });
  });
});

describe("destinationText", () => {
  test("adds the country only when missing from the destination", () => {
    expect(destinationText({ destination: "Singapore", country: "Singapore" })).toBe("Singapore");
    expect(destinationText({ destination: "Jurong", country: "Singapore" })).toBe("Jurong, Singapore");
    expect(destinationText({ destination: "", country: "Greece" })).toBe("Greece");
  });
});
