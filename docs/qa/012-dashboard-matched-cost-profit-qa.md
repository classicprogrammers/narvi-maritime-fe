# 012 dashboard matched cost/profit: QA

Date: 2026-12-09. Scope: uncommitted changes on `staging`.

## Automated checks
- `npm run test:ci`: 85 suites passed, 762 passed, 4 skipped (pre-existing), 0 failed.
- `npm run build`: compiled, build folder ready.
- ESLint on changed dashboard/util/component files (`--ext .js,.jsx`): no output (clean).
- Unit tests present: `src/utils/ledgerDashboardMetrics.test.js` (showMatchedMetrics, isMatchedOnlyMetric, visibleMetrics incl. same reference and keep, visibleSortKey, matchedMetricsHint) and `includeCost` cases in `ledgerDashboardData.test.js` (false -> sales only; true equals default). No pure-logic gaps found; no tests added.

## Browser walkthrough
UNVERIFIED. The app needs a login and no test credentials exist, so none were guessed or used. The dev server was not driven. All browser-level ACs below are code-inspection only.

## Acceptance criteria

| AC | Result | Evidence |
|---|---|---|
| AC1 Turnover hidden mode | PASS (code) / UNVERIFIED (browser) | Tiles, chart series, chart colours via `visibleMetrics` (sale only); Cost/Profit/Margin Th/Td wrapped in `showMatched` for head, rows, totals; undated note gets `includeCost={showMatched}`. Matched mode returns the same arrays. |
| AC2 Turnover empty state | PASS (code) | `isEmpty` ignores cost/profit when `!showMatched`; matched mode keeps the old rule. |
| AC3 Client Stats hidden mode | PASS (code) / UNVERIFIED (browser) | Tiles filtered to Turnover; metric ButtonGroup only under `showMatched`; flat table cost/profit/margin Th and Td (rows and totals) wrapped; chart untouched. |
| AC4 State safety | PASS (code) | `effectiveSortKey` and `effectiveMetric` use `visibleSortKey` at render; `sort` and `metric` state are not overwritten, so switching back restores the choice. Minor UX note N1. |
| AC5 Client Turnover | PASS (code) / UNVERIFIED (browser) | One tile, vessel table cost/profit/margin wrapped (head, rows, total), undated `includeCost`. |
| AC6 Agents | PASS (code) / UNVERIFIED (browser) | Tiles drop sale/profit/margin, keep Cost, Agent invoices, Agents. Sale, Profit, Margin columns wrapped in head, rows and totals. Chart and period pivot untouched. Undated note unchanged (no `includeCost`). Implemented with a tab-local filter, not `visibleMetrics` `keep`; equivalent. |
| AC7 Undated notes | PASS (code + unit) | Turnover, Client Stats, Client Turnover pass `includeCost={showMatched}`; `formatUndatedNote` returns the sales part only for both shapes; cost-only returns "". Agents unchanged. |
| AC8 Hint | PASS (code) / UNVERIFIED (browser) | `index.jsx` renders `matchedMetricsHint` only when `activeTab.supportsBasis`, and the text is empty in matched mode. Not on Cash, Destinations, Origins, Regions (no `supportsBasis`). `muted` and `Text` are in scope. |
| AC9 Unchanged tabs | PASS | `git diff` shows no change in CashTab, SoVolumeTab, RegionSalesTab, DashboardStatTiles. |
| AC10 Requests unchanged | PASS (code) | No diff in `src/api` or `src/config`. Param builders (`dashboardBasisParams`, `params` memos) are not in the diff. No export added. Network not observed live. |
| AC11 Re-enable flag | PASS (unit) / UNVERIFIED (hand check on Turnover) | `enabled:false` -> `showMatchedMetrics` always true, covered by tests. Not toggled in the browser. |
| AC12 Util and tests, check passes | PASS (lint, tests, build) | `npm run check` not run as one command, but its three parts (lint on changed files, test:ci, build) were each run and pass. Existing tests unchanged and passing. |

## Bugs / observations (none blocking)
- N1 (minor UX, Client Stats): when a hidden key (for example profit) is saved in `sort` and hidden mode is active, the table is displayed sorted by Turnover. The first click on "Turnover USD" then resets to desc rather than toggling, because `handleSort` compares against the raw `sort.key`.
- N2 (style): `index.jsx` has `const clientControl =activeTab.needsClient ? (` with a missing space after `=`. Cosmetic only; lint passes.
- N3 (wording): on Agents in hidden mode the hint reads "Cost, profit and margin are shown only when counting by Shipping Order", but Cost stays visible on that tab. Mildly misleading.
- N4: the hint is rendered between the tab list and TabPanels, so it appears above the filter-card controls only if that is where the layout puts it. Visual placement was not seen in a browser.

## Verdict
Code and automated checks PASS. Browser ACs UNVERIFIED because there is no login. Recommend a manual staging walk-through (Turnover, Client Stats, Client Turnover, Agents; both Count by values; sort by Profit under SO basis then switch to Invoice dates; toggle the flag once) before merge.
