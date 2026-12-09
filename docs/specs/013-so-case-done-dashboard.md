# 013-so-case-done-dashboard: "SO case Done" tab (Turnover + Cost = Profit + Margin per client, per SO, per period)

Status: Implemented T1-T10 (CP1 and CP2 approved, all recommended). Browser-unverified (no login).
Branch: `staging` (no feature branch, CLAUDE.md hard rule). No commits by the architect.
Source: client request. Master Ledger > Dashboards gets a new tab "SO case Done". It shows Turnover, Cost, Profit and
Profit Margin per client, per SO and per period. The client says this is the only way to get accurate profit and
margin: an SO counts as done at its last client invoice date, so all its sales and costs fall into one period together.
This is "Step 2" from spec 012 Appendix A. The backend has now CONFIRMED a different contract from the one proposed
there: `so-done`, not `shipping-orders`, and no `so_date` param. This spec follows the confirmed contract only.

## Spec amendment (backend answers; supersedes the fetch-all design below)
The backend confirmed Q-B1 to Q-B6 and added `group_by=client|month` (see docs/API_CONTRACT.md, so-done section).
- **Replaces fetch-all.** The Client and Period views each send ONE request to `getDashboardSoDone` with `group_by`
  and `page_size=1`, enabled only while that view is open, and render the server `groups` (they cover all matching
  rows and follow `client_id` and the date range). Removed: `getDashboardSoDoneAll`, `dedupeSoDoneRows`,
  `isSoDoneLoadComplete`, `sumSoDoneRows`, `groupSoDoneByClient`, `groupSoDoneByMonth`, `SO_DONE_FETCH_PAGE_SIZE`,
  `SO_DONE_GROUP_MAX_ROWS`, and the "too many" and "incomplete / Reload" warnings (AC7 now: one request per grouped
  view, no cap, a failed request shows the error state with Retry). R1, R2 and R3 are closed.
- Margin is a ratio, null when sale is 0 (R3 confirmed). Paging has a fixed tie-breaker (Q-B2). Empty client,
  vessel and ids are `false` (normalised to "" / null). Errors are HTTP 400 `{status:"error", message}`.
- Period view: new util `fillSoDoneMonths` adds zero rows for months of the period the server omits (AC8 holds). There
  is no "Other" row; a server month outside the period (should not happen) is appended so sums stay exact.
- Client view: new util `soDoneClientGroups` labels the `client_id` false group "No client". The client row click
  calls `onClientChange(id, name)`; `handleClientChange(value, label)` in `index.jsx` uses the passed name when the
  id is not in the master list, so the Client select no longer shows blank / "All clients" for the filtered client.
- Total rows and tiles still come from the server `totals`.

## Confirmed backend contract (verbatim from the backend; the only endpoint this spec uses)
`GET /api/ledger/dashboard/so-done`
- Params:
  - `date_from`, `date_to`: YYYY-MM-DD, required.
  - Optional `client_id`, `page`, `page_size` (default 50, max 500).
  - Optional `sort_by`: `so_number` | `client` | `vessel` | `sale_usd` | `cost_usd` | `profit_usd` | `margin` | `last_invoice_date` (default).
  - Optional `sort_order`: `asc` | `desc` (default `desc`).
- Rows: `sale_order_id, so_number, client_id, client, vessel_id, vessel, is_mso, so_done_status, sale_usd, cost_usd, profit_usd, margin, last_invoice_date`.
- The response also has:
  - `totals {so_count, sale_usd, cost_usd, profit_usd, margin}` over ALL matching rows, not just the page;
  - `total_count, page, page_size, sort_by, sort_order`;
  - `available_fy`;
  - `undated {count, sale_usd, cost_usd}`.
- Rules:
  - An order is DONE when its status is set to Done manually. The date of its last client sales invoice places it in
    the period.
  - All the order's sales and costs count in its single row. Cancelled and Bunker lines are excluded.
  - A Done order with no dated invoice is not in the rows, only in `undated`.
  - MSO: a Done MSO has one row that includes its child orders (`is_mso` true). The children get no row of their own.
    A Done child whose MSO is not Done has its own row.

Nothing else is assumed. Anything this contract does not state is listed under Open questions (backend). Examples:
`margin` = ratio or percent, null-vs-false values, a sort tie-breaker, error shape.

