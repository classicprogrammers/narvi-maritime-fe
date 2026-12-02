// Saved choices for the client portal Christmas theme.
// The "prefs:" prefix survives the boot-time storage wipe (see authStorage.js).
export const CHRISTMAS_THEME_KEY = "prefs:christmasTheme";
export const CHRISTMAS_BANNER_KEY = "prefs:christmasBannerDismissed";


// Storage can be missing or throw (private window, blocked site data), so every access is guarded.
const safeGet = (key) => {
  try {
    return window.localStorage.getItem(key);
  } catch (error) {
    return null;
  }
};
const safeSet = (key, value) => {
  try {
    window.localStorage.setItem(key, value);
  } catch (error) {
    // ignore: the in-memory choice still applies for this visit
  }
};
const safeRemove = (key) => {
  try {
    window.localStorage.removeItem(key);
  } catch (error) {
    // ignore
  }
};

// Theme is ON unless the user switched it off.
export const readChristmasThemeEnabled = () => safeGet(CHRISTMAS_THEME_KEY) !== "off";

export const writeChristmasThemeEnabled = (enabled) => {
  if (enabled) safeRemove(CHRISTMAS_THEME_KEY);
  else safeSet(CHRISTMAS_THEME_KEY, "off");
};

// The greeting looks forward: December wishes the coming year, January the current one.
export const getGreetingYear = (date = new Date()) =>
  date.getMonth() === 11 ? date.getFullYear() + 1 : date.getFullYear();

// The theme runs automatically every year from 1 December to 3 January (inclusive).
export const isChristmasSeason = (date = new Date()) => {
  const month = date.getMonth();
  return month === 11 || (month === 0 && date.getDate() <= 3);
};

// Banner dismissal is remembered per greeting year, so it returns next season.
export const isChristmasBannerDismissed = (year) => safeGet(CHRISTMAS_BANNER_KEY) === String(year);
export const dismissChristmasBanner = (year) => safeSet(CHRISTMAS_BANNER_KEY, String(year));
