# 012 dashboard matched cost/profit: verifier review

Date: 2026-12-09. Scope: uncommitted diff on `staging` (10 modified files + `src/utils/ledgerDashboardMetrics.js` and `.test.js`), compared against `docs/specs/012-dashboard-matched-cost-profit.md`, `docs/qa/012-dashboard-matched-cost-profit-qa.md` and CLAUDE.md hard rules.

## Verdict: PASS

## Checks run
- `npm run check`: exit 0. lint:changed (10 files) clean; test:ci 85 suites, 762 passed, 4 skipped (pre-existing); build compiled.
- Files listed under "Not modified" (`src/api/ledgerDashboard.js`, `src/config/api.js`, DashboardStatTiles/Chart/Panel, CashTab, SoVolumeTab, RegionSalesTab, dashboardRegistry.js, ledgerDashboardFilters.js) and `package.json`: no diff. No new endpoints, deps, exports or chart download.
- Request params: the `params` memos in all four tabs are unchanged (AC10).

## Per-AC result (code inspection; browser unverified, no login)
- AC1/AC2 Turnover: tiles, series, colours filtered through `visibleMetrics` with colours kept aligned to series; Th/Td for head, rows and totals wrapped; `isEmpty` reduces to the old rule when `showMatched` is true and to sale-only otherwise. PASS.
- AC3/AC4 Client Stats: tiles filtered, metric ButtonGroup hidden, flat table head/rows/totals wrapped. `effectiveSortKey`/`effectiveMetric` used in `sortedRows`, `pivotRows`, `renderSortTh` (`sortBy`), pivot header/cells/totals and `metricLabel`; state is never overwritten, so switching back restores the choice. METRICS keys (`sale_usd`, `profit_usd`, `margin`) match the `sale_usd` fallback. useMemo deps updated correctly. PASS.
- AC5 Client Turnover: tiles, vessel head/rows/totals, undated note. PASS.
- AC6 Agents: tiles keep Cost USD, Agent invoices, Agents; Sale/Profit/Margin columns wrapped in head, rows, totals; chart, pivot and undated note unchanged. PASS.
- AC7 Undated notes: `includeCost={showMatched}` on Turnover, Client Stats, Client Turnover; `formatUndatedNote` default unchanged, both shapes covered by tests. PASS.
- AC8 Hint: rendered only for `supportsBasis` tabs and only when hidden; muted theme token. PASS (wording issue below).
- AC9/AC10/AC11/AC12: PASS (AC11 unit-tested only).
- Matched mode: every change is either `visibleMetrics(..., true)` (same reference), `showMatched ? <original JSX> : null`, or `visibleSortKey(key, true)` (identity). Renders as before.
- Hooks order: `showMatched` is a plain value; no hook is called conditionally. No hardcoded colours added.

## Agents HIDDEN_KEYS decision
Acceptable. Agents must hide `sale`, which is not a matched-only key, so neither `visibleMetrics` nor its `keep` option can express the Agents rule without a custom `getKey`. The tab still derives `showMatched` from `showMatchedMetrics(basis)`, so the master switch and `MATCHED_METRIC_BASES` still control it. Consequence: the `keep` option in the util is unused (finding 4).

## Findings (by severity)
1. src/views/admin/ledger/dashboards/index.jsx:274 - On the Agents tab in hidden mode the hint says "Cost, profit and margin are shown only when counting by Shipping Order", but Agents still shows Cost USD and hides Sale USD, so the text contradicts what is on screen. - Pass the active tab key (or a per-tab flag) to `matchedMetricsHint` and return Agents-specific wording (e.g. "Sale, profit and margin are shown only when counting by Shipping Order..."), with a unit test.
2. src/views/admin/ledger/dashboards/tabs/ClientStatsTab.jsx:128-131 - When `sort.key` holds a hidden key (e.g. `profit_usd`, desc) in hidden mode, the table shows Turnover desc as active; the first click on "Turnover USD" sets `{sale_usd, desc}` again (compares raw `sort.key`), so nothing visibly changes until a second click. - In `handleSort` compare against `effectiveSortKey` instead of `prev.key` (e.g. `const current = visibleSortKey(prev.key, showMatched)`).
3. docs/specs/012-dashboard-matched-cost-profit.md:3 - Status still "Spec (awaiting CP1)" and the CP1 answers are not recorded in the spec, which T8 requires; docs/PROGRESS.md also still says "Phase: WAITING AT CP2" on the line above the DONE line. - Update the spec status and add a CP1 decisions line; drop or amend the stale PROGRESS phase text.
4. src/utils/ledgerDashboardMetrics.js:750 - The `keep` option of `visibleMetrics` is not used by any app code (Agents uses its own HIDDEN_KEYS); it is dead API kept only by its test. - Remove `keep` and its test, or leave it with a comment that it is reserved; low priority.
5. src/views/admin/ledger/dashboards/index.jsx:278 - Drive-by whitespace damage: `const clientControl =activeTab.needsClient ? (` (space after `=` removed). - Restore `const clientControl = activeTab.needsClient ? (`.

None of these block the feature. Browser verification of all ACs (both Count by values, Client Stats sort-then-switch, flag flip on Turnover) is still outstanding.
