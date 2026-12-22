import {
  buildClientSoaRows,
  clientSoaTotalFor,
  listClientSoaCurrencies,
  pickClientSoaCurrency,
} from "./clientSoa";

const invoices = [
  { id: 1, currency: "USD", invoiceDate: "2026-01-01", invoiceNumber: "A", billingRef: "R", vessel: "V", dueDate: "2026-02-01", invoiceAmount: 10, balance: 5, daysOverdue: 3 },
  { id: 2, currency: "EUR", invoiceDate: "2026-01-02", invoiceNumber: "B", billingRef: "", vessel: "", dueDate: "", invoiceAmount: 20, balance: 20, daysOverdue: 0 },
];
const totals = [
  { currency: "USD", balance: 5 },
  { currency: "EUR", balance: 20 },
  { currency: "" },
];

describe("clientSoa utils", () => {
  test("currencies are unique and sorted, blanks dropped", () => {
    expect(listClientSoaCurrencies(totals)).toEqual(["EUR", "USD"]);
    expect(listClientSoaCurrencies()).toEqual([]);
  });

  test("pick keeps a valid choice, else first, else empty", () => {
    expect(pickClientSoaCurrency(["EUR", "USD"], "USD")).toBe("USD");
    expect(pickClientSoaCurrency(["EUR", "USD"], "GBP")).toBe("EUR");
    expect(pickClientSoaCurrency([], "USD")).toBe("");
  });

  test("total row lookup", () => {
    expect(clientSoaTotalFor(totals, "USD")).toEqual({ currency: "USD", balance: 5 });
    expect(clientSoaTotalFor(totals, "GBP")).toBeNull();
  });

  test("rows are filtered by currency and mapped to the staff SOA shape", () => {
    const rows = buildClientSoaRows(invoices, { currency: "USD", clientName: "Acme" });
    expect(rows).toEqual([
      {
        id: 1,
        client: "Acme",
        currency: "USD",
        dateInvoice: "2026-01-01",
        invoiceNumber: "A",
        billingRef: "R",
        vesselName: "V",
        dateDue: "2026-02-01",
        amount: 10,
        balance: 5,
        daysOverdue: 3,
        overdueBalance: 5,
      },
    ]);
    expect(buildClientSoaRows(invoices)).toHaveLength(2);
  });
});

test("a credit note is never overdue", () => {
  const [row] = buildClientSoaRows([{ id: 1, currency: "USD", balance: -50, daysOverdue: 12, isCreditNote: true }], { currency: "USD" });
  expect(row).toMatchObject({ balance: -50, daysOverdue: 0, overdueBalance: 0 });
});
