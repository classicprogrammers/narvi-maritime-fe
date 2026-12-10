import {
  buildVesselChartModel,
  buildVesselPeriodTable,
  invoiceCountText,
  vesselBucketLabel,
  vesselYearOptions,
  yearRange,
} from "./clientVesselInvoices";

const row = (vessel_id, vessel, sale_usd, buckets, invoice_count = 1) => ({
  vessel_id,
  vessel,
  sale_usd,
  invoice_count,
  buckets: buckets.map(([key, usd]) => ({ key, sale_usd: usd, invoice_count: 1 })),
});

const data = {
  rows: [
    row(null, "No vessel", 5, [["2026-04", 5]]),
    row(1, "Alpha", 30, [["2026-03", 10], ["2026-04", 20]]),
    row(2, "Beta", 7, [["2026-04", 7]], 2),
  ],
  totals: {
    sale_usd: 42,
    invoice_count: 4,
    buckets: [
      { key: "2026-03", sale_usd: 10, invoice_count: 1 },
      { key: "2026-04", sale_usd: 32, invoice_count: 3 },
    ],
  },
  undated: { count: 0, sale_usd: 0 },
};

describe("vesselBucketLabel", () => {
  it("labels a month key with the month name only", () => {
    expect(vesselBucketLabel("2026-03")).toBe("Mar");
    expect(vesselBucketLabel("2026-12")).toBe("Dec");
  });
});

describe("year helpers", () => {
  it("covers Jan to Dec of the year", () => {
    expect(yearRange(2026)).toEqual({ date_from: "2026-01-01", date_to: "2026-12-31" });
  });

  it("lists years newest first, never empty", () => {
    expect(vesselYearOptions(new Date(2026, 5, 1), 2024)).toEqual([2026, 2025, 2024]);
    expect(vesselYearOptions(new Date(2020, 5, 1), 2024)).toEqual([2020]);
  });
});

describe("buildVesselPeriodTable", () => {
  it("builds columns, fills missing buckets with 0 and puts No vessel last", () => {
    const table = buildVesselPeriodTable(data, 2026);
    expect(table.columns.map((c) => c.label)).toEqual(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
    expect(table.rows.map((r) => r.vessel)).toEqual(["Alpha", "Beta", "No vessel"]);
    expect(table.rows[1].values.slice(2, 4)).toEqual([0, 7]);
    expect(table.rows[1].invoiceCount).toBe(2);
    expect(table.rows[2].isNoVessel).toBe(true);
    expect(table.isEmpty).toBe(false);
  });

  it("uses the totals block, or sums the rows when it is missing", () => {
    expect(buildVesselPeriodTable(data, 2026).totals).toEqual({
      values: [0, 0, 10, 32, 0, 0, 0, 0, 0, 0, 0, 0],
      total: 42,
      invoiceCount: 4,
    });
    const summed = buildVesselPeriodTable({ ...data, totals: null }, 2026).totals;
    expect(summed.values.slice(2, 4)).toEqual([10, 32]);
    expect(summed.total).toBe(42);
  });

  it("reports the empty state", () => {
    const table = buildVesselPeriodTable({ rows: [], totals: null, undated: null }, 2026);
    expect(table.isEmpty).toBe(true);
    expect(table.rows).toEqual([]);
    expect(buildVesselPeriodTable(null, 2026).isEmpty).toBe(true);
  });
});

describe("buildVesselChartModel", () => {
  it("returns null for empty data", () => {
    expect(buildVesselChartModel(buildVesselPeriodTable({ rows: [] }, 2026))).toBeNull();
  });

  it("builds one series per vessel", () => {
    const chart = buildVesselChartModel(buildVesselPeriodTable(data, 2026));
    expect(chart.categories).toHaveLength(12);
    expect(chart.categories[2]).toBe("Mar");
    expect(chart.series.map((s) => s.name)).toEqual(["Alpha", "Beta", "No vessel"]);
  });

  it("groups the tail into Others and keeps No vessel separate", () => {
    const many = {
      rows: [
        ...[1, 2, 3, 4].map((i) => row(i, `V${i}`, i, [["2026-03", i]])),
        row(null, "No vessel", 9, [["2026-03", 9]]),
      ],
      totals: null,
    };
    const chart = buildVesselChartModel(buildVesselPeriodTable(many, 2026), 2);
    expect(chart.series.map((s) => s.name)).toEqual(["V4", "V3", "Others", "No vessel"]);
    expect(chart.series[2].data[2]).toBe(3);
  });
});

describe("invoiceCountText", () => {
  it("pluralises", () => {
    expect(invoiceCountText(1)).toBe("1 invoice");
    expect(invoiceCountText(3)).toBe("3 invoices");
  });
});
