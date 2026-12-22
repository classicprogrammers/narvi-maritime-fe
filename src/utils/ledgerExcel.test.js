import {
  buildLedgerSheet,
  COST_EXPORT_COLUMNS,
  fetchLedgerExportRows,
  INVOICE_EXPORT_COLUMNS,
} from "./ledgerExcel";

const columns = [
  { key: "so_number", label: "SO Number", type: "text" },
  { key: "currency_amount", label: "Amount", type: "number" },
  { key: "date_paid", label: "Paid", type: "date" },
  { key: "so_done_status", label: "SO Status", type: "badge" },
];

describe("buildLedgerSheet", () => {
  it("writes amounts as numbers and dates as Excel dates", () => {
    const sheet = buildLedgerSheet(columns, [
      { so_number: "SO-1", currency_amount: -1234.5, date_paid: "2026-03-01", so_done_status: "done" },
    ]);
    expect(sheet.A1.v).toBe("SO Number");
    expect(sheet.A2.v).toBe("SO-1");
    expect(sheet.B2).toMatchObject({ t: "n", v: -1234.5, z: "#,##0.00" });
    expect(sheet.C2).toMatchObject({ t: "n", v: 46082, z: "dd/mm/yyyy" });
    expect(sheet.D2.v).toBe("Done");
    expect(sheet.E1).toBeUndefined();
    expect(sheet["!autofilter"].ref).toBe("A1:D2");
  });

  it("leaves empty values blank", () => {
    const sheet = buildLedgerSheet(columns, [{ currency_amount: false, date_paid: false }]);
    expect([sheet.A2.v, sheet.B2.v, sheet.C2.v, sheet.D2.v]).toEqual(["", "", "", ""]);
  });

  it("marks cancelled rows and applies overrides", () => {
    const sheet = buildLedgerSheet(columns.slice(0, 1), [{ so_number: "1" }, { so_number: "2", state: "cancelled" }], {
      so_number: (row) => `SO-${row.so_number}`,
    });
    expect(sheet.A3.v).toBe("SO-2");
    expect(sheet.B1.v).toBe("Record State");
    expect([sheet.B2.v, sheet.B3.v]).toEqual(["Active", "Cancelled"]);
  });
});

describe("export columns", () => {
  const start = ["SO", "Invoice Number", "Currency", "Currency Amount"];

  it("keeps the client's order", () => {
    expect(INVOICE_EXPORT_COLUMNS.map((c) => c.label)).toEqual([...start, "Date Sales Invoice", "Date Due", "Vessel Name"]);
    expect(COST_EXPORT_COLUMNS.map((c) => c.label)).toEqual([...start, "Date Agent Invoice", "Date Due Agent", "Vessel Name"]);
  });
});

describe("fetchLedgerExportRows", () => {
  it("loads everything in one request with the list filters", async () => {
    const fetchList = jest.fn().mockResolvedValue({ data: [{ id: 1 }, { id: 2 }], total_count: 2 });
    await expect(fetchLedgerExportRows(fetchList, { search: "abc" })).resolves.toHaveLength(2);
    expect(fetchList).toHaveBeenCalledTimes(1);
    expect(fetchList).toHaveBeenCalledWith({ search: "abc", page: 1, page_size: "all" });
  });

  it("keeps only the selected rows", async () => {
    const fetchList = jest.fn().mockResolvedValue({ data: [{ id: 1 }, { id: 2 }], total_count: 2 });
    await expect(fetchLedgerExportRows(fetchList, {}, [2])).resolves.toEqual([{ id: 2 }]);
    await expect(fetchLedgerExportRows(fetchList, {}, [3])).rejects.toThrow("selected records");
  });

  it("pages through results too large for one request", async () => {
    const fetchList = jest.fn(async ({ page, page_size }) => {
      if (page_size === "all") return { data: [{ id: 1 }], total_count: 3, truncated: true };
      return { data: page === 1 ? [{ id: 1 }, { id: 2 }] : [{ id: 3 }], total_count: 3 };
    });
    await expect(fetchLedgerExportRows(fetchList, {})).resolves.toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
  });

  it("fails instead of returning an incomplete list", async () => {
    const fetchList = jest.fn().mockResolvedValue({ data: [{ id: 1 }], total_count: 3, truncated: true });
    await expect(fetchLedgerExportRows(fetchList, {})).rejects.toThrow("Only 1 of 3");
  });
});
