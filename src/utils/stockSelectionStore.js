import { createEmptySelection } from "./stockSelection";

// In-memory store (spec 014): survives in-app navigation, gone on reload and on logout.
const store = new Map();

// variant "stocks" | "main-db", tab 0 = view/edit, 1 = client view
export const getStockSelectionScope = (variant, tab = 0) => {
  const name = variant === "main-db" ? "main-db" : "stocks";
  if (Number(tab) === 1) return "stocks:client";
  return `${name}:view`;
};

const copyState = (state) => ({
  ids: [...state.ids],
  snapshots: { ...state.snapshots },
  isViewingSelected: Boolean(state.isViewingSelected),
});

export const readStockSelection = (scope) => {
  const state = store.get(scope);
  return state ? copyState(state) : createEmptySelection();
};

export const writeStockSelection = (scope, state) => {
  if (!state || !Array.isArray(state.ids) || state.ids.length === 0) {
    store.delete(scope);
    return;
  }
  store.set(scope, copyState(state));
};

// No scope clears all of them
export const clearStockSelection = (scope) => {
  if (scope == null) store.clear();
  else store.delete(scope);
};
