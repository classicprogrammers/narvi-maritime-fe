import {
  changeRatio,
  formatChange,
  previousYearKey,
  previousYearLabel,
  previousYearRanges,
  sharedAxis,
  shiftYearBack,
} from "./ledgerDashboardCompare";

const today = new Date(2026, 11, 24);

test("shiftYearBack keeps the end of February", () => {
  expect(shiftYearBack("2027-02-28")).toBe("2026-02-28");
  expect(shiftYearBack("2025-02-28")).toBe("2024-02-29");
  expect(shiftYearBack("2024-02-29")).toBe("2023-02-28");
});

test("a year in progress is compared up to the end of the current month", () => {
  expect(previousYearRanges("2026-03-01", "2027-02-28", today)).toEqual({
    full: { date_from: "2025-03-01", date_to: "2026-02-28" },
    comparable: { date_from: "2025-03-01", date_to: "2025-12-31" },
    isPartial: true,
  });
});

test("a finished period is compared in full, a future one not at all", () => {
  const done = previousYearRanges("2025-03-01", "2026-02-28", today);
  expect(done.comparable).toEqual(done.full);
  expect(done.isPartial).toBe(false);
  expect(previousYearRanges("2027-03-01", "2028-02-29", today).comparable).toBeNull();
});

test("previousYearKey moves the year of month and quarter keys", () => {
  expect(previousYearKey("2026-03")).toBe("2025-03");
  expect(previousYearKey("2026-Q4")).toBe("2025-Q4");
  expect(previousYearKey("total")).toBe("total");
});

test("previousYearLabel names the FY only for a full FY", () => {
  expect(previousYearLabel("2026-03-01", "2027-02-28")).toBe("FY 2025/26");
  expect(previousYearLabel("2026-04-01", "2026-06-30")).toBe("Previous year");
});

test("change against the previous year", () => {
  expect(formatChange(changeRatio(150, 100))).toBe("+50.0%");
  expect(formatChange(changeRatio(50, 100))).toBe("-50.0%");
  expect(formatChange(changeRatio(10, 0))).toBe("—");
});

test("sharedAxis covers negative and positive values with round steps", () => {
  expect(sharedAxis([0, 93000])).toEqual({ min: 0, max: 100000, tickAmount: 5 });
  const axis = sharedAxis([-12000, 40000]);
  expect(axis.min).toBeLessThanOrEqual(-12000);
  expect(axis.max).toBeGreaterThanOrEqual(40000);
  expect(sharedAxis([])).toEqual({ min: 0, max: 1, tickAmount: 1 });
});
