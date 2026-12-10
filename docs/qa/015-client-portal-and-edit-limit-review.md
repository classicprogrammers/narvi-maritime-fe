# Review 015 Part A + TB1 (Verifier)

Verdict: **FAIL** (2 medium fixes needed, both small; no high-severity bugs in 015 code)

Scope reviewed: working tree vs `staging` (HEAD == staging, all 015 changes uncommitted). Feature 014 files ignored except where they block the gate.

## Gate
- `npm run check`: **fails at lint:changed**, 58 errors, all in `src/views/admin/stock-list/Stocks.jsx` (feature 014: `import/first` and `no-undef` for `paginatedStock`, `currentPage`, `setCurrentPage`, `totalPages`, `itemsPerPage`, `startIndex`, `endIndex` around L7632-7732). Not a 015 problem, but the gate cannot pass until 014 is fixed. The `no-undef` ones would throw at runtime if that JSX path renders.
- ESLint on the 015 files only: 0 errors, 3 warnings, all pre-existing (`invoice/index.jsx:255 mutedColor`, `ClientStockReportView.jsx:528,1005`). QA bug B1 (unused `pickRecordsByIds`) is fixed.
- `npm run test:ci`: 93 suites pass, 864 tests pass, 4 skipped.
- `npm run build`: succeeds.

## Findings (by severity)

### Medium
1. `src/views/admin/ledger/cost/index.jsx:1499` - Cost DB shows "Select all N matching" while the list is loading. Invoice DB does not, because its bar sits inside the `isLoading ? ... :` branch. With Fetch all on (`useLoaded = useAll`), if the user changes a filter and clicks Select all before the new response arrives, the hook takes ids from the old `records` and checks the cap against the old `totalCount`. The filter-change clear effect (L505-525) has already run, so nothing clears these stale ids. They stay selected after the new rows render, and "Set same value" or "Edit selected" then acts on records outside the current filter. - Fix: pass `isDisabled={isLoading}` to `LedgerSelectAllButton` on the Cost screen. You could also add the same guard in `useLedgerSelectAll`.
2. `src/views/admin/ledger/cost/index.jsx:696` and `src/views/admin/ledger/invoice/index.jsx:579` (with `src/utils/ledgerBulkChunks.js:45`) - this is a regression for bulk edits of 500 or fewer records (AC11 requires identical behaviour). `runBulkInChunks` swallows every chunk error, so `call()` never throws. When the single request fails, `saveWithDraftCore` now saves the draft through the `isFailure(result)` branch with `describeDraftError(result)`. The result object `{updated_count, ids, updated_fields, failedIds}` has no message or status, so the Drafts entry shows the fallback "Save failed" with `status: null`. Before this change it showed the API error message and HTTP status. The modal error text is still right, because it comes from `lastError`. - Fix: in `call()`, after `runBulkInChunks`, if `lastError && res.failedIds.length === payload.ids.length`, `throw lastError`. `saveWithDraftCore` then saves the real error and rethrows, and the existing `catch` shows it (same flow as before). The `failedCount >= payload.ids.length` branch can then go.

### Low
3. `src/views/admin/ledger/invoice/index.jsx:713` - `fetchAllRecords` spreads `summaryFilters`, which leaves out `state` (the summary endpoint ignores it). The list request sends `state: showCancelled ? "all" : "active"`, so AC5 ("params match the list's filters and sort") is not strictly met, and QA's "same keys" note is wrong for Invoice. The ids that end up selected are the same, because `selectableIds` drops cancelled rows anyway. The difference is extra payload when the backend default is `all`. - Fix: add `state: showCancelled ? "all" : "active"` to the call and `showCancelled` to the deps (Cost already gets this through its `summaryFilters`).
4. `src/components/ledger/LedgerBulkEditModal.jsx:206` - for 500 or fewer ids the button now reads "Updating 0 of 300..." (then "300 of 300") instead of "Updating...", because `onProgress` fires `{done: 0, total}` for a single chunk too. This is a small visible change against "identical to today". - Fix: show the progress text only when `progress.total > BULK_MAX_IDS` (or when `isChunked`).
5. `src/components/ledger/LedgerFetchAllSwitch.jsx:20` - when the switch is disabled for "too-many", the inner `FetchAllSwitch` still shows its helper text "Apply a filter to enable fetch all" (`FetchAllSwitch.jsx:23`), even though a filter is applied. Only the hover tooltip gives the real reason. This conflicts with the spec's "use FetchAllSwitch as is", so it is a note only. - Fix (optional): accept it, or add an optional `disabledText` prop to `FetchAllSwitch`.

