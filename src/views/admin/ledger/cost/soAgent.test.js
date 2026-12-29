import { getSoAgent } from "./ledgerCostUtils";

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
});
