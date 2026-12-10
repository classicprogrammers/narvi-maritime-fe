import { mapWithConcurrency } from "./mapWithConcurrency";
import { chunkIds } from "./stockSelection";

export const LEDGER_LOAD_CHUNK_SIZE = 100;
export const LEDGER_LOAD_CONCURRENCY = 3;

const toRecords = (res) => (Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : []);

// Loads ledger records by id in chunks (GET ?ids=a,b&page_size=n, same call the edit tables use).
// fetchPage({ ids, page_size }) is injected (the screen passes getLedgerCosts / getLedgerInvoices).
// Resolves to { byId, failedIds }: byId maps String(id) -> record for returned records; failedIds are the
// ids of chunks whose request threw (the screen loads those one by one). Ids a chunk did not return are
// neither in byId nor failedIds ("Record not found", see pickRecordsByIds).
// onProgress(loadedCount) fires after each chunk finishes.
export const loadLedgerRecordsByIds = async ({
  ids,
  fetchPage,
  chunkSize = LEDGER_LOAD_CHUNK_SIZE,
  concurrency = LEDGER_LOAD_CONCURRENCY,
  onProgress,
}) => {
  const chunks = chunkIds(ids, chunkSize);
  let loaded = 0;
  const results = await mapWithConcurrency(chunks, concurrency, async (chunk) => {
    const res = await fetchPage({ ids: chunk, page_size: chunk.length });
    loaded += chunk.length;
    if (typeof onProgress === "function") onProgress(loaded);
    return res;
  });

  const byId = {};
  const failedIds = [];
  results.forEach((result, index) => {
    if (!result.ok) {
      failedIds.push(...chunks[index]);
      return;
    }
    toRecords(result.value).forEach((record) => {
      if (record?.id != null) byId[String(record.id)] = record;
    });
  });
  return { byId, failedIds };
};

export default loadLedgerRecordsByIds;