## Checked, no issue found
- Chunk boundaries: `runBulkInChunks` tests 500 (one call), 1340 (500/500/340, sequential, progress) and a thrown middle chunk. Retry requests are 500 or fewer each (`buildChunkedBulkRetryRequests`). `draftRetry.js` runs multi-request drafts in order and drops the ones that succeeded. `validateBulkSelection(ids, max)` defaults to `BULK_MAX_IDS`, so other callers are unchanged.
- Edit load: `loadLedgerRecordsByIds` (chunks of 100, concurrency 3). Only the ids of failed chunks fall back to one-by-one loading. Rows are rebuilt in `targetIds` order. Ids that were not returned become "Record not found". The loaded count is correct (failed chunks are not counted twice).
- Fetch all: `useAll` needs a filter, so a stale persisted `true` is harmless. Auto-off when filters are cleared, when the list request fails, or when `total_count > 2000`. I found no loop: once it is off, the switch is disabled by `canFetchAll` and the reload is a normal paged one.
- Select all with Fetch all off: `requestRef` is bumped when `fetchAllRecords` changes, and `summaryFilters` is memoised on state values only, so the extra re-render from `setIsSelectingAll` does not cancel the request. A late result after a filter or sort change is ignored.
- Edit cap 200 and select cap 2000: `overEditLimit` and `validateEditSelection` use the constant. The Invoice summary posts ids in the body and has no limit.
- TB1: `processedRows` equals `pagedRows` in server mode (`ClientStockReportView.jsx:753-757`), so the change only affects local mode, as intended.
- No new dependencies, no new endpoints (`page_size: "all"` already exists in `api/ledgerCost.js` and `api/ledgerInvoice.js`), no hardcoded hex colors (only Chakra tokens and `colorScheme`).
- Still open (not code): BR1a/b (`page_size=all` on the ledger lists and the bulk-update limit) are not confirmed by the backend. Chunked bulk depends on BR1b per the spec.

## Re-verify (after fix loop 1)

Verdict: **PASS** (015 scope). Findings 1-4 are fixed. No new findings.

Gate:
- `npx eslint` on the 015 files: 0 errors, 3 warnings. All 3 were already there before this feature (`invoice/index.jsx:255`, `ClientStockReportView.jsx:528,1005`).
- `npm run test:ci`: 93 suites pass, 866 tests pass, 4 skipped. That is 2 more tests than before, both new `throwIfAllFailed` tests.
- The full `npm run check` still depends on the feature 014 lint errors in `Stocks.jsx`. That is outside 015 scope.

Fixes checked:
1. `cost/index.jsx:1495` - `LedgerSelectAllButton` now gets `isDisabled={isLoading}`, and the button honours it (`isDisabled || !(totalCount > 0)`). Fixed.
2. `ledgerBulkChunks.js:56` `throwIfAllFailed` is called at `cost/index.jsx:716` and `invoice/index.jsx:599`. The old `failedCount >= ids.length` branch has been removed.
   - 500 or fewer ids, request throws: `lastError` is set and `failedIds` holds all ids, so the error is rethrown. `saveWithDraftCore` saves the real error (message and status), and the screen's `catch` shows `extractApiMessage(error)`. The draft request is `{...payload, ids: payload.ids}`, which matches the request from before the change. This is the same as before.
   - Server leaves some or all ids unconfirmed and nothing throws: `lastError` is null, so the result is returned. The draft is saved through `isFailure`, as before, and the toast is "Partly updated".
   - More than 500 ids with some chunks failing: the result is returned, the draft holds chunked retries of the failed ids only, and the toast is a warning. If every chunk throws, the last error is rethrown and the draft keeps the chunked retries for all ids.
   Fixed, no regression.
3. `invoice/index.jsx:712` - `state: showCancelled ? "all" : "active"` is now sent, and `showCancelled` is in the deps. This matches the list request (L281). Fixed.
4. `LedgerBulkEditModal.jsx:206` - the progress text shows only when `isChunked` (more than 500). Otherwise the button still reads "Updating...". Fixed.

Finding 5 (Low, optional note) is unchanged, as accepted.

## Round 2 (Part A adjustments, TB3, TB4, TB5)

Verdict: **FAIL** (1 medium fix, small; no high-severity bugs). Feature 014 files ignored.

Gate:
- `npm run check`: still fails at lint:changed with 58 errors, all in `src/views/admin/stock-list/Stocks.jsx` (feature 014, same as before). Build did not run as part of check.
- `npx eslint` on the round-2 015 files: 0 errors, 5 warnings, all already there before this round (`api/ledgerCost.js:243`, `api/ledgerInvoice.js:225`, `invoice/index.jsx:255`, `ClientStockReportView.jsx:531,1008`).
- `npm run test:ci`: 95 suites pass, 895 tests pass, 4 skipped. `npm run build`: compiles.

