import { getSoAgent, isSoAgentMismatch } from "./ledgerCostUtils";

describe("SO agent on cost rows", () => {
  it("reads the agent from a shipping order or a cost row", () => {
    expect(getSoAgent({ agent_id: { id: 8, name: "AG1 X", company: "One" } })).toEqual({
      id: 8,
      name: "AG1 X",
    });
    expect(getSoAgent({ so_agent_id: { id: 8, name: "AG1 X" }, so_agent: "AG1 X" })).toEqual({
      id: 8,
      name: "AG1 X",
    });
  });

  it("returns null when the SO has no agent", () => {
    expect(getSoAgent({ agent_id: false })).toBeNull();
    expect(getSoAgent({ so_agent_id: false, agent_id: { id: 3, name: "Cost agent" } })).toBeNull();
    expect(getSoAgent(null)).toBeNull();
  });

  it("flags a mismatch only when both agents are set and differ", () => {
    const so = { id: 8, name: "A" };
    expect(isSoAgentMismatch(so, 9)).toBe(true);
    expect(isSoAgentMismatch(so, "8")).toBe(false);
    expect(isSoAgentMismatch(so, "")).toBe(false);
    expect(isSoAgentMismatch(null, 9)).toBe(false);
  });
});
