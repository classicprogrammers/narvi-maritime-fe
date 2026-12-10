# Review 2 (independent) - 014 Stock list: select across vessel searches, View Selected, edit

Spec: docs/specs/014-stock-multi-vessel-select.md. QA: docs/qa/014-stock-multi-vessel-select-qa.md. Previous review:
docs/qa/014-stock-multi-vessel-select-review.md. Date: 2026-12-10.

Scope: the uncommitted 014 changes on `staging`. `git diff staging...HEAD` is empty because nothing is committed yet, so
I reviewed `git diff` of the working tree for these files: src/utils/stockSelection{,Store,Load}.js + tests,
src/api/stock.js + stock.test.js, src/redux/actions/userActions.js, src/views/admin/stock-list/Stocks.jsx,
src/views/admin/stock-list/stockListMemoRows.jsx, docs/ARCHITECTURE.md (stock section), docs/DECISIONS.md (last entry).
I ignored the other uncommitted work (ledger bulk/fetch-all, spec 015, ClientStockReportView).

## Verdict: PASS

I found no defects in the 014 code. `npm run check` exits non-zero. The cause is 58 lint errors in Stocks.jsx that are
also present at HEAD, with the same count and the same rules (see Automated checks). The 014 changes add none of them.

## Automated checks
| Check | Result |
|---|---|
| eslint on the 014 utils, tests, api/stock.js, userActions.js, stockListMemoRows.jsx | 0 problems |
| eslint Stocks.jsx, working tree | 90 problems (58 errors, 32 warnings) |
| eslint Stocks.jsx, HEAD copy | 93 problems (58 errors, 35 warnings). The errors are the same: 29 `import/first` and 29 `no-undef` in the disabled pagination block (~7632-7732). The 3 warnings that went away are the `exhaustive-deps` "missing dependency: selectedRows" warnings on the old filter callbacks. There are no new warnings. |
| 014 tests (`stockSelection*`, `api/stock.test.js`) | 4 suites, 44 tests, all pass |
| `npm run check` | Fails in `lint:changed`, which flags only Stocks.jsx and only the 58 errors listed above. Because the script chains with `&&`, I ran the remaining steps separately. |
| `npm run test:ci` | 93 suites pass (866 passed, 4 skipped) |
| `npm run build` | Compiled successfully |

## Acceptance criteria (code inspection; I did no browser walk because no login is available)
| AC | Status | Evidence |
|---|---|---|
| 1 | Met | `handleRowSelect` / `handleSelectAll` / Select Page all go through `addRowsToStockViewSelection` (Stocks.jsx ~3785-3849). A filter change never clears `selectedRows`. The Badge shows `formatSelectionLabel(selectedRows.size, selectedOnPageCount)`. |
| 2 | Met (gate off) | `getFilteredStockByStatus` / `getFilteredStockByVessel` switch to `stockViewViewItems` (resolved fetched > loaded > snapshot). The info Alert shows the out-of-date line when `selectedViewUsesSnapshots`. Pagination is replaced by "Showing all {n} selected items". |
| 3 | Met | `handleBulkView` only toggles state. `isViewingSelected` is not in the fetch effect deps (~1809), and the page is not reset. |
| 4 | Met | `handleNavigateToEdit` uses `stockViewSelectedItems` in pick order. When the gate is on it first calls `loadStockItemsByIds` with `sortBy: undefined`. The button is disabled with a tooltip above 100. |
| 5 | Met | The store is read on mount and written in one effect. On the `fromEdit` restore path, only date fields are re-set. They go through `|| ""`, the same normalisation as `stockViewFilterDebounceKey`, so the key does not change and View Selected is not ended. This was the QA residual risk. |
| 6, 7 | Met | The store is a module-level `Map`. `logoutUser` calls `clearStockSelection()`. On a 401 the axios interceptor does a full reload (`window.location.href`). |
| 8 | Met | Copy, Copy cost, Export PDF and Export Excel use `takeStockViewSelectedItems()`, and a toast reports how many items were skipped. Merge/CIPL PDF are unchanged. |
| 9 | Met | Tab 1 has its own scope `stocks:client` with key `getStockRowKey`. It has a new View Selected / Show All button and an Alert set. The five actions and `clientViewSelectedTotals` use `clientViewSelectedItems`. |
| 10 | Met | Scopes are `stocks:view` and `main-db:view` (unit-tested). |
| 11 | N/A while the gate is off | The code is present and gated on `selectedViewStatus === "ready"`. |
| 12 | Met | `classifySelectedItems` drives the status Alert and its "Remove these from selection" button. Edit is not blocked. |
| 13 | Met | `addToSelection` caps at 500 and the toast text matches the spec. `validateEditSelection` disables Edit above 100. |
| 14 | Met | View Selected ends on filter change (debounce effect, `commitTextFilter`, `requestStockListRefresh`, both Fetch all switches, URL filters). A sort change does not end it. |
| 15 | Met | `removeFromSelection` sets `isViewingSelected` to false when no ids are left, and `stockViewViewItems` requires `size > 0`. |
| 16 | Met | `STOCK_LIST_IDS_FILTER_ENABLED = false`. The only callers that pass `ids` are the two gated loaders. Other `getStockListApi` callers (stockActions, stockReportPdf, CiPlManualStockPicker) do not pass `ids`. |
| 17 | Met for the 014 tests. `npm run check` is not green. | The only failure is the 58 baseline lint errors in Stocks.jsx, which spec R5 says to compare against and not fix. |

## Findings (ordered by severity)
1. src/views/admin/stock-list/stockListMemoRows.jsx:3,589,940-943,981-984 - Low (doc/scope) - The spec's Files section
   (docs/specs/014-stock-multi-vessel-select.md:263) says `stockListMemoRows.jsx` is "Not touched", but the diff switches
   the tab 1 row key to `getStockRowKey`. The change is correct and needed: it is the fix for QA Bug 1, and without it
   the tab 1 checkbox keys would not match the selection keys. However, the spec does not record the deviation. -
   Suggested fix: update the spec's Files line to list `stockListMemoRows.jsx` (tab 1 row key), or note the change in the QA
   report.

## Note (spec-accepted behaviour, not a defect)
- src/views/admin/stock-list/Stocks.jsx:4375-4377 - With the gate off, an inline save made in View Selected on an item
  outside the current search triggers only a refetch of the search list. That row's snapshot keeps its pre-save
  values, so the row appears to revert. Edit and exports then use the old copy. Spec R2 accepts this, and the warning
  line covers it. A possible fix is to merge the saved values into `selectionSnapshots` after a successful save.

## Not verified
- Browser walk of AC1-AC16: no login is available. The gate-on screen paths (fresh load, Retry, missing-ids Alert,
  unsupported fallback) are only tested at the util level until T10.