### Medium
1. `src/components/ledger/LedgerBulkEditModal.jsx:153` - the chunked info text still says "If a batch fails, the other batches still run and the failed records are kept in Drafts to retry." `runBulkInChunks` now stops at the first failed batch (`ledgerBulkChunks.js:47-49`, per BR1), so for more than 500 records the modal tells the user the wrong thing about what was saved. - Fix: change it to something like "Records are sent in batches of 500, one after another. If a batch fails, sending stops: earlier batches stay saved, and the failed and unsent records are kept in Drafts to retry."

### Low
2. `src/views/admin/ledger/cost/index.jsx:719-727` and `src/views/admin/ledger/invoice/index.jsx:603-611` - when a later batch throws (for example, batch 2 of 3), `lastError` is captured but never shown. The toast says only "Updated 500 records, 840 not updated", and the draft is saved through `isFailure` with `describeDraftError(result)`, so Drafts shows "Save failed" with no message and `status: null`. The user cannot see why the save stopped. - Fix: when `lastError` is set and some ids failed, add `extractApiMessage(lastError)` to the warning toast. You could also attach it to the result (e.g. `{ ...res, message, status }`) before returning, so the draft keeps the real reason.
3. `src/components/shipping-order/ClientSoMergePdfModal.jsx:67-72,290` - `setIsLoading(true)` runs inside the 300 ms debounce timer. For up to 300 ms after a flag change, "Download PDF" stays enabled with the old preview. A click in that window sends the new flags with `attachment_ids` from the old preview (when the user had unticked some files), or downloads with flags the user never saw previewed. - Fix: set `isLoading` (or a `pending` flag) at the start of the effect, before `setTimeout`, so `busy` turns on right away.
4. `src/views/client/dashboard/VesselInvoicesCard.jsx:58-60` - data is keyed by client only. When the interval changes, the old response (for example month keys `2026-03`) stays on screen, dimmed, but `buildVesselPeriodTable(data, filter.interval)` labels it with the new interval until the reload finishes, so the column headers briefly show wrong labels. - Fix: tag the response with its interval in `fetcher` (as `clientKey` already is) and pass that interval to `buildVesselPeriodTable` and `buildVesselChartModel`, or treat a response with a different interval as stale.
5. `src/hooks/useLedgerSelectAll.js:40` - the early cap check uses the list `totalCount`, and that count includes cancelled rows when "Show cancelled" is on. The id request now sends `state=active` and checks the cap itself (L54). So a filter with 2,100 rows, 200 of them cancelled, is refused even though only 1,900 rows could be selected. - Fix (optional): skip the early check when `!useLoaded` and rely on the `fields=id` response's `total_count`/`truncated`.
6. `docs/API_CONTRACT.md:41` - this line still says BR1 is "UNCONFIRMED", even though the backend has answered (spec "Backend answers" BR1). It also does not document `fields=id`, `truncated`, the 5,000-row limit, or stop-on-first-error. - Fix: replace it with the confirmed BR1 contract.

