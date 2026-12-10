import { BULK_MAX_IDS } from "./ledgerBulkEdit";
import { buildLedgerBulkRetryRequests, getFailedBulkIds } from "./ledgerBulkDraft";

const splitIds = (ids, size) => {
  const limit = Math.max(1, Math.floor(Number(size)) || BULK_MAX_IDS);
  const list = Array.isArray(ids) ? ids : [];
  const chunks = [];
  for (let i = 0; i < list.length; i += limit) chunks.push(list.slice(i, i + limit));
  return chunks;
};

// Sends a bulk "Set same value" in chunks, one call after another (never parallel).
// call({ ids, values }) is injected (the screen passes bulkUpdateLedgerCosts / Invoices) and may throw.
// onProgress({ done, total }) fires before the first chunk (done 0) and after each chunk; done = ids handled so far.
// Resolves to { updated_count, ids, updated_fields, failedIds }:
// ids are those the server confirmed. The first chunk that throws stops the run (each call is all-or-nothing):
// failedIds are the ids of that chunk, every id not sent yet, and ids a chunk did not confirm. Earlier chunks stay saved.
export const runBulkInChunks = async ({ ids, values, call, chunkSize = BULK_MAX_IDS, onProgress }) => {
  const chunks = splitIds(ids, chunkSize);
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const report = (done) => {
    if (typeof onProgress === "function") onProgress({ done, total });
  };
  const confirmed = [];
  const failedIds = [];
  const fields = [];
  let updatedCount = 0;
  let done = 0;
  report(0);
  for (const chunk of chunks) {
    const payload = { ids: chunk, values };
    try {
      const res = await call(payload);
      const missing = getFailedBulkIds(payload, res);
      if (Array.isArray(res?.ids)) {
        const ok = new Set(res.ids.map(String));
        confirmed.push(...chunk.filter((id) => ok.has(String(id))));
      } else {
        confirmed.push(...chunk);
      }
      failedIds.push(...missing);
      updatedCount += Number.isFinite(Number(res?.updated_count)) ? Number(res.updated_count) : chunk.length - missing.length;
      (Array.isArray(res?.updated_fields) ? res.updated_fields : []).forEach((f) => {
        if (!fields.includes(f)) fields.push(f);
      });
    } catch {
      failedIds.push(...chunks.flat().slice(done));
      break;
    }
    done += chunk.length;
    report(done);
  }
  return { updated_count: updatedCount, ids: confirmed, updated_fields: fields, failedIds };
};

// When every id failed because a call threw, rethrow that error so the caller's normal error path runs
// (same as a single request). On a partial failure the reason (message/status) is attached to the result so the
// draft keeps it; otherwise return the result unchanged. `message` is the readable text of lastError.
export const throwIfAllFailed = (result, total, lastError, message) => {
  if (lastError && result?.failedIds?.length === total) throw lastError;
  if (lastError && result?.failedIds?.length) {
    const status = lastError.response?.status ?? lastError.status;
    return { ...result, message: message || lastError.message, status: typeof status === "number" ? status : null };
  }
  return result;
};

// Retry requests for a draft: same values, failed ids split into chunks of at most chunkSize.
export const buildChunkedBulkRetryRequests = (api, payload, failedIds, chunkSize = BULK_MAX_IDS) =>
  splitIds(failedIds ?? payload?.ids, chunkSize).flatMap((chunk) =>
    buildLedgerBulkRetryRequests(api, payload, chunk)
  );
