import {
  applyComputedFromRecord,
  buildCreatePayload,
  buildUpdatePayload,
  dueInputPatch,
  emptyCostForm,
  fillCostFromShippingOrder,
  getWritableCostSignature,
  recordToForm,
  roeInputPatch,
  validateCostForm,
} from "./ledgerCostUtils";

const base = () => ({
  ...emptyCostForm(),
  sale_order_id: 5,
  agent_id: 7,
  currency_amount: "100",
});

describe("ledgerCostUtils issued by", () => {
  test("record maps issued_by_id and name; old costs are blank", () => {
    expect(recordToForm({ issued_by_id: 12, issued_by: "Jane" })).toMatchObject({ issued_by_id: "12", issued_by: "Jane" });
    expect(recordToForm({ issued_by_id: null, issued_by: false })).toMatchObject({ issued_by_id: "", issued_by: "" });
  });

  test("create sends issued_by_id only when picked", () => {
    expect(buildCreatePayload({ ...base(), issued_by_id: "12" }).issued_by_id).toBe(12);
    expect(buildCreatePayload(base())).not.toHaveProperty("issued_by_id");
  });

  test("update sends issued_by_id only when changed to a person, never cleared", () => {
    const original = { ...base(), issued_by_id: "12" };
    expect(buildUpdatePayload({ ...original, issued_by_id: "15" }, original, 9).issued_by_id).toBe(15);
    expect(buildUpdatePayload(original, original, 9)).not.toHaveProperty("issued_by_id");
    expect(buildUpdatePayload({ ...original, issued_by_id: "" }, original, 9)).not.toHaveProperty("issued_by_id");
  });

  test("a changed issuer changes the writable signature", () => {
    expect(getWritableCostSignature({ ...base(), issued_by_id: "3" })).not.toBe(getWritableCostSignature(base()));
  });
});

