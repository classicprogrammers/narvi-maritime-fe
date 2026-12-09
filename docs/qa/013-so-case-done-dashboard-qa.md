# QA 013: SO case Done dashboard

Scope: uncommitted changes on `staging`, spec `docs/specs/013-so-case-done-dashboard.md` (AC1-AC14).

## Checks run
- `npm run test:ci`: 86 suites passed, 800 passed, 4 skipped (pre-existing), 0 failed. Includes `src/utils/ledgerSoDone.test.js` (26 tests) and the new "SO case Done" block in `src/api/ledgerDashboard.test.js`.
- `npm run build`: compiled, build folder produced.
- ESLint on the changed/new src files (utils, api, dashboards dir): no output, clean.
- Unit tests added: none. Existing util and api tests already cover every pure-logic item listed in T2/T3 (sort toggling, page info, dedupe, sums, groupings, completeness, undated note, detail path, whitelist, normaliser, fetch-all incl. tooMany, duplicates, rejected page, concurrency).
- Browser walkthrough: NOT DONE. The app needs login and docs/TESTING.md says to use a test account supplied by the user; none exists. No credentials were guessed. All browser-only criteria are marked UNVERIFIED and checked by code inspection only.

## Criteria
Legend: PASS = verified by code and/or unit test. UNVERIFIED = needs browser on staging (code looks correct).

| AC | Result | Evidence |
|---|---|---|
| AC1 Tab last, `?tab=so-done`, lazy | PASS (code) / UNVERIFIED (browser) | Registry entry appended last (`dashboardRegistry.js`); `isLazy` on Tabs in `index.jsx:332`. Unknown-tab fallback is untouched code. |
| AC2 Filters | PASS (code) / UNVERIFIED (browser) | `filter: "period"`, `showInterval: false`, no `supportsBasis` so no Count by / 012 hint. `clientControl` shown for `clientOptional`, placeholder "All clients", SearchableSelect is clearable. Clear filters code untouched. |
| AC3 Requests | PASS (unit + code) | `buildSoDoneParams` whitelists date_from/date_to/client_id/page/page_size/sort_by/sort_order; test proves interval/basis/so_date/other are dropped and empty client_id omitted. Tab params = those fields only; default sort `last_invoice_date desc`, page 1, page_size 50. |
| AC4 Tiles | PASS (code) / UNVERIFIED (browser) | 5 tiles from `data.totals`; Turnover/Cost `negativeRed:false`, Profit/Margin default red. Same tiles component in all views. Note: after a Client-row drill the SO view filters by that client (tiles reflect it); that is a filter change, not a bug. |
| AC5 SO table | PASS (code) / UNVERIFIED (browser) | Columns in spec order, `formatDashboardMoney`/`formatMarginPct`, `red.500/red.300` via useColorModeValue, MSO badge, RouterLink to `/admin/shipping-orders/{id}`, plain text with no id (`soDoneDetailPath` tested). |
| AC6 Server sort/paging | PASS (unit + code) / UNVERIFIED (browser) | `handleSort` -> `nextSoDoneSort` + page 1. Pager from `soDonePageInfo` (51-100 on page 2 tested), Previous/First disabled on page 1, Next/Last disabled on last. Page keyed by filterKey so period/client change resets to page 1. Pager hidden for a single page. |
| AC7 Grouped views | PASS (unit + code) / UNVERIFIED (browser) | `getDashboardSoDoneAll` page_size 500, so_number asc, 3-way concurrency (test peak <= 3), dedupe, `complete` flag, `tooMany` after one call with no rows, rejection propagates to error+Retry. Tab renders the exact tooMany message, the incomplete warning with Reload, and no grouped table when tooMany. Sum of groups equals total on fixtures: covered in util test. |
| AC8 Period view | PASS (unit + code) / UNVERIFIED (browser) | `groupSoDoneByMonth` fills empty months, date order, "Other" only when needed; chart + table in the tab; Total row from server totals. |
| AC9 Client view | PASS (code) / UNVERIFIED (browser) | `groupSoDoneByClient`, client-side `sortRows`, default sale_usd desc, client column asc first, Total from totals. |
| AC10 States | PASS (code) / UNVERIFIED (browser) | DashboardPanel loading/error/retry; `emptyText` includes the undated note; invalid period handling is in page shell (unchanged). 404 text comes from shared `dashboardErrorMessage` through `request`. |
| AC11 Undated note | PASS (unit + code) | `formatSoDoneUndatedNote` tests (singular/plural/absent/zero); shown under the table in SO, Client and Period views. |
| AC12 No 012 hiding | PASS (code) | `SoDoneTab.jsx` does not import `ledgerDashboardMetrics`; ignores `basis` and `interval` props. The only importer of the metrics module remains `index.jsx` (pre-existing), gated by `supportsBasis`, which this tab lacks. |
| AC13 Other tabs unchanged | PASS (code) | Outside new files, src diffs are: 1 condition + placeholder line in `index.jsx`, 3 lines in the registry, 1 config key, new API functions plus imports. `git diff --stat` shows no change to Not-modified files (hook, DashboardPanel, tiles, metrics, filters). Existing tests still pass. |
| AC14 Tests and checks | PASS | test:ci and build green, eslint clean on changed files. `npm run check` not run in full (lint:changed compares against `staging`, which is the current branch; equivalent eslint was run directly). |

## Specific code-inspection asks
- Network params whitelist: PASS (unit tested, see AC3).
- No interval/basis/so_date: PASS. `getDashboardSoDoneAll` spreads params, then calls `getDashboardSoDone`, which re-whitelists.
- SO view never triggers fetch-all: PASS. `useLedgerDashboard(getDashboardSoDoneAll, ..., { enabled: !isSo })`; the hook with `enabled:false` skips the fetch and invalidates in-flight responses. The default `groupBy` is "so".
- Tiles from server totals: PASS (`data.totals` in all views, including Total rows).
- 012 hiding not applied: PASS (AC12).
- Other tabs unchanged: PASS (AC13).

## Bugs found
None blocking. Observations (low, for the developer or reviewer to judge):
1. Client-row drill: grouped views use the page `clientId`, the SO view uses the drilled client; the drill chip "Client: X / Show all clients" is the only indicator, and the page Client select stays unchanged. By design (Q5) but worth confirming in the browser.
2. R3 (margin ratio vs percent from so-done) cannot be checked without staging data; every margin display would be 100x off if the backend sends percent.
3. Remaining browser items to run once a test account is supplied: tab strip order and URL persistence, interval/Count-by absence, request params in the network panel, paging and sort, Client/Period views with 500-row pages, empty and error states, dark-mode red tokens, console errors.

## Verdict
Code and automated checks: PASS. Browser acceptance: UNVERIFIED (no test credentials available). No app-code bugs found.
