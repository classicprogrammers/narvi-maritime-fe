# QA 015 Part A (+ TB1): code inspection

Method: code inspection plus unit tests. Browser not used for ACs: the dev server shows the sign-in page (not logged in), and no credentials were created or entered. No writes on staging.
Unit tests: `src/utils/ledger*` suites, 25 suites / 256 tests pass. ESLint on our files: 0 errors, 5 warnings (1 is ours, see bug B1).

| AC | Result | Evidence |
|---|---|---|
| AC1 Fetch all switch, disabled with no filter, FetchAllSwitch text | PASS (code) | `LedgerFetchAllSwitch.jsx` wraps `FetchAllSwitch` as is, `isEnabled = canFetchAll().allowed`; mounted in `cost/index.jsx` ~L1236 and `invoice/index.jsx`. `canFetchAll` tested. |
| AC2 `page_size=all` plus same filters/sort; pager and Page Size hidden/disabled | PASS (code) | `cost/index.jsx` L312-330 `page_size: useAll ? "all" : pageSize`, filters and sort unchanged. Page Size `isDisabled={useAll}`, pager gated by `!useAll`. Same in invoice L269-284. |
| AC3 Clearing filters turns it off; reload restores from sessionStorage | PASS (code) | Auto-off effect (cost ~L484, invoice equivalent). `fetchAll` persisted in `defaultCostListState` and saved state. `useAll` also requires a filter, so a stale `true` is harmless. |
| AC4 `total_count > max` disables with tooltip | PASS (code) with note | `canFetchAll` reason "too-many"; the tooltip names the count. Text differs slightly from spec ("Narrow the filters to under 2,000"). Also, if the response exceeds max while on, switch goes off with a warning toast (cost L335-343). |
| AC5 Select all N matching, one extra request when Fetch all is off, params match list | PASS (code) | `useLedgerSelectAll.js` uses loaded rows when `useLoaded`, else `fetchAllRecords` (one call, `summaryFilters` + sort + `page_size:"all"`). I compared `summaryFilters` to the list params for cost and invoice: same keys. Cancelled rows dropped by `selectableIds`. The "{n} item(s) selected" text is unchanged. |
| AC6 Over `LEDGER_SELECTION_MAX`: nothing added, warning toast, earlier ticks stay | PASS | `mergeSelection` returns prev + `rejected` (tested). The hook checks `totalCount > max` before fetching and warns after merge. Toast text matches spec. |
| AC7 Filter/search/sort change clears the selection | PASS (code) | Existing effect `cost/index.jsx` L505-525 (invoice L433). Deps include search, filters, dates, `showCancelled`, sort. The hook ignores a late result after a filter change (`requestRef`). |
| AC8 Edit cap 200, button disabled and message above it, `?ids=` truncates with warning | PASS (code) | `LEDGER_EDIT_MAX_ROWS = 200`. `validateEditSelection` and `parseEditIds` (tests updated). `overEditLimit` at cost L658/L1531, invoice L637. Truncation toast and banner in both edit pages. |
| AC9 Chunks of 100, max 3 concurrent, failed chunk falls back per row for its ids only, order kept | PASS | `ledgerEditLoad.js`: `chunkIds` + `mapWithConcurrency(…,3)`. Tests cover failed chunk, concurrency peak, missing ids, progress. Both pages rebuild rows in `targetIds` order and load only `failedIds` one by one. |
| AC10 "Saving x of y", failed rows keep status, toast unchanged | PASS (code) | `saveProgress` set per row in both edit pages, rendered by `LedgerEntryTable.jsx` `loadingText`. Save loop and `saveSummary` untouched. |
| AC11 Over 500 ids: ceil(n/500) sequential bulk calls with progress, retry requests at most 500 each, 500 or fewer identical | PASS (code and tests) | `ledgerBulkChunks.js` (`for … await`, tested 1340 = 3 sequential calls, thrown chunk = failedIds, retry chunks at most 500). Modal shows "Updating x of y" via `progress`; `maxIds=LEDGER_SELECTION_MAX`. At 500 or fewer, the modal text and a single call are as before. Unverified against the real server (BR1b). |
| AC12 Stock list, Merge PDF, other lists unchanged | PASS (code) | Diff touches only ledger files, `stock.js`/`Stocks.jsx` belong to 014. `validateBulkSelection` got an optional `max` defaulting to `BULK_MAX_IDS`. |
| TB1 Client PDF uses all ticked rows | PASS (code) | `ClientStockReportView.jsx` L1073: `processedRows.filter(...)` instead of `pagedRows`, same as the Excel handler. |

## Final QA pass (2026-12-10): TB1, TB3, TB5 (TB4 dropped, invoice files never merged, TB6 = existing Destination, no work)

Method: code inspection plus unit tests. The dev server started (port 3002) but the browser pane returned "Policy check in progress" on every call and no test credentials are available (TESTING.md: user provides them in chat). Per instruction nothing was created or faked, so all browser ACs are UNVERIFIED. No saves or bulk updates were made. Dev server stopped.
Results: `npm run test:ci` 95 suites, 893 passed, 4 skipped, 0 failed. `npm run build` OK. ESLint on the changed portal files: 0 errors; 2 pre-existing-style warnings in `ClientStockReportView.jsx` (`loadingReportKey` L531, `handleOpenReportPreview` L1008 unused), plus B1 above.

