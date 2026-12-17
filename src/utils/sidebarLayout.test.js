import { isSmallDesktop, SIDEBAR_AUTO_COLLAPSE_BELOW_PX } from "./sidebarLayout";

describe("isSmallDesktop", () => {
  it("is true below the limit and false at or above it", () => {
    expect(isSmallDesktop(1280)).toBe(true);
    expect(isSmallDesktop(SIDEBAR_AUTO_COLLAPSE_BELOW_PX - 1)).toBe(true);
    expect(isSmallDesktop(SIDEBAR_AUTO_COLLAPSE_BELOW_PX)).toBe(false);
    expect(isSmallDesktop(1920)).toBe(false);
  });
});
