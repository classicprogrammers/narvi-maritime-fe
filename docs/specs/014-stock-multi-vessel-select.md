# 014 Stock list: select across vessel searches, View Selected, edit

Status: DRAFT, waiting at CP1. Branch `staging` (no feature branch). Frontend only. One backend request (`ids`
filter on `GET /api/stock/list`, now CONFIRMED, see "Backend answers" at the end); the frontend degrades without it (section "Gating").

Source: client sheet "New Features" line 67, confirmed by the client. Flow wanted:
1. Search vessel A, tick items. 2. Search vessel B, tick more (A's ticks stay). 3. Press VIEW SELECTED: every ticked item
from A and B is listed. 4. Edit them (before an SO/SI is submitted).

## Goal
In Stocklist View/Edit, a selection made across several searches is one real selection: View Selected lists all of
it, and Edit Selected, the copy actions and the exports use all of it. The selection survives going to the edit page and
pressing Back, and is gone after a page reload.

## Non-goals
- No new edit screen. Edit Selected keeps opening `NewStockItem.jsx` (`/admin/stock-list/stock`) with
  `location.state.selectedItems`, as it does today.
- No change to the edit form, its save flow or `stockUpdatePayload.js`.
- No change to Merge PDF / CIPL PDF logic. They already send the ids to `POST /api/stock/list/merge-pdf` and so already
  work across searches (limit 100, `utils/mergePdf.js`).
- The disabled code blocks in `Stocks.jsx` (`{false && ...}` at ~5186 "Stocklist By Vessel / By Client" and ~6916 old
  bulk bar with `handleBulkEdit`) are not touched or revived.
- Client portal stock screens (`views/client/stock/ClientStockReportView.jsx`) are out of scope.
- No Redux changes for the selection (only one extra call in `logoutUser`).
- No new dependencies.

## Current state (verified in code)
- `src/views/admin/stock-list/Stocks.jsx` serves two routes: `/admin/stock-list/stocks` (variant `stocks`, tabs
  "Stock View / Edit" = `activeTab 0` and "Stocklist view for clients" = `activeTab 1`) and
  `/admin/stock-list/main-db` (`views/admin/stock-list/index.jsx`, variant `main-db`, tab 0 only, tab list hidden).
  **There is no live "By Vessel" tab**: the "Stocklist By Vessel / By Client" tabs at ~5186 are wrapped in
  `{false && ...}`. Searching by vessel happens with the Vessel filter of tab 0. `activeTab` is persisted as 0..2 but only
  0 and 1 render.
- Tab 0 selection: `selectedRows` (`useState(new Set())`, line 611) and `isViewingSelected` (line 815). Both are plain
  component state, so they are **lost** when the user opens the edit page and comes back (NewStockItem
  `navigateBackFromEdit` does `history.push`, Stocks remounts). They do survive searches and paging while mounted.
- Tab 0 View Selected: `getFilteredStockByStatus` (~2005), `getFilteredStockByVessel` (~2147) and
  `getFilteredStockByClient` (~2189) only filter the loaded `stockList` (current search page) by the selected ids, so
  items ticked in an earlier search vanish.
- Tab 0 actions that use `allFilteredItems.filter(selectedRows.has)` (loaded rows only): Edit Selected
  (`handleNavigateToEdit` ~1749, uses `getFilteredStockByStatus()`), Copy Selected (~2950), Copy for request of cost
  (~2975), Export PDF (~3436), Export Excel (~3459). Merge PDF / CIPL PDF (`openMergePdf` ~3449) use the ids directly.
- Tab 1 selection: separate `clientViewSelectedRows` (line 670, keys `item.id || item.stock_item_id`). No View Selected
  button. Actions using `filteredAndSortedStock.filter(...)` (loaded rows only): Copy Selected (~2942), Copy for request
  of cost (~2985, two buttons: header ~5654 and toolbar ~6721), Export PDF (~3410), Export Excel (~3421), Selected totals
  (`clientViewSelectedItems` ~2231, modal ~7247).
- Filters/page/sort persist in **sessionStorage** (`readPersistedStockViewEditState` / `writePersistedStockViewEditState`,
  keys `narvi_stock_view_edit_state` and `narvi_stock_main_db_state`), not localStorage. The selection is not persisted.
- `src/api/stock.js` `getStockListApi` destructures a fixed list of params; an unknown `ids` would be dropped. No `ids`
  filter is documented in `docs/API_CONTRACT.md`. `active` accepts `"true" | "false" | "all"`
  (`constants/stockStatus.js` `resolveStockListActiveParam`).
- `getStockItemByIdApi` (`GET /api/stock/list/{id}`) exists but is only used to find attachments
  (`utils/stockAttachmentPreview.js`); its row shape vs the list rows is not documented. Not used by this spec (see Q3).
- Stock update payloads are diffs against the row passed to the edit page (`utils/stockUpdatePayload.js`
  `pickStockUpdateChangedFields`), so a slightly stale row only matters for fields the user edits.
- Reusable: `formatIdsParam` (`src/api/ledgerShared.js`), `mapWithConcurrency` (`src/utils/mapWithConcurrency.js`),
  `normalizeStockStatusKey` / `isArchiveStockStatus` (`src/constants/stockStatus.js`), pattern of the ledger `ids` filter
  (`src/api/ledgerCost.js` lines 26-34, API_CONTRACT "Ledger lists: ids filter").

## Scope per tab (decision: ALL stock list tabs)
| Screen / tab | Selection | Cross-search View Selected | Actions that must use the whole selection |
|---|---|---|---|
| Stock View / Edit (`/stock-list/stocks`, tab 0) | `selectedRows` | yes | Edit Selected, Copy Selected, Copy for request of cost, Export PDF, Export Excel (Merge/CIPL PDF already do) |
| StockDB Main (`/stock-list/main-db`, same tab 0 code) | `selectedRows`, own scope | yes | same as above |
| Stocklist view for clients (tab 1) | `clientViewSelectedRows`, own scope | yes (new button, Q2) | Copy Selected, Copy for request of cost (both buttons), Export PDF, Export Excel, Selected totals. No edit there today; none added |
| "By Vessel" / "By Client" (disabled code) | n/a | n/a | not shown in the app, untouched (Q1) |

Each scope keeps its own selection (Q2): `stocks:view`, `main-db:view`, `stocks:client`.

## Selection storage: in-memory module store (not sessionStorage, not localStorage)
New `src/utils/stockSelectionStore.js`, a plain module-level `Map` keyed by scope.
- Survives in-app navigation (edit page, Back, sidebar) because the JS module stays loaded in the SPA.
- Clears on reload / new tab / closing the tab by construction: the module is re-evaluated. sessionStorage would
  **survive F5** in the same tab (that is why filters survive reload today), so it would need an extra boot-time clear;
  localStorage would also leak across tabs and is wiped on boot except whitelisted prefixes (`utils/authStorage.js`).
- Holds row snapshots (whole stock rows) without JSON size limits or serialisation.
- Cleared on logout: `logoutUser` (`src/redux/actions/userActions.js`) calls `clearStockSelection()` so the next user
  in the same tab never sees it.
- Stocks.jsx reads it once on mount (`useState(() => readStockSelection(scope))`) and writes it back in an effect,
  the same pattern as `readPersistedStockViewEditState` / `writePersistedStockViewEditState`. Only one Stocks instance is
  mounted at a time, so no subscription is needed.

Stored per scope: `{ ids: number[] (pick order), snapshots: { [id]: row }, isViewingSelected: boolean }`.
`isViewingSelected` is stored too, so Back from the edit page returns to the View Selected list.

## UX
### Selecting (normal search mode)
- Ticking a row, "Select Page" and the header checkbox add ids **and** store a snapshot of the row. Unticking removes
  both. Changing filters, vessel, sort or page never clears the selection (as today).
- Whenever a list loads (any search, any page) and contains selected ids, their snapshots are refreshed with the new
  rows.
- Selection bar label: `Badge` "{n} selected" (colorScheme from theme, no hex) plus "({k} on this page)" when k < n,
  so the user sees that earlier picks are still there. Tab 1 shows the same label in its toolbar.
- Limit: `STOCK_SELECTION_MAX = 500` (Q5). Ticking or Select Page past the limit adds up to the limit and shows a
  warning toast "Selection is limited to 500 items. {x} were not added."
- "Clear Selection" empties ids, snapshots and View Selected for that scope (and the store).

### View Selected
- Button "View Selected" (tab 0 existing, tab 1 new) switches the table to **all selected ids**, across every search.
  It ignores the search filters (but the filters stay set). An info `Alert` above the table:
  "Viewing {n} selected items from all searches. Filters are not applied." with a "Show All" button.
- Data source:
  - Backend `ids` confirmed (gate on): load the ids with `GET /api/stock/list?ids=...&active=all&sort_by=...&page=1&page_size={chunk length}`,
    in chunks of `STOCK_IDS_CHUNK_SIZE = 100`, max 2 requests in flight (`mapWithConcurrency`). Loaded rows are kept in
    a local state of Stocks (not Redux), so the search list in Redux stays as it was.
  - Gate off (or the response shows the filter is ignored, see Edge cases): use the stored snapshots and show a
    warning line in the Alert: "Showing items as they were when you selected them. Values edited since may be out of date."
- Loading: the existing `stockTableLoading` spinner. Load error: error `Alert` with "Retry"; table falls back to
  snapshots so the user is never left with nothing.
- Pagination: hidden in View Selected. The footer shows "Showing all {n} selected items" (same place as the fetch-all
  text). Results count line shows "{n} selected items".
- Sort: frontend sort options (the custom ones in `getFilteredStockByStatus`) apply as today. API-driven sorts are sent
  as `sort_by` on each chunk; with one chunk (<= 100 ids) the order is the server's; with more chunks the chunks are
  joined in order (Q6). In snapshot mode API-driven sorts keep pick order.
- Unticking a row in View Selected removes it from the list at once (as today). When the selection becomes empty,
  View Selected ends and the normal search list shows.
- Missing ids (not returned: deleted, no access): warning `Alert` "{x} selected items could not be found: ID 123, 456"
  with a "Remove from selection" button. They are left out of edit, copy and exports (toast says how many were skipped).
- Status changed: rows always show the current status from the server. If any selected item is now on a Shipping or
  Delivery Instruction (`on_shipping`, `on_delivery` and their legacy spellings) or archived
  (`released`, `shipped`, `delivered`, `cancelled`), a warning `Alert` lists the count per group with a
  "Remove these from selection" button. Editing is **not** blocked (the edit page does not block it today; Q4).
- "Show All": leaves View Selected and shows the last search list **without refetching** (Redux `stockList` untouched),
  same page as before.
- Changing any search filter, the Active items switch or Fetch all while in View Selected ends View Selected (the
  normal debounced fetch then shows the new search). Changing the sort does not end it.

### Edit Selected (tab 0, both variants)
- Uses all selected items in pick order, not only loaded ones.
- Gate on: first loads fresh rows for the selected ids (same loader as View Selected; button shows `isLoading`), then
  navigates with those rows. If that load fails: warning toast, continue with the best rows we have
  (loaded rows, else snapshots).
- Gate off: uses loaded rows where present, else snapshots.
- Limit `STOCK_EDIT_MAX = 100` (Q5): above it the button is disabled with tooltip "Edit supports up to 100 items. Clear
  some rows." (Rows travel in `location.state`; hundreds of full rows in history state is a risk.)
- After a save the edit page returns as today; the selection is still there (Q7) and View Selected reloads fresh rows.

### Copy / exports
- Tab 0: Copy Selected, Copy for request of cost, Export PDF, Export Excel use the resolved selected items (all
  searches, pick order, missing ones skipped). The "No matching rows" toast stays for the case where nothing resolves.
- Tab 1: same for its five actions, including the Selected totals modal.

## Acceptance criteria
1. Tab 0: tick 2 items with Vessel = A, change Vessel to B, tick 3 items: the label shows "5 selected (3 on this page)".
2. Pressing View Selected then lists exactly those 5 items (gate on: loaded by ids; gate off: snapshots plus the
   out-of-date warning line), with the "Viewing 5 selected items from all searches" Alert and no pagination.
3. Show All returns to the vessel B list, same page, with no new `GET /api/stock/list` call.
4. Edit Selected (in or out of View Selected) opens the edit page with 5 rows, in pick order. Gate on: a fresh
   `ids` request is made first.
5. On the edit page, Back (or a successful save) returns to Stocks with the same 5 selected and, if it was on, View
   Selected still on.
6. Browser reload (F5) on Stocks: selection is empty and View Selected is off; filters still restore as today.
7. Logout then login in the same tab: selection is empty.
8. Copy Selected, Copy for request of cost, Export PDF and Export Excel output all 5 rows, also when only vessel B is
   loaded. Merge PDF / CIPL PDF behave as today with the 5 ids.
9. Tab 1: same as AC1-3 and AC8 with its own selection (including Selected totals); ticks in tab 0 do not appear in tab 1
   (if Q2 default is kept).
10. StockDB Main keeps a selection separate from Stocklist View/Edit.
11. A selected id that the server no longer returns shows in the "could not be found" Alert; "Remove from selection"
    drops it; edit and exports skip it with a toast count.
12. A selected item that is now On Shipping/Delivery Instr or archived shows in the status Alert; "Remove these from
    selection" drops them; Edit Selected is still allowed.
13. Ticking beyond 500 adds up to 500 and shows the limit toast; Edit Selected is disabled above 100 with the tooltip.
14. Changing a search filter while in View Selected ends View Selected and shows the new search; changing sort keeps it.
15. Unticking the last item in View Selected ends View Selected.
16. With the gate off, no request carries `ids`.
17. Unit tests for the new utils and the `ids` param pass; `npm run check` passes.

## State and API
- New module state: `stockSelectionStore` (above). Stocks.jsx keeps `selectedRows` / `clientViewSelectedRows` as Sets
  for rendering, plus `selectionSnapshots` / `clientSelectionSnapshots` objects, all initialised from the store.
- New local state in Stocks: `selectedViewRows`, `selectedViewStatus` (`idle|loading|ready|error|unsupported`),
  `selectedViewMissingIds`, per tab (or one object keyed by tab).
- `shippingOrdersFromStock` must be built from the rows on screen (View Selected rows when on), not only `stockList`.
- API (`src/api/stock.js`, `getStockListApi`): accept `ids` (array or comma string) and send it as comma-separated
  `ids` via `formatIdsParam`; omitted when empty. Nothing else changes. **`ids` is CONFIRMED by the backend.**
- Gate: `STOCK_LIST_IDS_FILTER_ENABLED` in `src/utils/stockSelection.js` (was `false` until confirmed; now `true`). No other code path sends `ids`.

### Contract (CONFIRMED, now in API_CONTRACT.md "Stock list ids filter")
`GET /api/stock/list?ids=101,102,103&active=all&sort_by=<as today>&page=1&page_size=3`
-> same envelope as today (`status`, `stock_list[]`, `total_count`, `page`, `page_size`, `total_pages`, `has_next`,
`has_previous`, `stock_status_options`), only rows whose `id` is in `ids`; unknown ids left out; bad ids -> 400.

### Backend request message (user sends; BR1-BR6)
> Stock list, new filter request (same idea as the `ids` filter you added to `GET /api/ledger/cost` and `/api/ledger/invoice`).
> The Stocklist View/Edit screen must show items the user ticked in several different searches (different vessels) in one
> list, then edit them. We need to load those items by id in one call.
> **BR1** Please add `ids` to `GET /api/stock/list`: `ids=101,102,103` = comma-separated stock list record ids (the `id`
> of each `stock_list` row, not `stock_item_id`). Return only those rows, same row shape and envelope as the normal list,
> working with `page`/`page_size` and `sort_by`/`sort_order`. We will send at most 100 ids per request, with
> `page=1&page_size=<number of ids>`.
> **BR2** With `ids`, we will also send `active=all`. Please confirm this returns the items whatever their status,
> including released/shipped/delivered/cancelled. Are other filters ANDed with `ids` (we will not send any)?
> **BR3** Unknown, deleted or not-permitted ids: please leave them out silently (not an error) so we can tell the user which
> ones are missing. Confirm.
> **BR4** Invalid ids (not numbers): 400 with a message like the ledger one ("ids must be a comma separated list of
> numbers.")?
> **BR5** Any maximum number of ids or URL length limit on your side? Is 100 per request fine?
> **BR6** Optional: does `GET /api/stock/list/{id}` return exactly the same fields as one row of the list? (We would use it
> only as a fallback.)
> Until you confirm, the frontend keeps `ids` switched off and shows saved copies of the selected rows instead.

## Gating (frontend behaviour before the backend confirms)
| Feature | Gate off (fallback / before confirmation) | Gate on (BR1-BR5 confirmed; ACTIVE now) |
|---|---|---|
| Cross-search selection, count badge, Clear, persistence across Back, clear on reload/logout | works | works |
| View Selected | snapshots + "may be out of date" line | fresh rows by `ids` |
| Missing-ids Alert | not shown (cannot know) | shown |
| Status Alert | from snapshot status (may be stale) | from fresh rows |
| Edit Selected | loaded rows, else snapshots | fresh rows by `ids` first |
| Copy / exports | loaded rows, else snapshots | loaded rows, else View Selected rows, else snapshots |

## Edge cases
- Backend ignores `ids` (as happened at first with the ledger `ids`, PROGRESS 007): if any returned row id was not
  requested, or more rows come back than ids sent, the loader marks the result `unsupported`, keeps only requested ids,
  falls back to snapshots for the rest, and logs `console.warn` once. No wrong rows are ever shown as "selected".
- Same id ticked twice / via Select Page again: deduped; pick order keeps the first time.
- Rows without a numeric `id` (tab 1 falls back to `stock_item_id` today): they can still be ticked and use snapshots,
  but are never sent in `ids` (`formatIdsParam` drops non-numeric values).
- An item edited on the edit page then Back: gate on, View Selected reloads fresh rows; gate off, only items in the
  current search get fresh snapshots (others keep old values; warning line covers it).
- Item ticked while "Active items" is off (archived): kept; loaded with `active=all`.
- Selection grows past 100 then the user presses Merge PDF: existing `validateMergeIds` message (unchanged).
- Empty selection + View Selected: button hidden (as today).
- 401 during the ids load: normal axios interceptor redirect; selection is kept in memory until reload/logout.
- Narrow widths: the selection bar already wraps (`flexWrap="wrap"`); new Alerts are full-width; id lists in the
  missing Alert are truncated after 10 ids with "and {x} more".

## Pure logic (src/utils, with unit tests)
`src/utils/stockSelection.js`:
- Constants: `STOCK_SELECTION_MAX = 500`, `STOCK_EDIT_MAX = 100`, `STOCK_IDS_CHUNK_SIZE = 100`,
  `STOCK_IDS_CONCURRENCY = 2`, `STOCK_LIST_IDS_FILTER_ENABLED = true` (confirmed).
- `normalizeStockId(value)` -> positive integer or `null`.
- `addToSelection(state, rows, max)` -> `{ state, added, skipped }` (ids in pick order + snapshots; dedupe; cap).
- `removeFromSelection(state, ids)` -> state (ids and snapshots removed; `isViewingSelected` false when empty).
- `refreshSnapshots(state, rows)` -> state (only for ids already selected; same object when nothing changed).
- `chunkIds(ids, size)` -> arrays of at most `size`, order kept, invalid ids dropped.
- `pickRequestedRows(rows, ids)` -> `{ rows (only requested, in pick order), missingIds, unexpected: boolean }`.
- `resolveSelectedItems(ids, { loaded, fetched, snapshots })` -> `{ items, missingIds }` (priority fetched > loaded >
  snapshot; pick order).
- `classifySelectedItems(items)` -> `{ onInstruction: [], archived: [] }` using `normalizeStockStatusKey` /
  `isArchiveStockStatus`.
- `formatSelectionLabel(total, onPage)` -> "5 selected (3 on this page)".
- `validateEditSelection(count)` -> message or `null`.

`src/utils/stockSelectionStore.js`: `getStockSelectionScope(variant, tab)`, `readStockSelection(scope)` (empty state
when none), `writeStockSelection(scope, state)`, `clearStockSelection(scope?)` (no arg = all scopes). Tests reset with
`clearStockSelection()` in `beforeEach`.

`src/utils/stockSelectionLoad.js`: `loadStockItemsByIds({ ids, fetchPage, sortBy, chunkSize, concurrency })` ->
`{ rows, missingIds, unsupported, errors }`. `fetchPage(params)` is injected (the screen passes `getStockListApi`), so the
test needs no axios. Uses `chunkIds`, `mapWithConcurrency`, `pickRequestedRows`.

## Files
Create: `src/utils/stockSelection.js` (+ `.test.js`), `src/utils/stockSelectionStore.js` (+ `.test.js`),
`src/utils/stockSelectionLoad.js` (+ `.test.js`), `src/api/stock.test.js` (only the `ids` cases; mock `./axios` like
`src/api/ledgerCost.test.js`).
Modify: `src/api/stock.js` (`ids` param), `src/views/admin/stock-list/Stocks.jsx`,
`src/redux/actions/userActions.js` (one `clearStockSelection()` call in `logoutUser`).
Docs after CP4 / backend answer: `docs/API_CONTRACT.md` (stock `ids` section, only once confirmed),
`docs/ARCHITECTURE.md` (selection store note).
Not touched: `NewStockItem.jsx`, `StockForm.jsx`. Touched later (fix loop 1): `stockListMemoRows.jsx`, only the tab 1 row key (`getStockRowKey`) so rows with just `stock_item_id` can be ticked.

## Risks
- R1 `Stocks.jsx` is ~7000 lines with many interlocked effects; keep each change local (source switch inside the three
  `getFilteredStockBy*` callbacks, one `selectedItems` memo per tab, handlers swapped to use it). No refactor.
- R2 Snapshot data can be stale in gate-off mode (mitigated by refresh on every list load, the warning line, and
  diff-based update payloads).
- R3 Backend may ignore `ids` at first (it happened with ledger `ids`); `pickRequestedRows` guard covers it.
- R4 Large `location.state` for Edit Selected; capped at 100 (Q5).
- R5 `npm run check` baseline: PROGRESS notes earlier pre-existing lint/build issues in `Stocks.jsx`; the developer
  must compare against the baseline before and after, and not fix unrelated lint (CLAUDE.md minimal diffs).
- R6 Browser ACs need a login; no test account is available today (same as 007-013).

## Open questions for CP1 (recommended default in brackets)
1. "By Vessel" tab: the only By Vessel / By Client tabs are disabled code. Is "all tabs" = Stock View/Edit,
   StockDB Main and Stocklist view for clients? [Yes; leave the disabled code alone.]
2. Tab 1 (view for clients): keep its own selection separate from tab 0, and add a View Selected button there?
   [Separate selections per tab and per page (stocks / main-db); add View Selected to tab 1.]
3. Before the backend confirms `ids`: show snapshots with a warning (a), use per-id `GET /api/stock/list/{id}` (b, row
   shape unconfirmed, BR6), or keep View Selected limited to loaded rows (c)? [a]
4. Items now On Shipping/Delivery Instr or archived: warn and allow edit, or block them from Edit Selected?
   [Warn + "Remove these" button, do not block.] Should "on an SO" (has `so_id`) also be warned? [No, SO is not a
   status and edits before SO/SI submission are the point of the feature.]
5. Limits: max selection 500, Edit Selected max 100 (Merge PDF stays 100)? [Yes.]
6. View Selected order with more than 100 items and a server-side sort: joined per chunk (not one global order). OK?
   [Yes; most selections are under 100.]
7. After a successful save from Edit Selected, keep the selection? [Keep; the user may export next. Clear Selection is
   one click.]
8. Changing a search filter while in View Selected ends View Selected. OK? [Yes.]

## Tasks
Each task: `npm run lint:changed` on touched files; util tasks include tests (`npm run test:ci`). Do not touch other
uncommitted work. T0 is for the user, not the developer.

- T0 User sends the backend message (BR1-BR6). Record answers at the end of this spec. Blocks only T10.
- T1 `src/utils/stockSelection.js` + test: constants, `normalizeStockId`, `addToSelection`, `removeFromSelection`,
  `refreshSnapshots`, `chunkIds`, `formatSelectionLabel`, `validateEditSelection`. Verify: tests for dedupe, pick order,
  cap 500 (added/skipped), empty -> view off, invalid ids, chunk sizes 0/1/100/101/250.
- T2 Same file + test: `pickRequestedRows`, `resolveSelectedItems`, `classifySelectedItems`. Verify: unexpected rows
  flagged, missing ids listed, priority fetched > loaded > snapshot, legacy status spellings classified.
- T3 `src/utils/stockSelectionStore.js` + test: scopes, read empty default, write/read round trip, clear one/all,
  returned state is a copy (mutating it does not change the store).
- T4 `src/utils/stockSelectionLoad.js` + test with an injected `fetchPage`: chunks of 100, max 2 in flight, params
  `{ ids, active: "all", sort_by, page: 1, page_size: chunk.length }`, one failing chunk -> `errors` + its ids missing,
  ignored-filter response -> `unsupported: true`.
- T5 `src/api/stock.js`: `ids` param via `formatIdsParam`; `src/api/stock.test.js`: sent as "1,2,3" when given, absent
  when empty/invalid, other params unchanged.
- T6 `src/redux/actions/userActions.js`: `clearStockSelection()` in `logoutUser`. Verify: store test or a small
  action test; lint.
- T7 `Stocks.jsx` tab 0 persistence: init `selectedRows`, snapshots, `isViewingSelected` from the store (scope by
  variant); write back in one effect; capture snapshots in `handleRowSelect` / `handleSelectAll`; refresh snapshots when
  `stockList` changes; Clear Selection clears the store; count label + limit toast. Verify in browser: AC1, AC5, AC6,
  AC10, AC13 (first part).
- T8 `Stocks.jsx` tab 0 View Selected: source switch in `getFilteredStockByStatus` (and `getFilteredStockByVessel` for
  consistency), gate-aware loading (T4 with `getStockListApi`) or snapshots, Alerts (info, missing, status with Remove
  buttons), hide pagination, counts text, `shippingOrdersFromStock` from rows on screen, end View Selected on filter
  change / empty selection, Show All without refetch. Verify: AC2, AC3, AC11, AC12, AC14, AC15, AC16.
- T9 `Stocks.jsx` tab 0 actions: one `stockViewSelectedItems` memo (`resolveSelectedItems`); Edit Selected (fresh load
  when gate on, cap 100, disabled tooltip), Copy, Copy cost, Export PDF, Export Excel use it. Verify: AC4, AC8, AC13.
- T10 Gate on (only after T0 answers confirm BR1-BR3): set `STOCK_LIST_IDS_FILTER_ENABLED = true`, adjust params to the
  confirmed contract, remove PROPOSED wording here, then `/update-docs` adds the stock `ids` section to API_CONTRACT.md.
  Verify: AC2/AC4 with real network calls.
- T11 `Stocks.jsx` tab 1: same as T7-T9 for `clientViewSelectedRows` (scope `stocks:client`), new View Selected / Show
  All button, its five actions + Selected totals use the resolved items. Verify: AC9.
- T12 `npm run check` (compare with baseline, R5); browser walk of AC1-16 with a login; ARCHITECTURE.md note via
  `/update-docs`.

## Backend answers (T0, confirmed; T10 done)
- BR1: `ids=101,102,103` = stock list record ids (not `stock_item_id`); same row shape and envelope; works with `page`, `page_size`, `sort_by`, `sort_order`.
- BR2: with `active=all` every status is returned (also without `active`; `active=true/false` still filter). Other filters are ANDed (we send none).
- BR3: unknown, deleted or not-permitted ids are silently left out; compare `total_count` / returned rows with the ids sent to find the missing ones.
- BR4: invalid ids -> HTTP 400 `{status:"error", message:"ids must be a comma separated list of numbers."}`. Empty `ids=` is ignored.
- BR5: up to 500 ids per request; we keep chunks of 100 with `page=1&page_size=<ids in chunk>`.
- BR6: do NOT use `GET /api/stock/list/single?stock_id=` as a fallback (different payload); use `ids` with one id.
- T10 result: `STOCK_LIST_IDS_FILTER_ENABLED = true`; PROPOSED wording removed from code; a failed load shows the backend message in the View Selected error Alert (`describeStockLoadErrors`); the `getStockListApi` error modal still also appears (unchanged).
