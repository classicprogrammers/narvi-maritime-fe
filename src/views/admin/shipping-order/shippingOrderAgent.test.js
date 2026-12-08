import { shippingOrderEmptyFilterParamForField } from "../../../utils/shippingOrderListState";
import { buildPayloadFromForm, getOrderAgentName, normalizeOrder } from "./shippingOrderUtils";

describe("shipping order agent", () => {
  it("the Agent column can filter empty / not empty", () => {
    expect(shippingOrderEmptyFilterParamForField("agent")).toBe("agent_id");
  });

  it("reads agent from an { id, name } relation or agent_name", () => {
    expect(getOrderAgentName({ agent_id: { id: 4, name: "Alpha" } })).toBe("Alpha");
    expect(getOrderAgentName({ agent_name: "Beta" })).toBe("Beta");
    expect(getOrderAgentName({})).toBe("");
  });

  it("normalizes agent id and name", () => {
    const order = normalizeOrder({ id: 1, agent_id: { id: 4, name: "Alpha" } });
    expect(order.agent_id).toBe(4);
    expect(order.agent_name).toBe("Alpha");
    expect(normalizeOrder({ id: 2, agent_id: false }).agent_id).toBeNull();
  });

  it("sends agent_id on create only when set", () => {
    expect(buildPayloadFromForm({ client_id: 1, agent_id: 4 }, false).agent_id).toBe(4);
    expect(buildPayloadFromForm({ client_id: 1, agent_id: null }, false)).not.toHaveProperty("agent_id");
  });

  it("sends agent_id on update when changed or cleared", () => {
    const changed = buildPayloadFromForm({ client_id: 1, agent_id: 5 }, true, { client_id: 1, agent_id: 4 });
    expect(changed.agent_id).toBe(5);
    const cleared = buildPayloadFromForm({ client_id: 1, agent_id: null }, true, { client_id: 1, agent_id: 4 });
    expect(cleared.agent_id).toBe(false);
    const same = buildPayloadFromForm({ client_id: 1, agent_id: 4 }, true, { client_id: 1, agent_id: 4 });
    expect(same).not.toHaveProperty("agent_id");
  });
});
