import {
  CHRISTMAS_THEME_KEY,
  CHRISTMAS_BANNER_KEY,
  dismissChristmasBanner,
  getGreetingYear,
  isChristmasBannerDismissed,
  isChristmasSeason,
  readChristmasThemeEnabled,
  writeChristmasThemeEnabled,
} from "./christmasTheme";

describe("christmasTheme storage", () => {
  beforeEach(() => {
    localStorage.clear();
    jest.restoreAllMocks();
  });

  test("defaults to enabled", () => {
    expect(readChristmasThemeEnabled()).toBe(true);
  });

  test("round-trips off and on", () => {
    writeChristmasThemeEnabled(false);
    expect(localStorage.getItem(CHRISTMAS_THEME_KEY)).toBe("off");
    expect(readChristmasThemeEnabled()).toBe(false);

    writeChristmasThemeEnabled(true);
    expect(localStorage.getItem(CHRISTMAS_THEME_KEY)).toBeNull();
    expect(readChristmasThemeEnabled()).toBe(true);
  });

  test("every key uses the prefs: prefix so it survives the boot wipe", () => {
    [CHRISTMAS_THEME_KEY, CHRISTMAS_BANNER_KEY].forEach((key) => {
      expect(key.startsWith("prefs:")).toBe(true);
    });
  });

  test("greeting year looks forward in December only", () => {
    expect(getGreetingYear(new Date(2026, 11, 2))).toBe(2027);
    expect(getGreetingYear(new Date(2026, 11, 31))).toBe(2027);
    expect(getGreetingYear(new Date(2027, 0, 3))).toBe(2027);
    expect(getGreetingYear(new Date(2026, 5, 15))).toBe(2026);
  });

  test("banner dismissal is remembered per greeting year", () => {
    expect(isChristmasBannerDismissed(2027)).toBe(false);
    dismissChristmasBanner(2027);
    expect(isChristmasBannerDismissed(2027)).toBe(true);
    expect(isChristmasBannerDismissed(2028)).toBe(false);
  });

  test("falls back safely when storage throws", () => {
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readChristmasThemeEnabled()).toBe(true);
    expect(isChristmasBannerDismissed(2027)).toBe(false);
    expect(() => writeChristmasThemeEnabled(false)).not.toThrow();
    expect(() => dismissChristmasBanner(2027)).not.toThrow();
  });
  it("runs from 1 December to 3 January each year", () => {
    expect(isChristmasSeason(new Date(2026, 10, 30))).toBe(false);
    expect(isChristmasSeason(new Date(2026, 11, 1))).toBe(true);
    expect(isChristmasSeason(new Date(2026, 11, 31))).toBe(true);
    expect(isChristmasSeason(new Date(2027, 0, 3))).toBe(true);
    expect(isChristmasSeason(new Date(2027, 0, 4))).toBe(false);
    expect(isChristmasSeason(new Date(2027, 6, 15))).toBe(false);
  });
});
