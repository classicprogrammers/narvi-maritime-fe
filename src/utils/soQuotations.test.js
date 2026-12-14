import { quotationVesselName, readQuotations } from "./soQuotations";

describe("readQuotations", () => {
  it("returns the list or an empty array", () => {
    expect(readQuotations({ quotations: [{ id: 1 }, null, "x"] })).toEqual([{ id: 1 }]);
    expect(readQuotations({})).toEqual([]);
    expect(readQuotations(null)).toEqual([]);
  });
});

describe("quotationVesselName", () => {
  const vessels = [{ id: 4, name: "MV Alpha" }];
  it("handles object, id and missing vessel", () => {
    expect(quotationVesselName({ vessel_id: { id: 4, name: "X" } }, vessels)).toBe("X");
    expect(quotationVesselName({ vessel_id: 4 }, vessels)).toBe("MV Alpha");
    expect(quotationVesselName({ vessel_id: false }, vessels)).toBe("");
    expect(quotationVesselName({ vessel_id: 9 }, vessels)).toBe("");
  });
});