describe("ledgerCostUtils auto fields", () => {
  test("new form defaults to Shipspares", () => {
    expect(emptyCostForm().biz_category).toBe("Shipspares");
  });

  test("ROE is not required", () => {
    expect(validateCostForm(base())).toBeNull();
  });

  test("SO Number is optional, Agent and Currency Amount stay required", () => {
    expect(validateCostForm({ ...base(), sale_order_id: "" })).toBeNull();
    expect(validateCostForm({ ...base(), agent_id: "" })).toBe("Agent is required.");
    expect(validateCostForm({ ...base(), currency_amount: "" })).toBe("Currency Amount is required.");
  });

  test("create without an SO sends sale_order_id as null; clearing the SO on update sends null", () => {
    expect(buildCreatePayload({ ...base(), sale_order_id: "" }).sale_order_id).toBeNull();
    expect(buildUpdatePayload({ ...base(), sale_order_id: "" }, base(), 9).sale_order_id).toBeNull();
  });

  test("create omits automatic ROE and due date, sends manual ones", () => {
    const auto = buildCreatePayload({ ...base(), roe_invoice_date: "1.5", date_due_agent: "2026-11-01" });
    expect(auto).not.toHaveProperty("roe_invoice_date");
    expect(auto).not.toHaveProperty("date_due_agent");
    const manual = buildCreatePayload({
      ...base(),
      ...roeInputPatch("1.5"),
      ...dueInputPatch("2026-11-01"),
    });
    expect(manual.roe_invoice_date).toBe(1.5);
    expect(manual.date_due_agent).toBe("2026-11-01");
  });

  test("update sends null / false when manual values are cleared to automatic", () => {
    const original = { ...base(), ...roeInputPatch("2"), ...dueInputPatch("2026-11-01") };
    const form = { ...original, ...roeInputPatch(""), ...dueInputPatch("") };
    const payload = buildUpdatePayload(form, original, 9);
    expect(payload.roe_invoice_date).toBeNull();
    expect(payload.date_due_agent).toBe(false);
  });

  test("update ignores an automatic value shown from the server", () => {
    const original = { ...base(), roe_invoice_date: "1.2" };
    const form = { ...original, roe_invoice_date: "1.3" };
    expect(buildUpdatePayload(form, original, 9)).toEqual({ id: 9 });
  });

  test("typing 0 keeps the 0 so 0.5 can be typed, and a ROE of 0 is not sent", () => {
    expect(roeInputPatch("0")).toMatchObject({ roe_invoice_date: "0", roe_manual: true });
    expect(roeInputPatch("0.5")).toMatchObject({ roe_invoice_date: "0.5", roe_manual: true });
    expect(roeInputPatch("").roe_manual).toBe(false);
    const zero = { ...base(), roe_invoice_date: "0", roe_manual: true };
    expect(buildCreatePayload(zero)).not.toHaveProperty("roe_invoice_date");
    expect(buildCreatePayload({ ...zero, roe_invoice_date: "0.5" }).roe_invoice_date).toBe(0.5);
  });

  test("automatic values are not part of the writable signature", () => {
    const a = getWritableCostSignature({ ...base(), roe_invoice_date: "1" });
    const b = getWritableCostSignature({ ...base(), roe_invoice_date: "2" });
    expect(a).toBe(b);
  });

  test("recordToForm maps new fields and treats ROE 0 as automatic", () => {
    const form = recordToForm({
      id: 1,
      roe_invoice_date: 0,
      roe_manual: true,
      date_due_agent: "2026-11-01",
      date_due_manual: true,
      so_done_status: "done",
      so_done_status_label: "Done",
      client_case_invoice_ref: "CC-1",
      destination_type_label: "Port",
      destination_name: "Dubai",
      destination_country: "UAE",
    });
    expect(form.roe_manual).toBe(false);
    expect(form.date_due_manual).toBe(true);
    expect(form.so_done_status_label).toBe("Done");
    expect(form.client_case_invoice_ref).toBe("CC-1");
    expect(form.destination_country).toBe("UAE");
  });

  test("applyComputedFromRecord keeps a typed manual ROE and takes server auto values", () => {
    const typed = { ...base(), ...roeInputPatch("3") };
    expect(applyComputedFromRecord(typed, { id: 1, roe_invoice_date: 9, roe_manual: false }).roe_invoice_date).toBe("3");
    const auto = applyComputedFromRecord(base(), { id: 1, roe_invoice_date: 9, roe_manual: false, roe_date: "2026-10-28" });
    expect(auto.roe_invoice_date).toBe("9");
    expect(auto.roe_manual).toBe(false);
    expect(auto.roe_date).toBe("2026-10-28");
  });

  test("fillCostFromShippingOrder fills and clears SO-derived fields", () => {
    const filled = fillCostFromShippingOrder({ so_id: "123", client_case_invoice_ref: "R1", so_done_status: "active" });
    expect(filled.so_number).toBe("123");
    expect(filled.client_case_invoice_ref).toBe("R1");
    expect(fillCostFromShippingOrder(null).client_case_invoice_ref).toBe("");
  });
});

describe("cost payload: invoice number, internal remarks, GST in amount", () => {
  const { buildCreatePayload, buildUpdatePayload, recordToForm, emptyCostForm } = require("./ledgerCostUtils");

  test("create sends invoice_number, internal_remarks and gst_in_amount, never gst_input_tax", () => {
    const form = { ...emptyCostForm(), sale_order_id: 1, agent_id: 2, currency_amount: "10", invoices: "INV-1", internal_remarks: "note", gst_in_amount: "7.5" };
    const payload = buildCreatePayload(form);
    expect(payload).toMatchObject({ invoice_number: "INV-1", internal_remarks: "note", gst_in_amount: 7.5 });
    expect(payload).not.toHaveProperty("invoices");
    expect(payload).not.toHaveProperty("gst_input_tax");
  });

  test("update sends only changed fields and clears gst_in_amount with null", () => {
    const original = recordToForm({ id: 1, invoice_number: "A", internal_remarks: "x", gst_in_amount: 5 });
    const payload = buildUpdatePayload({ ...original, gst_in_amount: "", invoices: "B" }, original, 1);
    expect(payload).toEqual({ id: 1, gst_in_amount: null, invoice_number: "B" });
  });

  test("recordToForm falls back to the old invoices key", () => {
    expect(recordToForm({ invoices: "OLD" }).invoices).toBe("OLD");
  });
});