## Goal
Add a ninth dashboard tab, "SO case Done" (`?tab=so-done`), with:
- a period filter (the same FY / period picker as the other period tabs) and an optional client filter;
- five stat tiles from the server `totals`: Turnover, Cost, Profit, Margin, SO count;
- a "Group by" switch: **SO** (default; one row per done order, server paging + server sort), **Client** and
  **Period (month)**. Client and Period are aggregated client-side over the COMPLETE matching set, never over one page;
- an undated note for Done orders without a dated client invoice.

Cost, Profit and Margin are matched per SO by definition here, so the spec 012 hiding (`showMatchedMetrics`, the
"Count by" select and its hint) does NOT apply to this tab.

## Research findings (closest patterns, with file:line)
1. **Tab registry**: `src/views/admin/ledger/dashboards/dashboardRegistry.js:11-27`. Each entry has `key`, `label`,
   `filter` (`none | period | fyMulti`) and the optional flags `supportsBasis`, `showInterval`, `needsClient`.
   SO Destinations / Origins (`:15-16`) are the model for `filter: "period", showInterval: false`.
2. **Page shell**: `src/views/admin/ledger/dashboards/index.jsx`.
   - The period filter renders for `filter === "period"` (`:250`, `:366-381`).
   - `basisControl` and the 012 hint render only when `supportsBasis` is set (`:253`, `:274-276`).
   - `clientControl` renders only when `needsClient` is set (`:278-294`), using `SearchableSelect`, which is
     clearable by default (`components/forms/SearchableSelect.jsx:64`).
   - Clear filters resets `clientId` (`:208-209`, `utils/ledgerDashboardFilters.js:40-45`).
   - Every tab receives `period, interval, basis, clientId, clientLabel, regionFys` (`:422-429`).
   - `clientId` is ONE page-level value, shared with Client Turnover.
3. **Closest tab to copy**: `tabs/ClientTurnoverTab.jsx`. It copies four things:
   - params `useMemo` incl. `client_id` (`:38-47`);
   - `useLedgerDashboard` (`:48-50`);
   - tiles (`:94-104`);
   - the money table with negative colouring via `moneyColor` (`:108`, `:150-160`) and `formatDashboardMoney` / `formatMarginPct`.

   `tabs/TurnoverTab.jsx` is the model for the per-period table + chart (`:44-91`, `:150-205`).

   `tabs/ClientStatsTab.jsx` is the model for the client-side sort:
   - `sortRows` + `LedgerSortableHeader` (`:90-100`, `:128-150`);
   - `handleSort`, where text columns go asc first and numbers desc first (`:128-131`);
   - `TruncatedText` (`:43-53`).
4. **Data hook**: `src/hooks/useLedgerDashboard.js`.
   - Latest-response guard and `enabled` flag (`:9`, `:26-30`).
   - It reports `available_fy` to the page (`:38`), so the FY picker range works with no extra wiring.
5. **API module**: `src/api/ledgerDashboard.js`.
   - Shared helpers: `request` (`:41-46`), `num` / `marginOrNull` / `str` / `strOrNull` / `idOrNull` / `list` /
     `firstDefined` (`:22-39`, `:147`), `normalizeUndated` (`:80-95`) and `normalizeAvailableFy` (`:102-116`).
   - The flat `{count, sale_usd, cost_usd}` undated shape is already handled: `count` plus every `*_usd` key.
   - `buildPeriodParams` (`:49-58`) would also send `interval/basis/so_date`, so this endpoint needs its own
     whitelist builder.
   - Tests: `src/api/ledgerDashboard.test.js` (`jest.mock("./axios")` with `api.get.mockResolvedValue`, `:15-21`).