### Checked, no issue found
- Stop on first error: on a throw, `failedIds = chunks.flat().slice(done)` is the failed chunk plus every unsent id. Earlier chunks count as confirmed. A test covers a failure in the middle chunk and in the first chunk. `throwIfAllFailed` still rethrows when the first chunk fails, so 500 or fewer ids behave as before. The draft retries only the failed and unsent ids, in chunks of 500 or fewer.
- Select all: `fields: "id"`, `state: "active"`, `page_size: "all"`, plus the list filters and sort (`cost/index.jsx:833-845`, `invoice/index.jsx:709-721`). The `fields` key is passed through by both api modules, and `truncated` is normalised to a boolean. The hook warns when `truncated` is set or `total_count > max`. Fetch all turns off when `truncated` is set (`cost/index.jsx:335`, `invoice/index.jsx:289`).
- Admin `StockMergePdfModal` regression: the `Stocks.jsx:8200-8206` usage is unchanged. With the defaults (`fetchMerge = getStockListMergePdf`, `showOptions = false`, `excludeTypes = []`), the request body is unchanged (`buildMergeRequestBody` drops empty `exclude_types`). The modal size, "pages in total" text, filename and close flow are also unchanged.
- TB3: the portal modal sends `preset` (`client` by default), `exclude_types` and `attachment_ids` only. These are BR3a fields, and there is no `client_id`, which BR3a does not list. Changing the preset clears the exclusions in the same batch, so the preview loads once. Download is disabled at 0 ticked. `processedRows` includes rows ticked on other pages in local mode, and no rows from another client leak in.
- TB4: the body matches BR3b. All five flags are sent, with `include_invoices` false and `include_package` false by default. `client_id` is sent only when a client is set. `preview` returns JSON and download returns a blob. The 50-order limit is enforced in `handleOpenMerge`. The 100-item limit is shown as text, and the server error is shown with Retry. Headers are read lower-cased (`x-merge-files`, `-skipped`, `-orders-without-pdf`, `-not-available`). Selection is cleared on filter, search and client change (`shipping-orders/index.jsx:508-510`). There is no table `colSpan` to update.
- TB5: `GET /api/client/dashboard/vessel-invoices` sends only `date_from`, `date_to`, `interval` and `client_id`. The normaliser copies only the sale and count fields, and the response is tagged by client so another client's data is never shown. Late responses are dropped by `useLedgerDashboard`'s guard. The `DashboardPeriodFilter` `intervals` prop defaults to `INTERVAL_OPTIONS`, so admin tabs are unchanged.
- No `cost`, `profit` or `margin` is read in the portal code (grep: only comments and `includeCost={false}`). No new dependencies, no hex colors added, and no endpoints beyond the two confirmed ones in `config/api.js`.

## Round 2 re-verify (after fix loop 1)

Verdict: **PASS**. Feature 014 files ignored.

Gate:
- `npx eslint` on the 015 files: 0 errors, 5 warnings, the same ones as before (`api/ledgerCost.js:243`, `api/ledgerInvoice.js:225`, `invoice/index.jsx:255`, `ClientStockReportView.jsx:531,1008`).
- `npm run test:ci`: 95 suites pass, 896 tests pass, 4 skipped. There is one new test for the partial-failure reason.

Findings 1-6:
1. `LedgerBulkEditModal.jsx:153` - the chunked text now says sending stops at a failed batch, earlier batches stay saved, and the failed and unsent records go to Drafts. This matches `runBulkInChunks` (`ledgerBulkChunks.js:46-48`). Fixed.
2. `ledgerBulkChunks.js:59-66` - `throwIfAllFailed(result, total, lastError, message)` still rethrows when every id failed. On a partial failure with `lastError`, it returns `{ ...result, message, status }`. `cost/index.jsx:716-728` and `invoice/index.jsx:599-612` pass `extractApiMessage(lastError, ...)` and add `(message)` to the warning toast. `saveWithDraftCore` -> `describeDraftError(result)` -> `getApiErrorMessage` reads `result.message`, and `status` is read from `result.status`, so the draft keeps the real reason. Fixed.
3. `ClientSoMergePdfModal.jsx:71` - `setIsLoading(true)` runs before `setTimeout`, so `busy` (L137) disables Download (L291) during the debounce. Fixed.
4. `VesselInvoicesCard.jsx:56,64-66,102` - `fetcher` tags the response with `intervalKey`. The table, chart and chart reset key use the interval of the data on screen, so stale data keeps its own labels. Fixed.
5. `useLedgerSelectAll.js:41-45` - the early cap check now runs only when `useLoaded`. With `!useLoaded`, the `fields=id` response (`truncated` / `total_count`) decides (L53). Fixed.
6. `docs/API_CONTRACT.md:41` - BR1 is now CONFIRMED. It documents `page_size=all` (at most 5,000), `truncated`, `total_count`, `fields=id` with `state=active`, the 500-id bulk limit, and stop-on-first-error. Fixed.

Regression checks:
- 500 ids or fewer (one chunk): a throw gives `failedIds.length === total`, so `throwIfAllFailed` rethrows and the catch shows `bulkError` as before. With no throw and only unconfirmed ids, `lastError` is null and the result is returned unchanged. With more than 500 ids and the first chunk failing, it also rethrows as before.
- Stop on first error is unchanged: `failedIds.push(...chunks.flat().slice(done)); break;`. The draft requests are narrowed to the failed and unsent ids, in chunks of 500 or fewer.

New findings: none.

## Final review (after client decisions: TB4 removed, invoice always excluded, calendar-year vessel card)

Verdict: **PASS** (015 scope). There is one medium risk that depends on the backend; confirm it before CP5. Feature 014 files are ignored.

