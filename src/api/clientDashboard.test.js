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