6. **Endpoint map**: `src/config/api.js:70-80` (`LEDGER_DASHBOARD_*` block).
7. **Pure helpers to reuse**:
   - `src/utils/ledgerDashboardData.js`: `formatMarginPct` (`:87-90`), `marginPct` (`:79-84`), `sortRows` (`:145-159`),
     `buildMoneyBarOptions` (`:167-185`), `formatUndatedNote` (`:50-76`; its flat-shape wording is generic, see Design).
   - `src/utils/ledgerDashboardPeriod.js`: `monthKeysBetween` (`:104-120`), `bucketLabel` (`:139-147`, "2026-03" -> "Mar 2026").
   - `src/utils/ledgerDisplay.js:1-22`: `soDoneStatusLabel` / `soDoneStatusColor` (badge text and colour, the same as the
     ledger lists' "SO Status" column).
   - `src/utils/dateFormat.js:20`: `formatDateDMY`.
   - `src/utils/mapWithConcurrency.js`: parallel page fetch that never rejects.
   - `formatDashboardMoney`: `src/views/admin/default/dashboardUtils.js`.
8. **Server paging footer**: `src/views/admin/ledger/cost/index.jsx:1675-1714` (Previous / 5 numbered / Next / Last).
   The server-sort header is `components/ledger/LedgerSortableHeader.jsx`.
9. **SO detail link**:
   - Route `/admin/shipping-orders/:id` (`src/routes.js:672-678`). MSOs open the same route
     (`views/admin/shipping-order/MsoTab.jsx:228`).
   - `sale_order_id` IS the shipping order id: `components/shipping-order/ShippingOrderLedgerCosts.jsx:34,46` loads
     `/api/ledger/cost?sale_order_id=<SO id>`.
   - Link pattern: Chakra `Link as={RouterLink}` (`components/ledger/LedgerEntryTable.jsx:27,357`).
10. **Tiles / panel**:
    - `components/ledger/dashboards/DashboardStatTiles.jsx`: tile types `usd | percent | count`, `columns` prop, and
      `negativeRed` defaulting to on.
    - `DashboardPanel.jsx`: loading / error with Retry and the 404 text / empty via `emptyText` / dim-while-reloading.
      The empty state hides `children`, which matters for the undated note (see Edge cases).

## Design

### Registry and page
- New entry, appended LAST (Q1):
  `{ key: "so-done", label: "SO case Done", filter: "period", showInterval: false, clientOptional: true, needsClient: false, Component: SoDoneTab }`.
  - No `supportsBasis`, so no "Count by" select and no 012 hint.
  - `showInterval: false`: the endpoint has no `interval`, and month grouping is fixed in the Period view.
- `index.jsx` (minimal diff): render `clientControl` when `activeTab.needsClient || activeTab.clientOptional`. When
  the field is optional, the placeholder reads "All clients" (the existing `SearchableSelect` clear button empties it).
  Nothing else on the page changes.

### Count by: not applicable
The tab ignores the `basis` prop and never sends `basis`, `so_date` or `interval`. Its one rule (last client invoice
date of a Done order) is fixed by the backend. It does not import `utils/ledgerDashboardMetrics`, so Cost, Profit and
Margin are always shown.

### Data loading (the safe approach for totals and grouping)
Two requests, never mixed:
1. **SO view (default)**: `getDashboardSoDone({date_from, date_to, client_id, page, page_size: 50, sort_by, sort_order})`.
   One page per request. The tiles and the table's Total row use the server `totals` (all matching rows). The table
   shows one page.
2. **Client / Period views**: `getDashboardSoDoneAll({date_from, date_to, client_id}, {maxRows})`.
   - It fetches page 1 with `page_size: 500`, then pages 2..N (N = ceil(total_count / 500)) with
     `mapWithConcurrency(limit 3)`.
   - Rows are de-duplicated by `sale_order_id`.
   - `complete` is true only when every page succeeded AND the unique row count equals `total_count`.
   - If `total_count > maxRows` (constant `SO_DONE_GROUP_MAX_ROWS = 5000`, i.e. 10 requests), it stops after page 1
     and returns `tooMany: true` with no rows.
   - Any failed page rejects the whole call (error state with Retry). It never returns partial grouping.
   - Page requests use a fixed sort `sort_by=so_number, sort_order=asc` (a unique-ish key) to limit row drift between
     pages. Whether the server adds a tie-breaker is Q-B2.
   - Both grouped views use the SAME loaded set (one fetch, keyed by period + client). Switching Client <-> Period
     does not refetch.

   The grouped views compute every group with pure helpers from summed USD values:
   margin = `marginPct(profit, sale)`, null when sale is 0. They never average row margins.
   - The Total row and the tiles always come from the server `totals`.
   - If `complete` is false (duplicates or missing rows after paging), a warning sits above the table: "Some orders
     changed while loading; group totals may not match the tiles. Reload." It has a Reload button.
3. The two hook instances use `useLedgerDashboard(..., { enabled })` with `enabled = groupBy === "so"` and
   `enabled = groupBy !== "so"`. The latest-response guard already exists.

Why not group the paged rows: a page holds 50 of possibly hundreds of orders, so per-client or per-month sums over it
would be wrong. The tiles avoid the problem by using `totals`. Grouped tables need every row or a server-side group-by.
The contract has no group-by, so asking for one is Q-B1 (it would remove the fetch-all cost).

### Views
- **Group by switch**: a `ButtonGroup` (segmented, `size="sm"`, like the Client Stats metric switch) with SO | Client |
  Period. It sits in the panel `actions` slot. The value is tab-local state, default "SO" (Q2). Changing period or
  client resets the SO view to page 1. Changing sort resets to page 1.
- **SO view columns**:

  | Column | Content | Sortable |
  |---|---|---|
  | SO Number | Link to `/admin/shipping-orders/{sale_order_id}`. Plain text when the id is missing. An "MSO" badge sits beside it when `is_mso`. | `so_number` |
  | Client | Name, truncated with a tooltip | `client` |
  | Vessel | Name, or "—" | `vessel` |
  | Done status | Badge via `soDoneStatusLabel` / `soDoneStatusColor` | no (not in the contract's `sort_by`) |
  | Sale USD | Formatted money | `sale_usd` |
  | Cost USD | Formatted money | `cost_usd` |
  | Profit USD | Formatted money, red when negative | `profit_usd` |
  | Margin | `formatMarginPct`, red when negative | `margin` |
  | Last invoice date | `formatDateDMY`, "—" when missing | `last_invoice_date` |

  - The Total row comes from `totals` and is labelled "Total (all N orders)".
  - Headers use `LedgerSortableHeader` (server sort). The active arrow follows the server-echoed `sort_by/sort_order`
    when they are valid, otherwise the requested values.
  - Default sort: `last_invoice_date desc`.
  - The pager footer copies the Cost DB footer and adds "Showing a-b of total_count". It is hidden when there is one page.
- **Client view**:
  - Columns: Client, SO count, Sale USD, Cost USD, Profit USD, Margin.
  - Client-side sort via `sortRows` + `LedgerSortableHeader`, default `sale_usd desc`.
  - The Total row comes from `totals`.
  - Clicking a client name sets the page client filter and switches to the SO view (Q5; drop if not wanted).
- **Period view**:
  - Columns: Month (`bucketLabel`), SO count, Sale USD, Cost USD, Profit USD, Margin.
  - Every month of the selected period is listed in date order (`monthKeysBetween(date_from, date_to)`). A month
    with no orders shows 0.
  - A month comes from `last_invoice_date.slice(0, 7)`. A row whose month is outside the period goes to an "Other"
    row; that should never happen, but the row keeps the sums exact.
  - Not sortable, like the Turnover table.
  - Optional bar chart (Sale / Cost / Profit per month) via `DashboardChart` + `buildMoneyBarOptions`, copying
    `TurnoverTab.jsx:80-109` (Q4).
  - The Total row comes from `totals`.
- **Tiles**, from `totals`: Turnover (`sale_usd`, `negativeRed: false`), Cost (`cost_usd`, `negativeRed: false`),
  Profit (`profit_usd`), Margin (`margin`, percent) and SO count (`so_count`, type `count`). Use
  `columns={{ base: 1, sm: 2, xl: 5 }}`.
- **Undated note**: `formatSoDoneUndatedNote(undated)` returns "N done order(s) without a client invoice date are not
  included (Sale $X, Cost $Y)." It returns "" when count is 0 or `undated` is absent. It is shown in every view, under
  the table.

### Pure logic: new `src/utils/ledgerSoDone.js` (+ `.test.js`)
- Constants:
  - `SO_DONE_SORT_KEYS` (the 8 contract keys) and `DEFAULT_SO_DONE_SORT = { sortBy: "last_invoice_date", sortOrder: "desc" }`;
  - `SO_DONE_PAGE_SIZE = 50`, `SO_DONE_FETCH_PAGE_SIZE = 500` (the contract max), `SO_DONE_GROUP_MAX_ROWS = 5000`;
  - `SO_DONE_GROUP_BY = ["so", "client", "period"]`.
- `nextSoDoneSort(current, key)`: the same key toggles the order. A new text key (`so_number`, `client`, `vessel`)
  starts `asc`; a new number or date key starts `desc`. An unknown key falls back to `DEFAULT_SO_DONE_SORT`.
- `soDonePageInfo(totalCount, page, pageSize)` -> `{ totalPages, from, to, hasPrevious, hasNext }`. 0 rows gives
  totalPages 0 and from/to 0.
- `dedupeSoDoneRows(rows)`: the first occurrence per `sale_order_id` is kept. Rows with no id are kept, keyed by
  `so_number`.
- `sumSoDoneRows(rows)` -> `{ so_count, sale_usd, cost_usd, profit_usd, margin }`. `profit_usd` is the summed row
  profit (not sale - cost recomputed), and margin = `marginPct(profit, sale)`.
- `groupSoDoneByClient(rows)` -> `[{ key, client_id, client, ...sum }]`. Rows without a client are grouped under the
  label "No client".
- `groupSoDoneByMonth(rows, { date_from, date_to })` -> one entry per month key with label and sums, plus an `other`
  entry only when needed.
- `isSoDoneLoadComplete(rows, totalCount)` -> boolean.
- `formatSoDoneUndatedNote(undated)`.
- `soDoneDetailPath(id)` -> `/admin/shipping-orders/{id}`, or `""` when there is no id.

### API: `src/api/ledgerDashboard.js`
- `getDashboardSoDone(params)`:
  - Whitelisted params: `date_from, date_to, client_id, page, page_size, sort_by, sort_order`. Empty values are left
    out. `page_size` is clamped to 1..500. A `sort_by` that is not in the contract list is dropped, and so is a
    `sort_order` that is not `asc` / `desc`.
  - The fallback error text is "Failed to load SO case Done".
  - The normalised result is:
  ```
  { period, rows: [{ sale_order_id, so_number, client_id, client, vessel_id, vessel, is_mso, so_done_status,
                     sale_usd, cost_usd, profit_usd, margin, last_invoice_date }],
    totals: { so_count, sale_usd, cost_usd, profit_usd, margin },
    total_count, page, page_size, sort_by, sort_order, undated, available_fy }
  ```
  - Ids go through `idOrNull`, names through `str` (`false` becomes ""), money through `num`, margin through
    `marginOrNull`.
  - `is_mso` is true only for `true`, `1`, `"1"` and `"true"`.
  - `last_invoice_date` goes through `strOrNull`.
  - `total_count` falls back to `totals.so_count`, then `rows.length`.
  - `undated` and `available_fy` come from `normalizeMeta`.
- `getDashboardSoDoneAll(params, { maxRows = 5000, concurrency = 3 } = {})`: the result has the same shape plus
  `{ complete, tooMany }`, with rows de-duplicated. It may import `utils/mapWithConcurrency` and `utils/ledgerSoDone`
  (src/api already imports utils, e.g. `api/attachments.js:3`).

## Acceptance criteria
- AC1. **Tab**: "SO case Done" appears last in the tab strip. `?tab=so-done` opens it, reload keeps it, and an unknown
  tab still falls back to Cash. It mounts and fetches only when active (`isLazy`).
- AC2. **Filters**: the period filter (Current FY / Previous FY / FY ... / Custom range) shows with NO interval select
  and NO "Count by" select. The Client select shows with the placeholder "All clients" and can be cleared. No 012 hint
  is shown. "Clear filters" resets the period and the client.
- AC3. **Requests**: the SO view request carries exactly `date_from`, `date_to`, `page`, `page_size=50`, `sort_by`,
  `sort_order`, plus `client_id` only when a client is chosen. No request from this tab ever carries `interval`,
  `basis` or `so_date`. The default request has `sort_by=last_invoice_date&sort_order=desc&page=1`.
- AC4. **Tiles**: five tiles (Turnover, Cost, Profit, Margin, SO count) show `totals` values. They are identical on
  every page and in every Group by view for the same filters. Negative Profit / Margin show in the theme red token.
- AC5. **SO table**: the columns are as in Design, in that order.
  - Money is formatted with `formatDashboardMoney` ("—" for null) and margin with `formatMarginPct`.
  - Negative Profit and Margin cells use `red.500` / `red.300` (dark mode) via `useColorModeValue`.
  - An MSO row shows an "MSO" badge. A row with `sale_order_id` links to `/admin/shipping-orders/{id}`
    (ctrl/cmd-click opens a new tab).
- AC6. **Server sort and paging**: clicking a sortable header sends the new `sort_by/sort_order` and resets to page 1.
  The pager shows "Showing 51-100 of N" on page 2 and disables Previous on page 1 and Next / Last on the last page.
  Changing the period or client resets to page 1.
- AC7. **Grouped views are complete or explicit**:
  - Client or Period loads every page (`page_size=500`). Each group's SO count / Sale / Cost / Profit equals the sum of
    its orders, and the group margin = group profit / group sale.
  - With a complete load, the sum of all groups equals `totals` (unit-tested with fixtures).
  - When `total_count > 5000`, no grouped table is shown. A message reads "Too many orders to group (N). Choose a
    shorter period or a client." The tiles still show.
  - When the load is incomplete, the warning with Reload shows (Design).
  - A failed page shows the error state with Retry.
- AC8. **Period view**: one row per month of the selected period in date order. Empty months show SO count 0 and money
  0. The month is taken from `last_invoice_date`.
- AC9. **Client view**: one row per client, sortable client-side (default Sale desc, Client asc first). The Total row
  comes from `totals`.
- AC10. **States**:
  - Loading shows a spinner, or dims the previous content.
  - An error shows the server message (HTTP 400 for missing dates) or, for 404, "This dashboard is not available on
    the server yet." with Retry.
  - Empty (`total_count` 0) shows "No done orders with a client invoice in the selected period.", followed by the
    undated note text when there is one (in `emptyText`, because the panel hides children when empty).
  - An invalid custom period shows "Fix the period above to load this dashboard." and sends no request.
- AC11. **Undated note**: when `undated.count > 0`, the muted note "N done orders without a client invoice date are
  not included (Sale $X, Cost $Y)." shows in every view. With no `undated` or count 0, no note.
- AC12. **No 012 hiding**: under any stored `basis` (`invoice`, `so-created` or `so-invoice`), Cost, Profit and Margin
  are visible in tiles and tables. `SoDoneTab.jsx` does not import `ledgerDashboardMetrics`.
- AC13. **Other tabs unchanged**: the only changes outside the new files are the one-line client-control condition and
  placeholder in `index.jsx`, the registry line, the config key and the API functions. The other tabs' requests and
  rendering are identical.
- AC14. **Tests and checks**: `src/utils/ledgerSoDone.test.js` and the new cases in `src/api/ledgerDashboard.test.js`
  pass, and so do all existing tests. `npm run lint:changed`, `npm run test:ci` and `npm run check` pass.

## State & API changes
- **Config**: `LEDGER_DASHBOARD_SO_DONE: "/api/ledger/dashboard/so-done"` in `src/config/api.js` (the dashboards block).
- **API**: `getDashboardSoDone`, `getDashboardSoDoneAll` (Design).
- **Redux**: none.
- **Page state** (`narvi_ledger_dashboards_state`): no new fields.
  - `clientId` / `clientLabel` are reused and so are SHARED with Client Turnover (Q3).
  - `tab: "so-done"` becomes a valid stored value through the registry.
- **Tab-local state** (not persisted, Q2): `groupBy`, `page`, `sort` (SO view) and `groupSort` (Client view).
- **Docs**: a new `docs/API_CONTRACT.md` section, "Ledger dashboard: SO case Done (`so-done`, confirmed by backend)",
  with the contract text above.

## Files
### Create
| Path | Purpose |
|---|---|
| `src/utils/ledgerSoDone.js` | Constants + pure helpers (Design). |
| `src/utils/ledgerSoDone.test.js` | Unit tests (T2). |
| `src/views/admin/ledger/dashboards/tabs/SoDoneTab.jsx` | The tab (thin: hooks + JSX; logic in the util). |

### Modify
| Path | Change |
|---|---|
| `src/config/api.js` | `LEDGER_DASHBOARD_SO_DONE` key. |
| `src/api/ledgerDashboard.js` | `getDashboardSoDone`, `getDashboardSoDoneAll`, param whitelist. |
| `src/api/ledgerDashboard.test.js` | Normaliser, params and fetch-all cases (T3). |
| `src/views/admin/ledger/dashboards/dashboardRegistry.js` | New entry + import. Comment: `clientOptional` flag. |
| `src/views/admin/ledger/dashboards/index.jsx` | `clientControl` also for `clientOptional`. Placeholder "All clients" when optional. |
| `docs/API_CONTRACT.md` | New so-done section (T1). |
| `docs/specs/004-ledger-dashboards.md` | One cross-ref line: "Tab 9 SO case Done, see 013". |
| `docs/specs/012-dashboard-matched-cost-profit.md` | One line under Appendix A: "Superseded by 013 (confirmed contract `so-done`)". |
| `docs/PROGRESS.md` | Phase updates. |

### Not modified
`ledgerDashboardMetrics.js`, `ledgerDashboardFilters.js`, `DashboardPanel.jsx`, `DashboardStatTiles.jsx`,
`DashboardUndatedNote.jsx` (the tab renders its own muted `Text` with the same tokens), every other tab, and
`useLedgerDashboard.js`.

## Edge cases
- **Empty result with undated orders**: the panel hides children when empty, so the undated text is appended to
  `emptyText` (AC10).
- **Client shared with Client Turnover**: a client picked on one tab filters the other. This is visible in the select;
  Clear filters resets it. See Q3.
- **Stale client label** (a client picked while the master list is loading): `fallbackDisplay={state.clientLabel}`,
  as today.
- **Row with `sale_order_id` false / null**: SO Number shows as plain text with no link. Rows with no id are not
  merged (`dedupeSoDoneRows`).
- **Missing client / vessel** (`false`): shown as "—". In the Client view they are grouped as "No client".
- **`last_invoice_date` missing on a row** (should not happen: such orders are undated): the cell shows "—". In the
  Period view the row goes to "Other" so the sums still match.
- **Sale 0 or negative** (credit notes): margin `null` shows "—". A negative sale is shown as is. Group margin uses
  summed values.
- **MSO child order rows**: a child gets its own row only when its MSO is not Done. Not an error, no special UI; the
  "MSO" badge marks only `is_mso` rows.
- **Paging while data changes**: a duplicate or missing row in the SO view is tolerated (it is a list). In grouped
  views it triggers the incomplete warning.
- **Page beyond the last page** (rows deleted between requests): if `rows` is empty and `page > 1`, go to page
  `totalPages` (or 1) automatically, once.
- **Custom range over 36 months**: `validatePeriod` uses the stored `interval` even though no interval select shows.
  This is pre-existing behaviour on Destinations / Origins too. Out of scope here; noted as R5.
- **Stored `basis`**: ignored by this tab (AC12).
- **Server echoes a different `sort_by`** (unsupported key): the header follows the echo.

## Risks
- **R1. Fetch-all cost**: grouped views may need up to 10 requests of 500 rows. One FY of done orders for this client
  is likely in the low thousands at most, but that is unverified. The cap, the message and Q-B1 (a server group-by)
  mitigate it.
- **R2. Paging consistency**: without a unique sort tie-breaker, rows can shift between pages. Dedupe plus the
  completeness check make this visible instead of silently wrong (Q-B2).
- **R3. Margin units**: the other dashboards treat `margin` as a ratio (0.12 = 12%), and this spec assumes the same.
  If so-done sends a percent, every margin is 100x off (Q-B3). Verify on staging before CP4.
- **R4. Browser verification**: needs a staging login, as for 004 / 010 / 011 / 012. Unit tests cover the util and
  the API module only.
- **R5. Pre-existing**: the 36-month validation message mentions a hidden interval select.

## Out of scope
- Any endpoint, param or field beyond the confirmed contract (no `so_date`, no vessel filter, no group-by param).
- Exports (Excel / PDF) of this tab.
- Changing Count by, the 012 metrics rules or any other tab.
- Persisting Group by / sort / page across sessions.
- Drill-down into an order's invoice and cost lines (the SO detail link covers it).
- Fixing the 36-month validation message (R5).

## Open questions for CP1 (each with a recommended default)
1. **Tab position**: *Recommended:* last, after Client Turnover. *Alternative:* right after Turnover.
2. **Default Group by, and persistence**: *Recommended:* default SO (always server-paged and exact, with no fetch-all
   cost). Group by, sort and page are tab-local and reset when the tab remounts. *Alternative:* default Client, which
   costs a fetch-all on every open.
3. **Shared client filter with Client Turnover**: *Recommended:* share it (one page-level client, as built). *Alternative:*
   a separate `soDoneClientId` in page state (more code, two client values to explain).
4. **Chart in the Period view**: *Recommended:* yes, Sale / Cost / Profit bars per month, reusing the Turnover chart
   pattern (cheap, and consistent with the other tabs). *Alternative:* table only for v1.
5. **Client row click goes to the SO view filtered by that client**: *Recommended:* yes. *Alternative:* no click action.
6. **Grouped-view cap**: *Recommended:* 5000 orders (10 requests of 500). *Alternative:* a lower cap (e.g. 2000), or
   no cap with a progress text.
7. **Page size**: *Recommended:* fixed 50 (the contract default). *Alternative:* a 50 / 100 / 200 select like the
   Cost DB.
8. **SO link target**: *Recommended:* same tab (normal link; ctrl / cmd-click for a new tab). The dashboard filters
   survive through sessionStorage. Group by / page reset (Q2).
9. **Period grouping granularity**: *Recommended:* months only. *Alternative:* add Quarter (FY quarters), which needs
   the quarter key helper exported from `ledgerDashboardPeriod.js`.

### Backend questions (not blocking; frontend uses the documented fallbacks)
- **Q-B1.** Could the endpoint accept `group_by=client|month` and return the aggregates server-side? That would replace
  the fetch-all approach. Until answered, use fetch-all with the cap.
- **Q-B2.** Does paging use a unique tie-breaker (e.g. `sale_order_id`) after `sort_by`? If yes, the incomplete
  warning should never appear.
- **Q-B3.** Is `margin` a ratio (0.125), as on the other dashboards? Is it `null` when sale is 0?
- **Q-B4.** Are `client`, `vessel`, `vessel_id` and `last_invoice_date` ever `false` / `null` on a row? Is
  `so_done_status` always `done`, or can a Done order later be `archive` (ledgerDisplay knows `archive`) and still count?
- **Q-B5.** Error shape and status for missing or invalid `date_from` / `date_to` (assumed 400 with `{status:"error", message}`).
- **Q-B6.** Does `available_fy` use the same shape as the other dashboards?

## Tasks
Each task ends with `npm run lint:changed` and `npm run test:ci` passing. The developer commits per task on `staging`
only when the workflow step says so. Order: T1 -> T2 -> T3 -> T4 -> T5 -> (T6, T7, T8 in any order) -> T9 -> T10.

- **T1. Contract + config.** Add the so-done section to `docs/API_CONTRACT.md`, using the confirmed text verbatim
  (params, rows, response fields, rules). Add `LEDGER_DASHBOARD_SO_DONE` to `src/config/api.js` under the dashboards
  block with the comment "SO case Done (confirmed by backend)".
  *Verify:* `getApiEndpoint("LEDGER_DASHBOARD_SO_DONE")` returns `/api/ledger/dashboard/so-done` (covered in T3).
- **T2. Util `src/utils/ledgerSoDone.js` + tests.** Tests cover:
  - `nextSoDoneSort`: toggle, text asc first, number desc first, unknown key falls back to the default;
  - `soDonePageInfo`: 0 rows, exact multiple, last partial page, page 2 of 50 gives 51-100;
  - `dedupeSoDoneRows`: duplicate ids, rows without an id kept;
  - `sumSoDoneRows`: margin from sums, sale 0 gives null, negative profit;
  - `groupSoDoneByClient`: two clients, "No client";
  - `groupSoDoneByMonth`: empty months filled, date order, out-of-period row goes to Other;
  - `isSoDoneLoadComplete`;
  - `formatSoDoneUndatedNote`: singular / plural, absent, count 0;
  - `soDoneDetailPath`;
  - with a 6-row fixture, the sum of the groups equals `sumSoDoneRows(all)` for both groupings.

  *Verify:* the new suite passes.
- **T3. API functions + tests.** `getDashboardSoDone` and `getDashboardSoDoneAll` in `src/api/ledgerDashboard.js`.
  Tests:
  - params whitelist: no `interval/basis/so_date`, empty values omitted, page_size clamp, invalid sort dropped;
  - normaliser: `false` values, `is_mso` variants, `margin` null, `total_count` fallback, undated flat shape,
    available_fy;
  - fetch-all: 1 page; 3 pages; a duplicate across pages gives `complete: false`; `total_count > maxRows` gives
    `tooMany` after one call; a rejected page rejects.

  *Verify:* all `ledgerDashboard` api tests pass, old and new.
- **T4. Registry + page.** Registry entry (AC1). `index.jsx` client control for `clientOptional` with the "All
  clients" placeholder (AC2). Create `SoDoneTab.jsx` as a stub that renders `DashboardPanel` with the title
  "SO case Done".
  *Verify:* by hand, `?tab=so-done` shows the filters per AC2, and other tabs are unchanged.
- **T5. SO view.** Paged request, tiles, table, server sort, pager, link, MSO badge, negative colouring, all states,
  undated note (AC3-AC6, AC10-AC12).
  *Verify:* by hand on staging. The network params match AC3. The tiles do not change when paging.
- **T6. Group by switch + fetch-all wiring.** `ButtonGroup` in `actions`; the second `useLedgerDashboard` with
  `getDashboardSoDoneAll`; the tooMany message and the incomplete warning (AC7).
  *Verify:* by hand, switching to Client shows one batch of `page_size=500` requests; switching to Period sends none.
- **T7. Client view** (AC9, Q5).
  *Verify:* by hand, the sum of the client rows matches the tiles on a complete load.
- **T8. Period view** (AC8, plus the chart if Q4 = yes).
  *Verify:* by hand, all FY months are listed, and the empty months show 0.
- **T9. Full check.** Run `npm run check`.
  *Verify:* exit 0. `git diff --stat` shows no change in the "Not modified" files (AC13).
- **T10. Docs.** Add the 004 and 012 cross-reference lines, record the CP1 answers in this spec, update PROGRESS.
  *Verify:* the docs diff only.
