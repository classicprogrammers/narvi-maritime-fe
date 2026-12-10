import {
  LEDGER_FETCH_ALL_MAX,
  LEDGER_SELECTION_MAX,
  canFetchAll,
  mergeSelection,
  selectableIds,
} from "./ledgerSelection";

describe("selectableIds", () => {
  const cancelled = (r) => r.state === "cancelled";

  it("drops cancelled rows, duplicates and rows without id, keeping order", () => {
    const records = [
      { id: 3 },
      { id: 1, state: "cancelled" },
      { id: 2 },
      { id: 3 },
      { id: null },
      null,
    ];
    expect(selectableIds(records, cancelled)).toEqual([3, 2]);
  });

  it("handles bad input", () => {
    expect(selectableIds(undefined, cancelled)).toEqual([]);
    expect(selectableIds([{ id: 1 }])).toEqual([1]);
  });
});

describe("mergeSelection", () => {
  it("appends new ids after the existing selection and dedupes", () => {
    expect(mergeSelection([5, 1], [1, 2, 5, 3, 2], 10)).toEqual({
      ids: [5, 1, 2, 3],
      added: 2,
      rejected: 0,
    });
  });

  it("allows exactly the max", () => {
    const res = mergeSelection([1], [2, 3], 3);
    expect(res.ids).toEqual([1, 2, 3]);
    expect(res.rejected).toBe(0);
  });

  it("adds nothing above the max and keeps the earlier selection", () => {
    expect(mergeSelection([1, 2], [3, 4], 3)).toEqual({ ids: [1, 2], added: 0, rejected: 2 });
  });

  it("uses LEDGER_SELECTION_MAX by default", () => {
    const ids = Array.from({ length: LEDGER_SELECTION_MAX + 1 }, (_, i) => i + 1);
    expect(mergeSelection([], ids).added).toBe(0);
    expect(mergeSelection([], ids.slice(1)).added).toBe(LEDGER_SELECTION_MAX);
  });

  it("treats string and number ids as the same", () => {
    expect(mergeSelection(["1"], [1, 2], 5).ids).toEqual(["1", 2]);
  });
});

describe("canFetchAll", () => {
  it("needs a filter", () => {
    expect(canFetchAll({ hasFilters: false, totalCount: 10 })).toEqual({ allowed: false, reason: "no-filter" });
    expect(canFetchAll()).toEqual({ allowed: false, reason: "no-filter" });
  });

  it("blocks above the max only", () => {
    expect(canFetchAll({ hasFilters: true, totalCount: LEDGER_FETCH_ALL_MAX })).toEqual({ allowed: true, reason: null });
    expect(canFetchAll({ hasFilters: true, totalCount: LEDGER_FETCH_ALL_MAX + 1 })).toEqual({
      allowed: false,
      reason: "too-many",
    });
  });

  it("allows an unknown total", () => {
    expect(canFetchAll({ hasFilters: true, totalCount: undefined }).allowed).toBe(true);
  });
});
