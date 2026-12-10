# Review 014 Stock list: select across vessel searches, View Selected, edit

Spec: docs/specs/014-stock-multi-vessel-select.md. QA: docs/qa/014-stock-multi-vessel-select-qa.md. Date: 2026-12-10.
Scope: uncommitted 014 changes on `staging` (src/utils/stockSelection*.js + tests, src/api/stock.js + stock.test.js,
src/redux/actions/userActions.js, src/views/admin/stock-list/Stocks.jsx, src/views/admin/stock-list/stockListMemoRows.jsx).
Out of scope: spec 015 files and other untracked work in the tree (ledger*, ClientStockReportView.jsx).

## Verdict: PASS (re-review after fix loop 2)

The first review was FAIL with 3 findings. Fix loop 2 fixes all three, and I found no new regressions. Every AC that
can be checked without a browser is met in code. With the gate off, no request carries `ids`.

## Automated checks (re-run after fix loop 2)
| Check | Result |
|---|---|
| 014 tests (`stockSelection*`, `api/stock.test`) | 4 suites, 44 tests, all pass |
| eslint Stocks.jsx | 58 errors / 32 warnings. HEAD: 58 errors / 35 warnings. No new errors. The only exhaustive-deps warnings are at `:1809` (the existing fetch effect, already at HEAD). The new deps produce no warnings. |
| eslint other 014 files | 0 problems |
| Full suite | Only `src/utils/ledgerBulkChunks.test.js` fails. It is unrelated untracked work, and the caller asked me to ignore it. |

## Status of the first-review findings
1. **Medium, every row re-rendered on each tick: FIXED.**
   - `Stocks.jsx:723` sets `stockViewViewItems = isViewingSelected && selectedRows.size > 0 ? stockViewSelectedItems : null`.
   - `shippingOrdersFromStock` (`:725-729`) depends on `[stockList, stockViewViewItems]`.
   - `getFilteredStockByStatus` (`:2411`) depends on `[stockList, sortOption, stockViewViewItems]`.
   - `getFilteredStockByVessel` (`:2431`) depends on `[stockList, stockViewViewItems, sortStockItems]`.
   - Tab 1 is the same: `clientViewViewItems` at `:962`, `getFilteredStockByClient` deps at `:2469`, and
     `clientViewShippingOrders` at `:963-968`. When not viewing, that memo returns the unchanged
     `shippingOrdersFromStock`.
   - When View Selected is off, a tick no longer changes the identity of `shippingOrders` or of the filter callbacks, so
     only the toggled row re-renders, as at HEAD.
2. **Low, tab 1 "Remove these from selection": FIXED.** Both buttons (`:6662`, `:7224`) now use
   `.map(getStockRowKey)`, so rows keyed by `stock_item_id:<x>` are removed.
3. **Low, View Selected ended across scopes: FIXED.** `requestStockListRefresh` (`:1289-1294`) now ends View Selected
   only for the active tab.
   - `clearStockViewFilters` runs from tab 0 and ends only tab 0.
   - `clearClientViewFilters` runs from tab 1 and ends only tab 1.
   - main-db is always tab 0, so it can no longer touch the `stocks:client` flag.

## Regression hunt on the dependency changes
- **Stale View Selected results: none.** While viewing, `stockViewViewItems` is the same reference as
  `stockViewSelectedItems`. That memo recomputes on `selectedRows`, snapshots, `stockList`, fetched rows, missing ids and
  sort, so the callbacks and `displayedItems` update. A tick or untick while viewing re-renders the list. Unticking the
  last item makes `removeFromSelection` set `isViewingSelected` to false, and `size > 0` also yields `null`, so the
  normal list shows. That covers AC15.
- **Sort while viewing:** `sortOption` is still a dependency of `getFilteredStockByStatus`, so custom sorts apply to the
  selected rows.
- **Equivalence with before:** the old guard was `isViewingSelected && selectedRows.size > 0`. It is now folded into the
  `null` check, so the behaviour is unchanged.
- **Leftover reads of removed deps:** none. None of the three callbacks reads `isViewingSelected` or `selectedRows`
  directly any more (`:2277`, `:2418`, `:2459` read only the `*ViewItems` values).

## Remaining findings
None confirmed.

## Note (spec-accepted, R2; unchanged)
With the gate off, an inline save in View Selected on an item outside the current search refetches only the search
list. The row's snapshot keeps the pre-save values. The spec accepts stale snapshots, and the warning line covers this
case. If wanted, merge the saved line into `selectionSnapshots` after a successful save.

## Acceptance criteria
| AC | Status |
|---|---|
| 1, 2, 3, 4, 5, 8, 9, 12, 13, 14, 15 | Code PASS; browser UNVERIFIED (no login) |
| 6 | PASS by design (module Map); browser UNVERIFIED |
| 7 | PASS (code: `logoutUser` -> `clearStockSelection()`; a 401 does a full reload) |
| 10 | PASS (code, unit-tested scopes; cross-scope leak fixed) |
| 11 | N/A while the gate is off (code present, gated on `ready`) |
| 16 | PASS |
| 17 | 014 tests and lint PASS. `npm run check` is blocked only by the unrelated `ledgerBulkChunks.test.js` failure |
