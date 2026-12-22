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

describe("vessel turnover client-side views", () => {
  const {
    groupByDestination,
    sortVesselsByTurnover,
    matchesVesselSearch,
    loadAllVesselTurnover,
  } = require("./vesselTurnover");
  const row = (vessel, so, destination, sale, extra = {}) => ({
    vessel,
    sale_order_id: so,
    so_number: `SO${so}`,
    destination,
    country: "",
    invoice_count: 1,
    sale_usd: sale,
    cost_usd: sale / 2,
    profit_usd: sale / 2,
    ...extra,
  });

  it("sorts vessels by turnover, highest first, and filters by name", () => {
    const vessels = [
      { vessel: "Alpha", sale_usd: 10 },
      { vessel: "Beta", sale_usd: 300 },
      { vessel: "Alphonse", sale_usd: 50 },
    ];
    expect(sortVesselsByTurnover(vessels).map((v) => v.vessel)).toEqual(["Beta", "Alphonse", "Alpha"]);
    expect(sortVesselsByTurnover(vessels, "zzz").map((v) => v.vessel)).toEqual([]);
    expect(sortVesselsByTurnover(vessels, "ALPH").map((v) => v.vessel)).toEqual(["Alphonse", "Alpha"]);
    expect(matchesVesselSearch("", "no")).toBe(true);
  });

  it("groups SOs by destination, highest turnover first, with SO numbers", () => {
    const rows = [
      row("A", 1, "Singapore", 100),
      row("B", 2, "Piraeus", 500),
      row("A", 3, "Singapore", 200),
    ];
    const groups = groupByDestination(rows);
    expect(groups.map((g) => g.destination)).toEqual(["Piraeus", "Singapore"]);
    expect(groups[1].sos.map((s) => s.so_number)).toEqual(["SO1", "SO3"]);
    expect(groups[1].sale_usd).toBe(300);
    expect(groups[1].margin).toBeCloseTo(0.5);
    expect(groupByDestination(rows, { search: "b" }).map((g) => g.destination)).toEqual(["Piraeus"]);
  });

  it("merges spellings that share a destination_key and shows the biggest SO's spelling", () => {
    const rows = [
      row("A", 1, "Port Elizabeth, South Africa", 100, { destination_key: "porteSa" }),
      row("B", 2, "PORT ELIZABETH, SOUTH AFRICA", 300, { destination_key: "porteSa" }),
      row("C", 3, "Piraeus", 50, { destination_key: "piraeus" }),
    ];
    const groups = groupByDestination(rows);
    expect(groups).toHaveLength(2);
    expect(groups[0].destination).toBe("PORT ELIZABETH, SOUTH AFRICA");
    expect(groups[0].sale_usd).toBe(400);
    expect(groups[0].sos.map((s) => s.so_number)).toEqual(["SO1", "SO2"]);
  });

  it("without destination_key falls back to the lower-cased text", () => {
    const groups = groupByDestination([row("A", 1, "Singapore", 10), row("B", 2, "SINGAPORE", 20)]);
    expect(groups).toHaveLength(1);
  });

  it("loads every page of rows", async () => {
    const pages = {
      1: { rows: [row("A", 1, "X", 1)], total_count: 2, vessels: [], totals: null },
      2: { rows: [row("B", 2, "Y", 2)], total_count: 2 },
    };
    const loadPage = jest.fn(async (page) => pages[page]);
    const { data } = await loadAllVesselTurnover(loadPage);
    expect(data.rows).toHaveLength(2);
    expect(loadPage).toHaveBeenCalledTimes(2);
  });

  it("a full vessel name picks that vessel only, and the totals follow the search", () => {
    const { vesselScopedTotals } = require("./vesselTurnover");
    const data = {
      totals: { sale_usd: 999 },
      rows: [row("Star", 1, "Singapore", 100), row("Star Two", 2, "Piraeus", 500), row("Star", 3, "Piraeus", 20)],
    };
    expect(vesselScopedTotals(data)).toBe(data.totals);
    expect(vesselScopedTotals(data, "star")).toMatchObject({ sale_usd: 120, so_count: 2, vessel_count: 1, margin: 0.5 });
    expect(vesselScopedTotals(data, "sta")).toMatchObject({ sale_usd: 620, so_count: 3, vessel_count: 2 });
    expect(groupByDestination(data.rows, { search: "Star" }).map((g) => g.sale_usd)).toEqual([100, 20]);
  });
});
