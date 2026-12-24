import {
  buildSoaRows,
  buildSoaTable,
  listSoaCurrencies,
  daysOverdue,
  soaBankDetails,
  soaFilenameBase,
  soaGrandTotal,
} from "./soaReport";

const inv = (over = {}) => ({
  id: 1,
  client: "SPRING VALLEY",
  currency_code: "USD",
  date_sales_invoice: "2026-03-10",
  invoice_number: "INV-1",
  client_case_invoice_ref: "REF-1",
  vessel_name: "MV One",
  date_due: "2026-04-09",
  currency_amount: "1000",
  invoice_balance: "400.10",
  ...over,
});

describe("listSoaCurrencies", () => {
  it("returns sorted unique codes", () => {
    expect(
      listSoaCurrencies([inv(), inv({ currency_code: "EUR" }), inv({ currency_code: "USD" }), inv({ currency_code: false })])
    ).toEqual(["EUR", "USD"]);
  });
});

describe("buildSoaRows", () => {
  it("keeps one currency only", () => {
    const rows = buildSoaRows([inv(), inv({ id: 2, currency_code: "EUR" })], { currency: "USD", asOfDate: "2026-12-31" });
    expect(rows.map((r) => r.id)).toEqual([1]);
  });

  it("drops invoices dated after the SOA date, keeps the boundary day", () => {
    const rows = buildSoaRows(
      [inv({ id: 1, date_sales_invoice: "2026-03-10" }), inv({ id: 2, date_sales_invoice: "2026-03-11" })],
      { currency: "USD", asOfDate: "2026-03-10" }
    );
    expect(rows.map((r) => r.id)).toEqual([1]);
  });

  it("drops paid, zero-balance and cancelled invoices", () => {
    const rows = buildSoaRows(
      [
        inv({ id: 1 }),
        inv({ id: 2, invoice_balance: 0 }),
        inv({ id: 3, invoice_balance: false }),
        inv({ id: 4, state: "cancelled" }),
        inv({ id: 5, is_cancelled: true }),
        inv({ id: 6, payment_status: "paid" }),
        inv({ id: 7, payment_status: "open" }),
      ],
      { currency: "USD", asOfDate: "2026-12-31" }
    );
    expect(rows.map((r) => r.id)).toEqual([1, 7]);
  });

  it("leaves out invoices and credit notes with Invoice SOA unticked", () => {
    const rows = buildSoaRows(
      [
        inv({ id: 1, invoice_soa: true }),
        inv({ id: 2, invoice_soa: false }),
        inv({ id: 3, invoice_soa: "false" }),
        inv({ id: 4, invoice_soa: false, currency_amount: -50, invoice_balance: -50 }),
      ],
      { currency: "USD", asOfDate: "2026-12-31" }
    );
    expect(rows.map((r) => r.id)).toEqual([1]);
  });

  it("sorts by client then invoice date and maps many2one names", () => {
    const rows = buildSoaRows(
      [
        inv({ id: 1, client: "", client_id: [9, "ZETA"], date_sales_invoice: "2026-01-02" }),
        inv({ id: 2, client: "ALPHA", date_sales_invoice: "2026-02-01" }),
        inv({ id: 3, client: "ALPHA", date_sales_invoice: "2026-01-01" }),
      ],
      { currency: "USD", asOfDate: "2026-12-31" }
    );
    expect(rows.map((r) => r.id)).toEqual([3, 2, 1]);
    expect(rows[2].client).toBe("ZETA");
  });
});

describe("grand total and table", () => {
  it("sums without float drift", () => {
    const rows = buildSoaRows(
      [inv({ id: 1, invoice_balance: "0.1" }), inv({ id: 2, invoice_balance: "0.2", invoice_number: "INV-2" })],
      { currency: "USD" }
    );
    expect(soaGrandTotal(rows).balance).toBe(0.3);
  });

  it("builds head, body and a grand total row", () => {
    const rows = buildSoaRows([inv()], { currency: "USD" });
    const table = buildSoaTable(rows);
    expect(table.head).toHaveLength(10);
    expect(table.head).not.toContain("Currency");
    expect(table.body[0][1]).toBe("10/03/2026");
    expect(table.body[0][7]).toBe("400.10");
    expect(table.totalRow[0]).toBe("Grand Total");
    expect(table.totalRow[7]).toBe("400.10");
  });
});

