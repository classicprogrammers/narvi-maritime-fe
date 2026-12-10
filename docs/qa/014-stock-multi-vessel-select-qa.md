# QA 014 Stock list: select across vessel searches, View Selected, edit

Spec: docs/specs/014-stock-multi-vessel-select.md. Date: 2026-12-10. Branch `staging` (uncommitted work).
Method: unit tests, eslint, build, code inspection of `git diff`. Browser walk NOT done (no login available, app writes to staging; no session was opened). Gate `STOCK_LIST_IDS_FILTER_ENABLED = false`, so only the gate-off (snapshot) behaviour is in scope.

## Automated results
| Check | Result |
|---|---|
| `CI=true npx react-scripts test --watchAll=false` | PASS: 90 suites, 834 passed, 4 skipped, 1 todo (the todo is the QA-added bug marker below) |
| eslint on stockSelection*.js, api/stock.js, api/stock.test.js, userActions.js | PASS, 0 problems |
| eslint on Stocks.jsx | 58 errors / 32 warnings. HEAD version: 58 errors / 35 warnings. No new errors (same baseline), 3 fewer warnings |
| `CI=false npm run build` | PASS (compiled) |

## Unit-test coverage vs spec (T1-T6)
All pure functions listed in the spec have tests: constants/gate off, normalizeStockId, addToSelection (order, dedupe, cap, skipped, invalid), removeFromSelection (empty ends View Selected), refreshSnapshots (same object), chunkIds (0/1/100/101/250), pickRequestedRows (missing, unexpected), resolveSelectedItems (priority, order), classifySelectedItems (legacy spellings), formatSelectionLabel, validateEditSelection, store (scopes, empty default, round trip, copy semantics, clear one/all), loader (chunks of 100, params, max 2 in flight, failing chunk, unsupported + single warn), `ids` param in api/stock.test.js (array/string, absent when empty/invalid, other params unchanged). Coverage of the spec is complete.
QA added to `src/utils/stockSelection.test.js` (test file only): numeric-string id normalization, cap reached still refreshes existing snapshot, string ids in removeFromSelection, `status` fallback in classify, label when onPage > total, invalid ids in resolveSelectedItems, and an `it.todo` for the stock_item_id bug below.
Not covered by tests (needs component/browser): the `logoutUser` call of `clearStockSelection()` (verified by inspection only), Stocks.jsx wiring.

