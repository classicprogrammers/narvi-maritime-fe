import api from "./axios";
import { getClientSoa, normalizeClientSoa } from "./clientSoa";

jest.mock("./axios", () => ({ __esModule: true, default: { get: jest.fn() } }));

const payload = {
  status: "success",
  as_at_date: "2026-12-15",
  count: 1,
  total_count: 3,
  truncated: true,
  balance_basis: "current",
  balance_note: "Current balance.",
  data: [
    {
      id: 5,
      client_id: 2,
      invoice_date: "2026-11-01",
      invoice_number: "INV-1",
      client_case_invoice_ref: false,
      vessel: "Alpha",
      due_date: "2026-11-30",
      currency: "USD",
      invoice_amount: "100.5",
      balance: "40",
      days_overdue: 15,
      amount_paid: 60.5,
      so_number: "SO1",
    },
  ],
  totals: [{ currency: "USD", invoice_count: 1, invoice_amount: 100.5, balance: 40, overdue_balance: 40 }],
};

describe("client soa api", () => {
  afterEach(() => jest.clearAllMocks());

  test("normaliser keeps documented fields and coerces values", () => {
    const res = normalizeClientSoa(payload);
    expect(res.truncated).toBe(true);
    expect(res.totalCount).toBe(3);
    expect(res.invoices[0]).toEqual({
      id: 5,
      clientId: 2,
      invoiceDate: "2026-11-01",
      invoiceNumber: "INV-1",
      billingRef: "",
      vessel: "Alpha",
      dueDate: "2026-11-30",
      currency: "USD",
      invoiceAmount: 100.5,
      balance: 40,
      daysOverdue: 15,
      isCreditNote: false,
    });
    expect(res.totals[0]).toEqual({ currency: "USD", invoiceCount: 1, creditNoteCount: 0, invoiceAmount: 100.5, balance: 40, overdueBalance: 40 });
  });

  test("empty or malformed payload gives empty lists", () => {
    const res = normalizeClientSoa({});
    expect(res.invoices).toEqual([]);
    expect(res.totals).toEqual([]);
    expect(res.truncated).toBe(false);
  });

  test("sends only date and currency, skipping blanks", async () => {
    api.get.mockResolvedValue({ data: payload });
    await getClientSoa({ date: "2026-12-15", currency: " ", other: "x" });
    expect(api.get).toHaveBeenCalledWith("/api/client/soa", { params: { date: "2026-12-15" } });
  });

  test("throws the backend message on error", async () => {
    api.get.mockResolvedValue({ data: { status: "error", message: "No access" } });
    await expect(getClientSoa({})).rejects.toThrow("No access");
  });
});

test("reads the credit note flag and count", () => {
  const res = normalizeClientSoa({
    data: [{ id: 1, is_credit_note: true, balance: -50 }],
    totals: [{ currency: "USD", credit_note_count: 1 }],
  });
  expect(res.invoices[0]).toMatchObject({ isCreditNote: true, balance: -50 });
  expect(res.totals[0].creditNoteCount).toBe(1);
});
