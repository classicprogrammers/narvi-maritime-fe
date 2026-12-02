import { useSyncExternalStore } from "react";
import {
  isChristmasSeason,
  readChristmasThemeEnabled,
  writeChristmasThemeEnabled,
} from "utils/christmasTheme";

// Tiny shared store so the login page, client layout, staging bar and toggle
// button all switch together. No Provider needed. The snapshot object is only
// replaced when something changes, so React sees a stable value between renders.
// "enabled" is what the pages use: inside the season AND not switched off by the user.
const buildState = (userEnabled) => ({
  inSeason: isChristmasSeason(),
  userEnabled,
  enabled: isChristmasSeason() && userEnabled,
});
let state = buildState(readChristmasThemeEnabled());
const listeners = new Set();

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const getSnapshot = () => state;

const update = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
};

export const setChristmasThemeEnabled = (next) => {
  const userEnabled = Boolean(next);
  writeChristmasThemeEnabled(userEnabled);
  update(buildState(userEnabled));
};

export default function useChristmasTheme() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return {
    enabled: snapshot.enabled,
    inSeason: snapshot.inSeason,
    userEnabled: snapshot.userEnabled,
    setEnabled: setChristmasThemeEnabled,
  };
}
