import { mapWithConcurrency } from "./mapWithConcurrency";
import {
  STOCK_IDS_CHUNK_SIZE,
  STOCK_IDS_CONCURRENCY,
  chunkIds,
  pickRequestedRows,
} from "./stockSelection";

// Loads stock rows by id in chunks (`ids` filter of GET /api/stock/list, see stockSelection.js gate).
// fetchPage(params) is injected (the screen passes getStockListApi).
// Resolves to { rows, missingIds, unsupported, errors }.
export const loadStockItemsByIds = async ({
  ids,
  fetchPage,
  sortBy,
  chunkSize = STOCK_IDS_CHUNK_SIZE,
  concurrency = STOCK_IDS_CONCURRENCY,
}) => {
  const chunks = chunkIds(ids, chunkSize);
  const results = await mapWithConcurrency(chunks, concurrency, (chunk) => {
    const params = { ids: chunk, active: "all", page: 1, page_size: chunk.length };
    if (sortBy) params.sort_by = sortBy;
    return fetchPage(params);
  });

  const rows = [];
  const missingIds = [];
  const errors = [];
  let unsupported = false;
  results.forEach((result, index) => {
    const chunk = chunks[index];
    if (!result.ok) {
      errors.push(result.error);
      missingIds.push(...chunk);
      return;
    }
    const picked = pickRequestedRows(result.value?.stock_list, chunk);
    if (picked.unexpected) unsupported = true;
    rows.push(...picked.rows);
    missingIds.push(...picked.missingIds);
  });

  if (unsupported) console.warn("Stock list ignored the ids filter; using saved copies of the selected rows.");
  return { rows, missingIds, unsupported, errors };
};

// Text for the View Selected error alert. The API layer already turns the backend message
// (e.g. HTTP 400 "ids must be a comma separated list of numbers.") into Error.message.
export const describeStockLoadErrors = (errors) => {
  const base = "Could not load the latest rows.";
  const first = (Array.isArray(errors) ? errors : []).find((err) => err && err.message);
  const detail = first ? String(first.message).trim() : "";
  return detail ? `${base} ${detail} Showing saved copies of the selected items.` : `${base} Showing saved copies of the selected items.`;
};

export default loadStockItemsByIds;
