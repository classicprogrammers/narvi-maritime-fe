import api from "./axios";
import { getLedgerCosts, bulkUpdateLedgerCosts, checkLedgerCostInvoices } from "./ledgerCost";

jest.mock("./axios", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));

describe("ledgerCost api", () => {
  afterEach(() => jest.clearAllMocks());

  test("list passes sort, status, ref and date params and returns sort", async () => {
    api.get.mockResolvedValue({ data: { status: "success", data: [], sort_by: "agent", sort_order: "asc" } });
    const res = await getLedgerCosts({
      sort_by: "agent",
      sort_order: "asc",
      so_done_status: "done",
      client_case_invoice_ref: " REF ",
      date_due_agent_from: "2026-10-01",
      date_due_agent_to: "2026-10-31",
      date_due_from: "2026-01-01",
    });
    expect(api.get).toHaveBeenCalledWith("/api/ledger/cost", {
      params: {
        page: 1,
        page_size: 50,
        sort_by: "agent",
        sort_order: "asc",
        so_done_status: "done",
        client_case_invoice_ref: "REF",
        date_due_agent_from: "2026-10-01",
        date_due_agent_to: "2026-10-31",
      },
    });
    expect(res.sort_by).toBe("agent");
    expect(res.sort_order).toBe("asc");
  });

  test("bulk update posts ids and values", async () => {
    api.post.mockResolvedValue({ data: { status: "success", updated_count: 2, ids: [1, 2], updated_fields: ["biz_category"] } });
    const res = await bulkUpdateLedgerCosts({ ids: [1, 2], values: { biz_category: "bunker" } });
    expect(api.post).toHaveBeenCalledWith("/api/ledger/cost/bulk-update", {
      ids: [1, 2],
      values: { biz_category: "bunker" },
    });
    expect(res.updated_count).toBe(2);
  });

  test("bulk update surfaces the server message", async () => {
    api.post.mockResolvedValue({ data: { result: { status: "error", message: "Record 9 not found" } } });
    await expect(bulkUpdateLedgerCosts({ ids: [9], values: {} })).rejects.toThrow("Record 9 not found");
  });

  test("check-invoice sends exclude_id only when editing", async () => {
    api.post.mockResolvedValue({
      data: { has_duplicates: true, duplicates: [{ invoice: "INV-1", so_number: "12" }] },
    });
    const res = await checkLedgerCostInvoices({ agent_id: 12, invoices: "INV-1", exclude_id: 5 });
    expect(api.post).toHaveBeenCalledWith("/api/ledger/cost/check-invoice", {
      agent_id: 12,
      invoices: "INV-1",
      exclude_id: 5,
    });
    expect(res.has_duplicates).toBe(true);

    api.post.mockResolvedValue({ data: { has_duplicates: false, duplicates: [] } });
    await checkLedgerCostInvoices({ agent_id: 12, invoices: "INV-2" });
    expect(api.post).toHaveBeenLastCalledWith("/api/ledger/cost/check-invoice", {
      agent_id: 12,
      invoices: "INV-2",
    });
  });
});

describe("ledgerCost summary api", () => {
  test("posts ids and normalises the response", async () => {
    api.post.mockResolvedValue({
      data: {
        status: "success",
        count: 2,
        by_currency: [{ currency: "SGD", count: 2, currency_amount: 1500, usd_cost: 1174.87, gst_in_amount: 105 }],
        total_usd_cost: 1174.87,
        mixed_currencies: false,
      },
    });
    const { getLedgerCostSummary } = require("./ledgerCost");
    const res = await getLedgerCostSummary({ ids: [12, 15] });
    expect(api.post).toHaveBeenCalledWith("/api/ledger/cost/summary", { ids: [12, 15] });
    expect(res.total_usd_cost).toBe(1174.87);
    expect(res.by_currency).toHaveLength(1);
    expect(res.mixed_currencies).toBe(false);
  });
});

describe("buildCostSummaryBody", () => {
  const { buildCostSummaryBody } = require("./ledgerCost");

  test("sends the list filters and leaves empty ones out", () => {
    expect(
      buildCostSummaryBody({
        agent_id: 8,
        client_id: "",
        search: "  ",
        state: "active",
        date_agent_invoice_from: "2026-01-01",
        date_agent_invoice_to: "2026-01-31",
      })
    ).toEqual({
      agent_id: 8,
      state: "active",
      date_agent_invoice_from: "2026-01-01",
      date_agent_invoice_to: "2026-01-31",
    });
  });

  test("adds ids only when rows are ticked", () => {
    expect(buildCostSummaryBody({ agent_id: 8 }, [])).toEqual({ agent_id: 8 });
    expect(buildCostSummaryBody({ agent_id: 8 }, [3, 4])).toEqual({ agent_id: 8, ids: [3, 4] });
  });
});

describe("ledgerCost ids filter", () => {
  afterEach(() => jest.clearAllMocks());

  test("sends ids as a comma string, from an array or a string", async () => {
    api.get.mockResolvedValue({ data: { status: "success", data: [{ id: 1 }, { id: 3 }], total_count: 2 } });
    const res = await getLedgerCosts({ ids: [1, 2, 3], page_size: 3 });
    expect(api.get).toHaveBeenCalledWith("/api/ledger/cost", { params: { ids: "1,2,3", page: 1, page_size: 3 } });
    expect(res.data).toHaveLength(2);
    await getLedgerCosts({ ids: "4, 5" });
    expect(api.get).toHaveBeenLastCalledWith("/api/ledger/cost", { params: { ids: "4,5", page: 1, page_size: 50 } });
  });
});

describe("check-invoice with the shipping order", () => {
  afterEach(() => jest.clearAllMocks());

  test("sends sale_order_id and returns duplicates (same SO) and warnings (other SOs)", async () => {
    api.post.mockResolvedValue({
      data: {
        result: {
          status: "success",
          has_duplicates: false,
          duplicates: [],
          warnings: [{ invoice: "INV-1", record_id: 7, so_number: "SO 4349", booked_by: "admin", booked_on: "2026-09-09" }],
        },
      },
    });
    const res = await checkLedgerCostInvoices({ agent_id: 8, sale_order_id: "55", invoices: "INV-1", exclude_id: 3 });
    expect(api.post).toHaveBeenCalledWith("/api/ledger/cost/check-invoice", {
      agent_id: 8,
      sale_order_id: 55,
      invoices: "INV-1",
      exclude_id: 3,
    });
    expect(res.has_duplicates).toBe(false);
    expect(res.warnings).toHaveLength(1);
  });
});

describe("getLedgerCosts fields and truncated", () => {
  afterEach(() => jest.clearAllMocks());

  test("passes fields=id with page_size all and keeps truncated", async () => {
    api.get.mockResolvedValue({ data: { status: "success", data: [{ id: 1 }], total_count: 6000, truncated: true } });
    const res = await getLedgerCosts({ page_size: "all", fields: "id", state: "active" });
    expect(api.get).toHaveBeenCalledWith("/api/ledger/cost", {
      params: { page: 1, page_size: "all", fields: "id", state: "active" },
    });
    expect(res.truncated).toBe(true);
    expect(res.total_count).toBe(6000);
  });

  test("truncated is false when the server omits it", async () => {
    api.get.mockResolvedValue({ data: { status: "success", data: [] } });
    expect((await getLedgerCosts()).truncated).toBe(false);
  });
});
