import { filterRowsBySoNumber, sortRowsByViaHub1 } from "./clientStockRows";

const rows = [
  { id: 1, soNumber: "SO-10", viaHub1: "Singapore" },
  { id: 2, soNumber: "-", viaHub1: "Dubai" },
  { id: 3, soNumber: "SO-11", viaHub1: "-" },
  { id: 4, soNumber: "so-10b", viaHub1: "Dubai" },
];

describe("filterRowsBySoNumber", () => {
  it("returns all rows with no filter", () => {
    expect(filterRowsBySoNumber(rows, {})).toBe(rows);
  });
  it("keeps only rows with an SO number", () => {
    expect(filterRowsBySoNumber(rows, { onlyWithSo: true }).map((r) => r.id)).toEqual([1, 3, 4]);
  });
  it("matches text case-insensitively and drops rows without SO", () => {
    expect(filterRowsBySoNumber(rows, { soNumber: " SO-10 " }).map((r) => r.id)).toEqual([1, 4]);
  });
});

describe("sortRowsByViaHub1", () => {
  it("sorts A-Z, empty last, stable, without mutating", () => {
    const sorted = sortRowsByViaHub1(rows);
    expect(sorted.map((r) => r.id)).toEqual([2, 4, 1, 3]);
    expect(rows[0].id).toBe(1);
  });
});
