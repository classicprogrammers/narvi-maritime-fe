import { isArchiveStockStatus, normalizeStockStatusKey } from "../constants/stockStatus";

// Pure helpers for the Stocklist selection that spans several searches (spec 014).
// Selection state: { ids: key[] (pick order), snapshots: { [key]: row }, isViewingSelected: boolean }
// A key is the numeric `id`, or `stock_item_id:<value>` for rows without a numeric id (tab 1 fallback).
// Only numeric keys are ever sent to the API as `ids`.

export const STOCK_SELECTION_MAX = 500;
export const STOCK_EDIT_MAX = 100;
export const STOCK_IDS_CHUNK_SIZE = 100;
export const STOCK_IDS_CONCURRENCY = 2;
// PROPOSED: the `ids` filter on GET /api/stock/list is not confirmed by the backend yet.
// Flip to true only after the backend confirms (spec 014, T10).
export const STOCK_LIST_IDS_FILTER_ENABLED = false;

export const createEmptySelection = () => ({ ids: [], snapshots: {}, isViewingSelected: false });

// Positive integer or null
export const normalizeStockId = (value) => {
  if (value == null || typeof value === "boolean") return null;
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) return null;
  const num = Number(text);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
};

const STOCK_ITEM_KEY_PREFIX = "stock_item_id:";

const normalizeSelectionKey = (value) => {
  if (typeof value === "string" && value.startsWith(STOCK_ITEM_KEY_PREFIX) && value.length > STOCK_ITEM_KEY_PREFIX.length) return value;
  return normalizeStockId(value);
};

// Selection key of a row: numeric `id`, else `stock_item_id:<stock_item_id>`, else null
export const getStockRowKey = (row) => {
  const id = normalizeStockId(row?.id);
  if (id != null) return id;
  const itemId = row?.stock_item_id;
  if (itemId == null || typeof itemId === "object") return null;
  const text = String(itemId).trim();
  return text ? `${STOCK_ITEM_KEY_PREFIX}${text}` : null;
};

const getRowId = getStockRowKey;

// Adds rows in pick order (deduped, capped at max). Returns { state, added, skipped }.
export const addToSelection = (state, rows, max = STOCK_SELECTION_MAX) => {
  const base = state || createEmptySelection();
  const ids = [...base.ids];
  const snapshots = { ...base.snapshots };
  const known = new Set(ids);
  let added = 0;
  let skipped = 0;
  (Array.isArray(rows) ? rows : []).forEach((row) => {
    const id = getRowId(row);
    if (id == null) return;
    if (known.has(id)) {
      // Already selected: only refresh the copy
      snapshots[id] = row;
      return;
    }
    if (ids.length >= max) {
      skipped += 1;
      return;
    }
    known.add(id);
    ids.push(id);
    snapshots[id] = row;
    added += 1;
  });
  return { state: { ...base, ids, snapshots }, added, skipped };
};

// Removes ids and their snapshots; View Selected ends when nothing is left.
export const removeFromSelection = (state, idsToRemove) => {
  const base = state || createEmptySelection();
  const drop = new Set((Array.isArray(idsToRemove) ? idsToRemove : []).map(normalizeSelectionKey).filter((id) => id != null));
  const ids = base.ids.filter((id) => !drop.has(id));
  const snapshots = {};
  ids.forEach((id) => {
    if (base.snapshots[id] !== undefined) snapshots[id] = base.snapshots[id];
  });
  return {
    ...base,
    ids,
    snapshots,
    isViewingSelected: ids.length === 0 ? false : base.isViewingSelected,
  };
};

// Replaces the stored copy of rows that are already selected. Same object when nothing changed.
export const refreshSnapshots = (state, rows) => {
  if (!state || !Array.isArray(rows) || rows.length === 0) return state;
  const selected = new Set(state.ids);
  let snapshots = null;
  rows.forEach((row) => {
    const id = getRowId(row);
    if (id == null || !selected.has(id)) return;
    if ((snapshots || state.snapshots)[id] === row) return;
    if (!snapshots) snapshots = { ...state.snapshots };
    snapshots[id] = row;
  });
  return snapshots ? { ...state, snapshots } : state;
};

// Arrays of at most `size` valid ids, order kept
export const chunkIds = (ids, size = STOCK_IDS_CHUNK_SIZE) => {
  const limit = Math.floor(Number(size));
  if (!Number.isFinite(limit) || limit < 1) return [];
  const valid = (Array.isArray(ids) ? ids : []).map(normalizeStockId).filter((id) => id != null);
  const chunks = [];
  for (let i = 0; i < valid.length; i += limit) chunks.push(valid.slice(i, i + limit));
  return chunks;
};

// Keeps only requested rows (in pick order). unexpected = a row came back that was not requested,
// or more rows than ids (the backend ignored the filter).
export const pickRequestedRows = (rows, ids) => {
  const list = Array.isArray(rows) ? rows : [];
  const requested = (Array.isArray(ids) ? ids : []).map(normalizeStockId).filter((id) => id != null);
  const requestedSet = new Set(requested);
  const byId = new Map();
  let unexpected = list.length > requested.length;
  list.forEach((row) => {
    const id = getRowId(row);
    if (id == null || !requestedSet.has(id)) {
      unexpected = true;
      return;
    }
    if (!byId.has(id)) byId.set(id, row);
  });
  const picked = [];
  const missingIds = [];
  requested.forEach((id) => {
    if (byId.has(id)) {
      picked.push(byId.get(id));
      byId.delete(id);
    } else if (!picked.some((row) => getRowId(row) === id)) {
      missingIds.push(id);
    }
  });
  return { rows: picked, missingIds, unexpected };
};

const toRowMap = (rows) => {
  const map = new Map();
  (Array.isArray(rows) ? rows : []).forEach((row) => {
    const id = getRowId(row);
    if (id != null && !map.has(id)) map.set(id, row);
  });
  return map;
};

// Rows for the selected ids in pick order. Priority fetched > loaded > snapshot.
export const resolveSelectedItems = (ids, { loaded, fetched, snapshots } = {}) => {
  const fetchedMap = toRowMap(fetched);
  const loadedMap = toRowMap(loaded);
  const snaps = snapshots || {};
  const items = [];
  const missingIds = [];
  const seen = new Set();
  (Array.isArray(ids) ? ids : []).forEach((value) => {
    const id = normalizeSelectionKey(value);
    if (id == null || seen.has(id)) return;
    seen.add(id);
    const row = fetchedMap.get(id) || loadedMap.get(id) || snaps[id];
    if (row) items.push(row);
    else missingIds.push(id);
  });
  return { items, missingIds };
};

// Splits items that are now on a Shipping/Delivery Instruction or archived
export const classifySelectedItems = (items) => {
  const onInstruction = [];
  const archived = [];
  (Array.isArray(items) ? items : []).forEach((item) => {
    const raw = item?.stock_status ?? item?.status;
    const key = normalizeStockStatusKey(raw);
    if (/^on_(a_)?(shipping|delivery)/.test(key)) onInstruction.push(item);
    else if (isArchiveStockStatus(raw)) archived.push(item);
  });
  return { onInstruction, archived };
};

export const formatSelectionLabel = (total, onPage) => {
  const base = `${total} selected`;
  return onPage < total ? `${base} (${onPage} on this page)` : base;
};

export const validateEditSelection = (count) => {
  if (count > STOCK_EDIT_MAX) {
    return `Edit supports up to ${STOCK_EDIT_MAX} items. Clear some rows.`;
  }
  return null;
};
