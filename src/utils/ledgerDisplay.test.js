import {
  soDoneStatusLabel,
  soDoneStatusColor,
  destinationParts,
  agentOptionLabel,
  agentOptionSecondary,
  rankAgentOptionsByPrefix,
  ledgerAgentLabel,
  ledgerViewValue,
  isLedgerCancelled,
  ledgerCancelledText,
} from "./ledgerDisplay";

describe("ledgerDisplay", () => {
  test("soDoneStatusLabel fallback chain", () => {
    expect(soDoneStatusLabel({ so_done_status_label: "Pending POD", so_done_status: "done" })).toBe("Pending POD");
    expect(soDoneStatusLabel({ so_done_status: "ready_for_invoice" })).toBe("Ready for Invoice");
    expect(soDoneStatusLabel({ so_done_status_label: false })).toBe("-");
    expect(soDoneStatusLabel({ so_done_status: "weird" })).toBe("weird");
  });

  test("soDoneStatusColor", () => {
    expect(soDoneStatusColor("done")).toBe("green");
    expect(soDoneStatusColor("pending_pod")).toBe("orange");
    expect(soDoneStatusColor("unknown")).toBe("gray");
    expect(soDoneStatusColor(undefined)).toBe("gray");
  });

  test("destinationParts treats false as empty", () => {
    expect(
      destinationParts({ destination_type_label: "Port", destination_name: "Shanghai", destination_country: false })
    ).toEqual({ type: "Port", name: "Shanghai", country: "" });
  });

  test("agent option label and secondary line", () => {
    expect(agentOptionLabel({ id: 3, name: "Jady PVG", agent_code: "A1" })).toBe("Jady PVG");
    expect(agentOptionLabel({ id: 3 })).toBe("Agent 3");
    expect(agentOptionLabel({ id: 3, label: "Jady NGB", name: "Jady Co Ltd" })).toBe("Jady NGB");
    expect(agentOptionSecondary({ agent_code: "A1", company: "Co" })).toBe("A1");
    expect(agentOptionSecondary({ label: "A1", agent_code: "A1" })).toBe("");
    expect(ledgerAgentLabel({ agent_label: "Jady NGB", agent: "Jady Co Ltd" })).toBe("Jady NGB");
    expect(ledgerAgentLabel({ agent: "Jady Co Ltd" })).toBe("Jady Co Ltd");
    expect(agentOptionSecondary({})).toBe("");
  });

  test("ledgerViewValue formats by column type", () => {
    expect(ledgerViewValue({ key: "date_due", type: "due" }, { date_due: "2026-09-30 00:00:00", date_due_manual: true })).toBe("2026-09-30 (manual)");
    expect(ledgerViewValue({ key: "roe", type: "roe" }, { roe: 2 })).toBe("2 (auto)");
    expect(ledgerViewValue({ key: "currency_amount", type: "number" }, { currency_amount: 1234.5 })).toBe("1,234.50");
    expect(ledgerViewValue({ key: "gst_in_amount", type: "number" }, { gst_in_amount: 0 })).toBe("0.00");
    expect(ledgerViewValue({ key: "invoice_soa", type: "bool" }, { invoice_soa: true })).toBe("Yes");
    expect(ledgerViewValue({ key: "so_done_status", type: "badge" }, { so_done_status: "done" })).toBe("Done");
    expect(ledgerViewValue({ key: "payment_status", type: "badge" }, { payment_status: "open", payment_status_label: "Open" })).toBe("Open");
    expect(ledgerViewValue({ key: "so_number", type: "text" }, { sale_order_id: [5, "SO 4349"] })).toBe("SO 4349");
    expect(ledgerViewValue({ key: "agent", type: "text" }, { agent_detail: { name: "ACS" } })).toBe("ACS");
    expect(ledgerViewValue({ key: "invoices", type: "longtext" }, { invoices: false })).toBe("");
    expect(ledgerViewValue({ key: "invoice_file", type: "file" }, { invoice_file: { filename: "inv.pdf" } })).toBe("inv.pdf");
    expect(ledgerViewValue({ key: "invoice_file", type: "file" }, { invoice_file: null })).toBe("-");
  });

  test("cancelled helpers", () => {
    expect(isLedgerCancelled({ is_cancelled: true })).toBe(true);
    expect(isLedgerCancelled({ state: "cancelled" })).toBe(true);
    expect(isLedgerCancelled({ state: "active", is_cancelled: false })).toBe(false);
    expect(isLedgerCancelled(null)).toBe(false);
    expect(
      ledgerCancelledText({ is_cancelled: true, cancelled_by: { id: 1, name: "Sam" }, cancelled_on: "2026-11-04 10:00:00" })
    ).toBe("Cancelled by Sam on 2026-11-04");
    expect(ledgerCancelledText({ is_cancelled: true, cancelled_by: null, cancelled_on: false })).toBe("Cancelled");
    expect(ledgerCancelledText({ is_cancelled: false })).toBe("");
  });
});

describe("rankAgentOptionsByPrefix", () => {
  const list = [
    { id: 1, label: "Bay Marine" },
    { id: 2, label: "Marine One" },
    { id: 3, label: "Zed", agent_code: "MAR-9" },
    { id: 4, label: "Maria Lines" },
  ];

  test("puts names or codes starting with the query first, keeping order", () => {
    expect(rankAgentOptionsByPrefix(list, "mar").map((o) => o.id)).toEqual([2, 3, 4, 1]);
  });

  test("returns the list unchanged for an empty query", () => {
    expect(rankAgentOptionsByPrefix(list, "  ")).toBe(list);
  });
});