## Acceptance criteria
| AC | Status | Evidence |
|---|---|---|
| 1 Tick across two vessel searches, label "5 selected (3 on this page)" | PASS (code) / UNVERIFIED (browser) | `handleRowSelect`/`handleSelectAll` use `addToSelection` and store snapshots; filter changes do not clear `selectedRows`; label `formatSelectionLabel(selectedRows.size, selectedOnPageCount)` in a Badge |
| 2 View Selected lists all 5, info Alert, no pagination | PASS (code) / UNVERIFIED (browser) | `getFilteredStockByStatus` uses `stockViewSelectedItems` (resolveSelectedItems: fetched > loaded > snapshot); Alert text "Viewing {n} selected items from all searches. Filters are not applied." plus gate-off out-of-date line; pagination hidden, "Showing all {n} selected items" |
| 3 Show All returns to list, no new GET | PASS (code) / UNVERIFIED | `handleBulkView` only toggles state; Redux `stockList` untouched, no fetch trigger |
| 4 Edit Selected opens edit page with 5 rows in pick order | PASS (code) / UNVERIFIED | `handleNavigateToEdit` uses `stockViewSelectedItems` (Set insertion order); gate-on fresh load path exists but is off |
| 5 Back/save returns with same selection and View Selected | PASS (code) / UNVERIFIED | Store written in effect, read on mount (`useState(() => readStockSelection(scope))`). Residual risk: NewStockItem returns `location.state.filterState`, which re-applies setters; if any value differs from the persisted one it changes `stockViewFilterDebounceKey` and the new "end View Selected on filter change" effect would turn View Selected off. Check in browser |
| 6 F5 clears selection, filters restore | PASS (design) | Module-level Map, re-evaluated on reload; filters stay in sessionStorage |
| 7 Logout then login: empty | PASS (code) | `logoutUser` calls `clearStockSelection()` |
| 8 Copy, Copy cost, PDF, Excel use all 5; Merge/CIPL unchanged | PASS (code) / UNVERIFIED | Four handlers use `takeStockViewSelectedItems()` (resolved items, skipped toast); merge untouched |
| 9 Tab 1: AC1-3, AC8, totals, separate from tab 0 | PARTIAL: PASS for rows with `id`; FAIL for rows with only `stock_item_id` (see Bug 1) | Scope `stocks:client` is separate; five actions and `clientViewSelectedTotals` use `clientViewSelectedItems` |
| 10 StockDB Main separate | PASS (code) | `getStockSelectionScope("main-db", 0)` = `main-db:view` (unit tested) |
| 11 Missing ids Alert | N/A with gate off (spec: not shown). Code present and gated on `selectedViewStatus === "ready"` | Not testable until gate on |
| 12 Status Alert + Remove these, edit still allowed | PASS (code) / UNVERIFIED | `classifySelectedItems` on View Selected items; Remove button calls `removeFromStockViewSelection`; Edit not blocked |
| 13 500 limit toast, Edit disabled > 100 with tooltip | PASS (code) / UNVERIFIED | `addToSelection(..., STOCK_SELECTION_MAX)` + toast "Selection is limited to 500 items. {x} were not added."; `validateEditSelection` drives Tooltip + `isDisabled` |
| 14 Filter change ends View Selected, sort keeps it | PASS (code) / UNVERIFIED | Text filters via `commitTextFilter`, Active/fetch-all/refresh handlers and the debounce-key effect call `setIsViewingSelected(false)`; sort setter does not. Filters that neither use `commitTextFilter` nor appear in the debounce key (key omits e.g. stockViewFilterSO/SI/DI/PO etc.) rely on commitTextFilter; not exhaustively traced |
| 15 Untick last ends View Selected | PASS (code + unit test) | `removeFromSelection` sets `isViewingSelected` false when empty |
| 16 Gate off: no request carries `ids` | PASS | All three `loadStockItemsByIds` callers in Stocks.jsx are behind `STOCK_LIST_IDS_FILTER_ENABLED`; `getStockListApi` omits `ids` when empty; other `getStockListApi` callers do not pass `ids` |
| 17 Unit tests pass; check passes | PASS | See Automated results (lint:changed equivalent has the 58-error Stocks.jsx baseline, unchanged) |

## Bugs
### Bug 1 (confirmed, regression vs HEAD): tab 1 rows without `id` (only `stock_item_id`) cannot be ticked
Spec edge case: "Rows without a numeric `id` (tab 1 falls back to `stock_item_id` today): they can still be ticked and use snapshots, but are never sent in `ids`." Actual: `handleClientViewRowToggle` finds the row by `item.id || item.stock_item_id` and calls `addRowsToClientViewSelection([row])` -> `addToSelection`, whose `getRowId` reads `row.id` only (`normalizeStockId(row?.id)`), so the row is silently dropped: the checkbox does nothing, no toast. `Select Page` / header checkbox silently skip such rows too (label count then lower than the page), and `selectedOnPageCount` keys differ. At HEAD these rows were selectable.
Location: `src/utils/stockSelection.js` `getRowId` (also `normalizeStockId` rejects non-numeric keys) and `addToSelection`; consumer `Stocks.jsx` `handleClientViewRowToggle` / `handleClientViewSelectAll`.
Suggested fix (developer): let tab 1 use a key function (`id || stock_item_id`) for selection ids and snapshots (allow non-numeric keys in selection ids, keep `chunkIds`/`formatIdsParam` filtering them out of requests), and add a test replacing the `it.todo` in `src/utils/stockSelection.test.js`. Severity: medium if the list API ever returns rows without `id` in tab 1; low otherwise (rows normally carry `id`). Not verified against live data.

### Notes (not bugs)
- Gate-on paths (missing ids Alert, fresh load, Retry Alert, unsupported fallback) are only unit-tested at the util level; the screen paths need a browser run after T10.
- `takeStockViewSelectedItems` shows its "Some items skipped" toast from inside the click handlers (not during render): fine.

## Browser walk
Not performed: no test login available and the backend is staging (writes). Items to check once a session exists: AC1-AC3, AC5 (Back from edit keeps View Selected, see residual risk), AC6, AC9, AC13, AC14, console/network errors, empty/loading states.
