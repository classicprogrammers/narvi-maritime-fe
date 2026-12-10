// Select-all / Fetch-all limits for the Cost DB and Invoice DB lists (spec 015).
export const LEDGER_SELECTION_MAX = 2000;
export const LEDGER_FETCH_ALL_MAX = 2000;

// Ids of records that can be ticked (cancelled rows dropped), first occurrence order, no duplicates.
export const selectableIds = (records, isCancelled) => {
  const seen = new Set();
  const ids = [];
  (Array.isArray(records) ? records : []).forEach((record) => {
    if (record?.id == null || record.id === "") return;
    if (typeof isCancelled === "function" && isCancelled(record)) return;
    const key = String(record.id);
    if (seen.has(key)) return;
    seen.add(key);
    ids.push(record.id);
  });
  return ids;
};

// Adds `ids` after `prev` (existing order first, duplicates ignored).
// When the merged selection would exceed `max`, nothing is added:
// { ids: prev (deduped), added: 0, rejected: number of new ids refused }.
export const mergeSelection = (prev, ids, max = LEDGER_SELECTION_MAX) => {
  const current = [];
  const seen = new Set();
  (Array.isArray(prev) ? prev : []).forEach((id) => {
    const key = String(id);
    if (seen.has(key)) return;
    seen.add(key);
    current.push(id);
  });
  const fresh = [];
  (Array.isArray(ids) ? ids : []).forEach((id) => {
    const key = String(id);
    if (seen.has(key)) return;
    seen.add(key);
    fresh.push(id);
  });
  if (current.length + fresh.length > max) {
    return { ids: current, added: 0, rejected: fresh.length };
  }
  return { ids: [...current, ...fresh], added: fresh.length, rejected: 0 };
};

// Fetch all needs an active filter/search and a known total within the max.
// reason: "no-filter" | "too-many" | null
export const canFetchAll = ({ hasFilters, totalCount, max = LEDGER_FETCH_ALL_MAX } = {}) => {
  if (!hasFilters) return { allowed: false, reason: "no-filter" };
  if (Number(totalCount) > max) return { allowed: false, reason: "too-many" };
  return { allowed: true, reason: null };
};