| AC | Result | Evidence |
|---|---|---|
| TB1 / B1.1 Client PDF uses all ticked rows | PASS (code) | `ClientStockReportView.jsx` L1077 `processedRows.filter(...)`. Browser: UNVERIFIED. |
| TB3 Menu item opens modal (not direct download), max 100 checked first | PASS (code) | `validateMergeIds` L1079 then `clientPdfIds` state opens `StockMergePdfModal` L1969. Browser: UNVERIFIED. |
| TB3 Preset select client/cipl/all, change reloads preview and resets types | PASS (code) | Modal `showOptions`, `PORTAL_MERGE_PRESET_OPTIONS`; effect deps include `preset`. UNVERIFIED in browser. |
| TB3 "Leave out types" chips from preview/echo, re-run preview | PASS (code) | `mergeExcludeChipTypes` + `readMergeEcho`, deps include `excludeTypes`; invoice type forced out (`PORTAL_MERGE_FORCED_EXCLUDE`). UNVERIFIED in browser. |
| TB3 Download sends only ticked `attachment_ids` + preset + exclude_types | PASS (code) | Modal `pickAttachmentIds` then `fetchMerge({... attachmentIds, download:true})`; `getClientStockListMergePdf` builds body via `buildMergeRequestBody` with `portalExcludeTypes`. mergePdf util tests pass. UNVERIFIED against server. |
| TB3 Loading/empty/error + Retry; modal full-screen on mobile | PASS (code) | Spinner, error Alert with Retry when `showOptions`, size `{base:"full", md:"xl"}`. UNVERIFIED visually (360 px, dark mode). |
| TB3 Admin modal unchanged | PASS (code) | Admin `Stocks.jsx` L8200 passes no new props; defaults `fetchMerge=getStockListMergePdf`, `showOptions=false`. |
| TB5 Card on portal dashboard, calendar year Jan-Dec, 12 monthly columns, year selector | PASS (code) | `VesselInvoicesCard.jsx`: Year `Select` (`vesselYearOptions`, current year down to 2024), request `yearRange(year)` + `interval: "month"` + `client_id`; `buildVesselPeriodTable` always yields Jan..Dec. Unit tests (`clientVesselInvoices.test.js`) pass. UNVERIFIED in browser. |
| TB5 Vessel rows, "No vessel" last, Total row from `totals`, Total column with invoice-count tooltip | PASS (code and tests) | `buildVesselPeriodTable` moves No vessel last, uses `totals` (falls back to row sums); tests cover it. |
| TB5 USD label, "-" for zero | PASS (code) | "Amounts in USD" text, `money()` returns "-" for 0. |
| TB5 Undated note without cost | PASS (code) | `DashboardUndatedNote includeCost={false}`. |
| TB5 Loading / empty / error + Retry; stale client/year data not shown | PASS (code) | `DashboardPanel` props `isLoading/error/isEmpty/onRetry`; response tagged `clientKey` and `year`, ignored on mismatch. UNVERIFIED in browser. |
| TB5 No cost/profit/margin read or shown | PASS | Grep in `src/views/client`, `clientVesselInvoices.js`, `clientDashboard.js`: only comments mention it. Normaliser copies sale_usd/invoice_count/key/vessel only. |
| TB5 Chart (stacked, top 12 + Others), hidden on mobile | PASS (code) | `buildVesselChartModel`, `display={{base:"none", sm:"block"}}`. Chart is hidden below sm (spec allowed). UNVERIFIED visually. |
| TB5 Spec drift (informational) | NOTE | UI spec `015-client-portal-ui.md` TB5 still describes `DashboardPeriodFilter`, FY from 1 March, intervals month/quarter/year/total. Implementation is calendar year, month only, year selector (per the latest client decision). Spec doc should be updated. Also the spec says "Financial year starts on 1 March" note; not present (correct now). |
| TB4 SO merge | N/A | Dropped by client decision. |
| TB6 Final destination | N/A | Existing Destination, no work. |

Additional bugs/notes from this pass:
- N4 (low): the year list starts at a hard-coded `FIRST_VESSEL_YEAR = 2024`; earlier invoices cannot be viewed. Confirm with client.
- N5 (low): `clientDashboard.test.js` exists as new file; passes.
- No new functional bugs found by code inspection. Browser verification (layout at 360 px, dark mode, real network shapes of `/api/client/dashboard/vessel-invoices` and `/api/client/stock/merge-pdf`) remains UNVERIFIED until a test login is available.

## Not verified (needs a logged-in session / staging data)
- Real `page_size=all` behavior and `bulk-update` limits on staging (BR1a/b).
- Visual layout of the toolbar (the "Select all N matching" button now shows whenever `totalCount > 0`, not only with a selection), and render speed of 200 edit rows.
- Network request count for 200 ids (expected 2 requests).

## Bugs / notes
- B1 (minor, lint warning): `CostEditTablePage.jsx` L66 `pickRecordsByIds` import is now unused (`no-unused-vars` warning). The invoice page already removed it. Remove for consistency.
- N1 (gap, low): `useLedgerSelectAll` hook has no unit test (React hook with toast). Pure logic it uses is tested.
- N2 (low): the Fetch all "too many" tooltip wording differs from the spec text. Confirm it is acceptable.
- N3 (low): when Fetch all is on and a response above 2000 rows arrives, the full payload has already been downloaded before the switch turns off (the total is only known after the response).
