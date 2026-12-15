import api from "./axios";
import { getClientVesselInvoices, normalizeVesselInvoices } from "./clientDashboard";

jest.mock("./axios", () => ({ __esModule: true, default: { get: jest.fn() } }));

const payload = {
  status: "success",
  rows: [
    {
      vessel_id: 3,
      vessel: "Alpha",
      sale_usd: "12.5",
      invoice_count: "2",
      cost_usd: 99,
      profit_usd: 1,
      margin: 0.5,
      buckets: [{ key: "2026-03", sale_usd: "12.5", invoice_count: 2, cost_usd: 9 }],
    },
    { vessel_id: null, vessel: "No vessel", sale_usd: 1, invoice_count: 1, buckets: [] },
  ],
  totals: { sale_usd: 13.5, invoice_count: 3, buckets: [{ key: "2026-03", sale_usd: 13.5, invoice_count: 3 }], profit_usd: 5 },
  undated: { count: 2, sale_usd: 40, cost_usd: 7 },
};

describe("vessel invoices api", () => {
  afterEach(() => jest.clearAllMocks());

  test("normaliser keeps USD sale fields only and never copies cost, profit or margin", () => {
    const res = normalizeVesselInvoices(payload);
    expect(res.rows[0]).toEqual({
      vessel_id: 3,
      vessel: "Alpha",
      sale_usd: 12.5,
      invoice_count: 2,
      buckets: [{ key: "2026-03", sale_usd: 12.5, invoice_count: 2 }],
    });
    expect(res.rows[1].vessel_id).toBeNull();
    expect(res.totals).toEqual({
      sale_usd: 13.5,
      invoice_count: 3,
      buckets: [{ key: "2026-03", sale_usd: 13.5, invoice_count: 3 }],
    });
    expect(res.undated).toEqual({ count: 2, sale_usd: 40 });
    expect(JSON.stringify(res)).not.toMatch(/cost|profit|margin/);
  });

  test("normaliser handles an empty payload", () => {
    expect(normalizeVesselInvoices({})).toEqual({ rows: [], totals: null, undated: null });
  });

  test("calls the endpoint with the period, interval and client only", async () => {
    api.get.mockResolvedValue({ data: payload });
    await getClientVesselInvoices({ date_from: "2026-03-01", date_to: "2027-02-28", interval: "year", client_id: 5, x: 1 });
    expect(api.get).toHaveBeenCalledWith("/api/client/dashboard/vessel-invoices", {
      params: { date_from: "2026-03-01", date_to: "2027-02-28", interval: "year", client_id: 5 },
    });
  });

  test("throws the backend message on an error status", async () => {
    api.get.mockResolvedValue({ data: { status: "error", message: "Bad interval" } });
    await expect(getClientVesselInvoices({ interval: "x" })).rejects.toThrow("Bad interval");
  });
});

describe("client vessel turnover api", () => {
  const { getClientVesselTurnover } = require("./clientDashboard");
  afterEach(() => jest.clearAllMocks());

  test("never asks for or keeps cost, profit or margin", async () => {
    api.get.mockResolvedValue({
      data: {
        status: "success",
        rows: [{ vessel_id: 1, vessel: "Alpha", so_number: "SO1", destination: "Athens", country: { id: 2, name: "Greece" }, sale_usd: 10, cost_usd: 4, margin: 0.6 }],
        totals: { so_count: 1, vessel_count: 1, sale_usd: 10, profit_usd: 6 },
        available_currencies: [{ id: 3, code: "EUR" }],
      },
    });
    const res = await getClientVesselTurnover({ date_from: "2026-01-01", date_to: "2026-12-31", currency_id: "3" });
    expect(api.get.mock.calls[0][1].params).toMatchObject({ include_cost: false, currency_id: "3" });
    expect(res.rows[0]).toMatchObject({ vessel: "Alpha", destination: "Athens", country: "Greece", sale_usd: 10 });
    expect(res.rows[0]).not.toHaveProperty("cost_usd");
    expect(res.totals).not.toHaveProperty("profit_usd");
    expect(res.available_currencies).toEqual([{ id: "3", code: "EUR" }]);
  });
});
