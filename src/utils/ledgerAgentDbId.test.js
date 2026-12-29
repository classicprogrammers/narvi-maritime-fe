import { agentPickerLabel, withAgentDbId } from "./ledgerDisplay";

describe("Cost DB agent picker label", () => {
  it("shows the Agent ID with its DB ID", () => {
    expect(agentPickerLabel({ id: 99, label: "Jady PVG" })).toBe("Jady PVG · DB 99");
    expect(agentPickerLabel({ id: "99", name: "Jady PVG" })).toBe("Jady PVG · DB 99");
  });

  it("adds nothing when there is no label or no id", () => {
    expect(withAgentDbId("", 99)).toBe("");
    expect(withAgentDbId("Jady PVG", "")).toBe("Jady PVG");
    expect(withAgentDbId("Jady PVG", undefined)).toBe("Jady PVG");
  });
});
