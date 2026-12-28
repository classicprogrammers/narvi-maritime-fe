import {
  BULK_MAX_IDS,
  COST_BULK_FIELDS,
  INVOICE_BULK_FIELDS,
  BULK_FORBIDDEN_KEYS,
  buildBulkUpdatePayload,
  validateBulkSelection,
  getMissingRequirement,
} from "./ledgerBulkEdit";

describe("ledgerBulkEdit", () => {
  test("lists never offer forbidden keys", () => {
    [...COST_BULK_FIELDS, ...INVOICE_BULK_FIELDS].forEach((f) =>
      expect(BULK_FORBIDDEN_KEYS).not.toContain(f.key)
    );
  });

  test("agent paid pending is sent as a boolean next to the paid date", () => {
    const { values } = buildBulkUpdatePayload(
      [1],
      { date_agent_paid: "2026-12-05", agent_paid_pending: "false" },
      COST_BULK_FIELDS
    );
    expect(values).toEqual({ date_agent_paid: "2026-12-05", agent_paid_pending: false });
    expect(
      buildBulkUpdatePayload([1], { agent_paid_pending: "true" }, COST_BULK_FIELDS).values.agent_paid_pending
    ).toBe(true);
    // Left on the placeholder: not sent (it would silently mean "processed")
    expect(buildBulkUpdatePayload([1], { agent_paid_pending: "" }, COST_BULK_FIELDS).values).toEqual({});
  });

  test("only enabled fields are sent, forbidden stripped, ids coerced", () => {
    const payload = buildBulkUpdatePayload(["1", 2], {
      biz_category: "bunker",
      so_number: "S1",
      invoices: "X",
      sale_order_id: 4,
      invoice_number: "I",
    });
    expect(payload).toEqual({ ids: [1, 2], values: { biz_category: "bunker" } });
  });

  test("automatic and empty values become clear values per type", () => {
    const { values } = buildBulkUpdatePayload([1], {
      roe_invoice_date: { auto: true },
      date_due_agent: { auto: true },
      date_agent_paid: "",
      gst_in_amount: "",
      agent_id: "",
      biz_category: "",
    });
    expect(values).toEqual({
      roe_invoice_date: null,
      date_due_agent: false,
      date_agent_paid: false,
      gst_in_amount: null,
      agent_id: null,
      biz_category: false,
    });
  });

  test("typed values are sent as numbers, ids and dates", () => {
    const { values } = buildBulkUpdatePayload([1], {
      roe_invoice_date: "1.25",
      agent_id: "12",
      date_due_agent: "2026-11-01",
    });
    expect(values).toEqual({ roe_invoice_date: 1.25, agent_id: 12, date_due_agent: "2026-11-01" });
  });

  test("pay in full sends the flag with the date, never an amount", () => {
    const { values } = buildBulkUpdatePayload(
      [1],
      { date_paid: "2026-12-22", pay_balance: "", client_amount_paid: "10" },
      INVOICE_BULK_FIELDS
    );
    expect(values).toEqual({ date_paid: "2026-12-22", pay_balance: true });
  });

  test("pay in full needs a paid date", () => {
    expect(getMissingRequirement({ pay_balance: "" }, INVOICE_BULK_FIELDS)).toMatch(/Paid Date/);
    expect(getMissingRequirement({ pay_balance: "", date_paid: "" }, INVOICE_BULK_FIELDS)).toMatch(/Paid Date/);
    expect(getMissingRequirement({ pay_balance: "", date_paid: "2026-12-22" }, INVOICE_BULK_FIELDS)).toBe("");
    expect(getMissingRequirement({ date_paid: "" }, INVOICE_BULK_FIELDS)).toBe("");
  });

  test("validateBulkSelection", () => {
    expect(validateBulkSelection([])).toMatch(/at least one/);
    expect(validateBulkSelection(Array.from({ length: BULK_MAX_IDS }, (_, i) => i))).toBeNull();
    expect(validateBulkSelection(Array.from({ length: BULK_MAX_IDS + 1 }, (_, i) => i))).toMatch(/500/);
  });
});