describe("days overdue and overdue balance", () => {
  it("counts whole days after the due date", () => {
    expect(daysOverdue("2026-04-09", "2026-04-19")).toBe(10);
    expect(daysOverdue("2026-04-09", "2026-04-09")).toBe(0);
    expect(daysOverdue("2026-04-09", "2026-04-01")).toBe(0);
    expect(daysOverdue("", "2026-04-01")).toBe(0);
  });

  it("only overdue invoices carry an overdue balance, also in the table totals", () => {
    const rows = buildSoaRows(
      [inv({ id: 1 }), inv({ id: 2, invoice_number: "INV-2", date_due: "2026-06-01", invoice_balance: "100" })],
      { currency: "USD", asOfDate: "2026-05-09" }
    );
    expect(rows.map((r) => [r.daysOverdue, r.overdueBalance])).toEqual([[30, 400.1], [0, 0]]);
    const table = buildSoaTable(rows);
    expect(table.body[0][8]).toBe("30");
    expect(table.body[1][8]).toBe("-");
    expect(table.totalRow[9]).toBe("400.10");
    expect(soaGrandTotal(rows).overdueBalance).toBe(400.1);
  });
});

describe("soaBankDetails", () => {
  it("prints the single account number followed by the currency code", () => {
    expect(soaBankDetails("USD").extra).toContain("Account number : 0339059927(USD)");
    expect(soaBankDetails("EUR").extra).toContain("Account number : 0339059927(EUR)");
    expect(soaBankDetails("").extra).toContain("Account number : 0339059927");
  });
});

describe("soaFilenameBase", () => {
  it("joins the parts safely", () => {
    expect(soaFilenameBase({ currency: "USD", asOfDate: "2026-03-31", clientName: "Spring Valley Ltd." })).toBe(
      "SOA-Spring-Valley-Ltd.-USD-2026-03-31"
    );
  });
});

describe("credit notes", () => {
  const invoice = { id: 1, currency_code: "USD", date_sales_invoice: "2026-03-01", date_due: "2026-03-31", currency_amount: 500, invoice_balance: 500, payment_status: "open" };
  const credit = { ...invoice, id: 2, invoice_number: "CN-1", currency_amount: -200, invoice_balance: -200 };
  const build = (rows) => buildSoaRows(rows, { currency: "USD", asOfDate: "2026-05-09" });

  test("an open credit note is listed and reduces the totals, without counting as overdue", () => {
    const rows = build([invoice, credit]);
    expect(rows.map((r) => r.id).sort()).toEqual([1, 2]);
    expect(rows.find((r) => r.id === 2)).toMatchObject({ daysOverdue: 0, overdueBalance: 0 });
    expect(soaGrandTotal(rows)).toEqual({ amount: 300, balance: 300, overdueBalance: 500 });
  });

  test("a credit note is listed while its balance is negative, whatever its payment status", () => {
    expect(build([{ ...credit, payment_status: "paid" }])).toHaveLength(1);
    expect(build([{ ...credit, date_paid: "2026-04-01" }])).toHaveLength(1);
    expect(build([{ ...credit, invoice_balance: 0 }])).toHaveLength(0);
  });

  test("an overpaid invoice is not treated as a credit note", () => {
    expect(build([{ ...invoice, invoice_balance: -10 }])).toHaveLength(0);
  });
});

describe("SOA Customer Billing Ref per invoice", () => {
  const invoice = (id, remarks) => ({
    id,
    currency_code: "USD",
    date_sales_invoice: "2026-03-10",
    invoice_number: `INV-${id}`,
    client_case_invoice_ref: "SO-REF",
    customer_billing_remarks: remarks,
    invoice_balance: 10,
  });

  it("uses each invoice's billing remarks, else the SO ref", () => {
    const rows = buildSoaRows([invoice(1, "REF-A"), invoice(2, "REF-B"), invoice(3, false), invoice(4, "  ")], {
      currency: "USD",
      asOfDate: "2026-12-31",
    });
    expect(rows.map((row) => row.billingRef)).toEqual(["REF-A", "REF-B", "SO-REF", "SO-REF"]);
  });
});