Gate:
- `npm run check` fails at lint:changed with the same 58 errors, all in `src/views/admin/stock-list/Stocks.jsx` (feature 014). The full check stops there.
- `npx eslint` on the 015 files: 0 errors, 6 warnings. All of them were already there before this feature (`api/ledgerInvoice.js:225`, `ledger/LedgerDateRangeFilterModal.jsx:10` (not in the diff), `invoice/index.jsx:255`, `ClientStockReportView.jsx:531,1008`, plus the `ledgerCost.js` default export).
- `npm run test:ci`: 95 suites pass, 893 tests pass, 4 skipped. `npm run build`: compiled successfully.

### Medium
1. `src/components/stock-list/StockMergePdfModal.jsx:79` (with `src/utils/mergePdf.js:60`) - the client rule "invoice files are never merged" depends only on the backend honouring `exclude_types: ["invoice"]`, and that is still UNCONFIRMED (API_CONTRACT). If the backend ignores the value or expects another code, invoice files show up in the portal preview already ticked. The download then includes them: when every file is ticked, `pickAttachmentIds` returns null, so the server's own set is merged. The "Leave out types" chips also hide `invoice` (L164), so the user cannot remove them by type. - Fix: when `showOptions` is set, drop files whose `document_type` is in `PORTAL_MERGE_FORCED_EXCLUDE` from `result.included` before ticking. Then `attachment_ids` is sent whenever one was dropped. Or get written backend confirmation of the `invoice` code before release.

### Low
2. `docs/API_CONTRACT.md:133` - "Month bucket keys are `YYYY-MM`" sits in a section marked "confirmed by backend", but the BR4 answer did not give the key format. If the keys differ, `buildVesselPeriodTable` matches no keys and shows "-" in every month, with only the Total column filled. - Fix: mark the key format as "assumed (same as the other ledger dashboards), check on staging", or get the backend to confirm it.
3. `src/utils/clientVesselInvoices.js:9` - `FIRST_VESSEL_YEAR = 2024` is a hard-coded floor for the Year select. No spec, decision or contract mentions it, so a client with older invoices cannot pick those years. - Fix: confirm the first year with the client and record it in DECISIONS.md, or derive it from the data.
4. `docs/specs/015-client-portal-ui.md:54,98` - the UI spec still describes TB4 (SO merge) and the FY / quarter / year / total vessel card, and it has no note that the client decisions replaced them. DECISIONS.md and API_CONTRACT.md are correct. - Fix: add a short "Superseded by client decision 2026-12-10 (see DECISIONS.md)" line under TB4 and TB5.

### Checked, no issue found
- TB4 removal: nothing in `src/` refers to `ClientSoMergePdfModal`, `getClientSoMergePdf`, `CLIENT_SHIPPING_ORDER_MERGE_PDF` or `/api/client/shipping/order/merge-pdf`. `src/views/client/shipping-orders/`, `src/api/clientShippingOrders.js` and `src/components/shipping-order/` have no diff and no untracked files. Only docs and older review notes mention them, as history or as "not used".
- The `DashboardPeriodFilter` `intervals` prop (F1) has been reverted. `src/components/ledger/dashboards/` has no diff, so the admin tabs are unchanged.
- Admin `StockMergePdfModal` use: the Stocks.jsx diff touches only the 014 error text, not the modal usage. With the defaults (`getStockListMergePdf`, `showOptions=false`, `excludeTypes=[]`), the request body, size, text, filename and close flow are the same as before. The portal-only exclude logic lives in `getClientStockListMergePdf` and inside the `showOptions` block.
- Portal stock merge: `processedRows` is used (TB1), `validateMergeIds` runs before the modal opens, and the modal is mounted only while open, so preset and exclusion state reset each time. `portalExcludeTypes` dedupes and always adds `invoice`, and a test covers it. The headers are parsed by `parseMergeHeaders`, which matches the API_CONTRACT header names.
- Vessel card: it sends `date_from=YYYY-01-01`, `date_to=YYYY-12-31`, `interval=month` and `client_id` (`yearRange`). The response is tagged with client and year, so stale data for another client or year is hidden. It always shows 12 month columns, "No vessel" last, and a Total row from `totals` (or summed from the rows when `totals` is missing). Loading, empty and error with Retry go through `DashboardPanel`. The undated note uses `includeCost={false}` (`formatUndatedNote` reads only `sale_usd`). The colours are theme tokens only.
- No cost, profit or margin is read in the portal code. The grep finds only `includeCost={false}`, and the normaliser copies only the sale and count fields.
- No new dependencies (`package.json` unchanged), no hex colours added, and only one new endpoint, `CLIENT_DASHBOARD_VESSEL_INVOICES`, which the backend confirmed (BR4) and API_CONTRACT documents. DECISIONS.md records both client decisions.
