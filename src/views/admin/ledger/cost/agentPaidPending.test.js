import {
  buildCreatePayload,
  buildUpdatePayload,
  emptyCostForm,
  isAgentPaidPending,
  recordToForm,
} from "./ledgerCostUtils";

describe("agent paid pending approval", () => {
  test("is pending only with a paid date and the flag", () => {
    expect(isAgentPaidPending({ date_agent_paid: "2026-12-01", agent_paid_pending: true })).toBe(true);
    expect(isAgentPaidPending({ date_agent_paid: "2026-12-01", agent_paid_pending: false })).toBe(false);
    expect(isAgentPaidPending({ date_agent_paid: false, agent_paid_pending: true })).toBe(false);
    expect(isAgentPaidPending({})).toBe(false);
  });

  test("record to form keeps the flag", () => {
    const form = recordToForm({ id: 1, date_agent_paid: "2026-12-01", agent_paid_pending: true });
    expect(form.agent_paid_pending).toBe(true);
  });

  test("create sends the flag only with a paid date", () => {
    const base = { ...emptyCostForm(), sale_order_id: 1, agent_id: 2, currency_amount: 5 };
    expect(buildCreatePayload({ ...base, date_agent_paid: "2026-12-01", agent_paid_pending: true }).agent_paid_pending).toBe(true);
    expect(buildCreatePayload({ ...base, agent_paid_pending: true })).not.toHaveProperty("agent_paid_pending");
  });

  test("update sends the flag when it changes and clears it with the date", () => {
    const original = { ...emptyCostForm(), date_agent_paid: "2026-12-01", agent_paid_pending: true };
    const processed = { ...original, date_agent_paid: "2026-12-05", agent_paid_pending: false };
    const p1 = buildUpdatePayload(processed, original, 9);
    expect(p1).toMatchObject({ date_agent_paid: "2026-12-05", agent_paid_pending: false });
    const cleared = { ...original, date_agent_paid: "", agent_paid_pending: true };
    expect(buildUpdatePayload(cleared, original, 9)).toMatchObject({ date_agent_paid: false, agent_paid_pending: false });
    expect(buildUpdatePayload(original, original, 9)).not.toHaveProperty("agent_paid_pending");
  });
});
