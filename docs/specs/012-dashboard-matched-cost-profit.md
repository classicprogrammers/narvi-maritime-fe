# 012-dashboard-matched-cost-profit: show Cost / Profit / Margin only where they are matched per Shipping Order

Status: Implemented T1-T8 (CP1 approved with all recommended answers Q1-Q6; CP2 approved). Browser-unverified (no login).
Branch: `staging` (no feature branch, CLAUDE.md hard rule). No commits by the architect.
Source: the client says that on Master Ledger > Dashboards the per-month and per-client profit and margin are
"wrong and misleading". The cause is the dates. A cost counts in the month of the **agent invoice**, and a sale counts in
the month of the **client invoice**. So one shipping order's sale and cost often land in different months. The client
wants Cost, Profit and Margin shown only "where relevant", meaning matched per Shipping Order.

Scope of this spec:
- **Step 1** (planned below): frontend only, no new endpoints. Where cost is not matched to its sale, the money
  dashboards show turnover (Actual Sale) only.
- **Step 2** (Appendix A, description only, no tasks): a new "By Shipping Order" dashboard, plus a backend request
  message for the backend developer.

## Goal
On every dashboard tab that shows cost, profit or margin per month, per client, per vessel or per agent, hide
Cost, Profit and Margin whenever the figures are not matched per Shipping Order. This covers stat tiles, chart series,
table columns, totals rows, sort headers, metric switches and the undated notes. Turnover stays. The backend calls do
not change.

One constant in `src/utils` controls the behaviour, so Step 2 (or a client change of mind) can turn the columns back on
without touching the tabs again.

## Research findings (current state, with file:line)

### Already built and confirmed: the "Count by" (basis) select
This changes the recommended default, so it comes first.
- `src/utils/ledgerDashboardFilters.js:47-67`:
  - `DASHBOARD_BASIS_OPTIONS` offers `invoice` (default: "Invoice dates (sales and costs separately)"),
    `so-created` ("By Shipping Order: SO created date") and `so-invoice` ("By Shipping Order: first client invoice
    date").
  - `dashboardBasisParams` sends `basis=so&so_date=created|invoice` for the SO choices and nothing for the default.
- `src/views/admin/ledger/dashboards/index.jsx:252-271` renders "Count by" on tabs that have `supportsBasis: true`
  (`dashboardRegistry.js:13,14,17,23`: Client Stats, Agents, Turnover, Client Turnover). `:414` passes
  `basis={normalizeDashboardBasis(state.basis)}` to every tab.
- `docs/API_CONTRACT.md:92` (confirmed by backend, live on staging since 2026-12-08, PROGRESS:121): "`basis=so` counts
  every sale and cost of an SO in that SO's one month".

**Consequence:** with "Count by = By Shipping Order", the backend already returns cost, profit and margin matched per
SO, per month, per client, per vessel and per agent. Only the default `invoice` basis gives the mismatched figures the
client complains about. Open question Q1 asks whether matched metrics should stay visible under the SO basis
(recommended) or be hidden everywhere (the literal brief).

### Inventory per tab: what is shown today
| Tab (registry key) | File | Cost / Profit / Margin today | Mismatched under `invoice` basis? |
|---|---|---|---|
| Cash (`cash`) | `tabs/CashTab.jsx` | None. Outstanding / overdue to agents and from clients (`:110-113`, table `:43-80`). Snapshot, no period. | No. Not a P&L figure. **Unchanged.** |
| Client Stats (`client-stats`) | `tabs/ClientStatsTab.jsx` | Tiles Turnover/Cost/Profit/Margin `:77-82`. `METRICS` Turnover/Profit/Margin `:31-35` and the metric ButtonGroup `:270-283`. Flat table sort headers Cost/Profit/Margin `:153-155`, cells `:165-171`, totals `:179-185`. Pivot uses `metric` (`:89`, `:201`, `:212-216`, `:230-231`). Sort state may hold `cost_usd`/`profit_usd`/`margin` (`:57`, `:119-122`). Chart: turnover only (`:93-97`). Undated note `:241`. | Yes. **Change.** |
| Agents (`agents`) | `tabs/AgentsTab.jsx` | Tiles Sale/Cost/Profit/Margin plus counts `:96-103`. Table Sale USD, T/O (Cost USD), Profit USD, Margin: header `:162-179`, rows `:207-218`, totals `:227-238`. Chart and "By period" pivot are cost (`:70`, `:72-76`). Undated note `:129`. Per the contract (`API_CONTRACT.md:79,91`), T/O = cost USD by agent invoice date, and sale is split between an order's agents by cost share. | Cost alone: no (it is an agent-cost dashboard dated by agent invoice). Sale/Profit/Margin per agent: yes. **Decision Q2.** |
| SO Destinations / SO Origins (`so-destinations`, `so-origins`) | `tabs/SoVolumeTab.jsx` | None. SO count + weight kg only (`:71-75`, `:106-139`). | No. **Unchanged.** |
| Turnover (`turnover`) | `tabs/TurnoverTab.jsx` | Values sale/cost/profit `:50-57`, rows incl. margin `:59-75`. Chart series Sale/Cost/Profit `:77-84`, colours `:89`. Tiles Sale/Cost/Profit/Margin `:96-104`. `isEmpty` looks at cost/profit `:106`. Table head `:136-141`, rows `:147-152`, totals `:158-163`. Undated note `:174`. | Yes. **Change.** |
| Singapore / Greece (`regions`) | `tabs/RegionSalesTab.jsx` | None. Sales only (grep for cost/profit/margin finds nothing). | No. **Unchanged.** |
| Client Turnover (`client-turnover`) | `tabs/ClientTurnoverTab.jsx` | Tiles `:92-99`. Vessel table head `:128-132`, rows `:142-148`, totals `:154-160`. Chart: turnover only (`:58-66`). Undated note `:165`. | Yes. **Change.** |

Shared pieces:
- `src/components/ledger/dashboards/DashboardStatTiles.jsx` is generic (renders whatever `tiles` it gets). **No
  change**; tabs pass fewer tiles.
- `src/utils/ledgerDashboardData.js:49-74` `formatUndatedNote`: the implemented shape prints "N sales records ($X) and
  M cost records ($Y)". The legacy flat shape `:65-71` prints Sale, Cost and Profit amounts. The cost/profit parts
  must be suppressible.
- `pivotByBucket` (`:128-140`) and `sortRows` (`:143-157`) are metric-agnostic. **No change.**
- **Exports:** none exist on the dashboards. Grep for `xlsx|jspdf|export` in `src/views/admin/ledger/dashboards/`
  finds only module exports, and `buildMoneyBarOptions` sets `chart.toolbar.show: false` (`ledgerDashboardData.js:169`),
  so there is no ApexCharts download menu. Nothing to change. AC10 guards against adding one.
- **Tooltips:** ApexCharts tooltips list only the series passed in, so removing series removes them from tooltips.
  The `TruncatedText` tooltips show names only.
- **API module** `src/api/ledgerDashboard.js` and `src/config/api.js`: **no change**. Endpoints still return cost,
  profit and margin, and the normalisers still read them (ready for re-enable / Step 2).

### Closest patterns to copy
- One-constant behaviour switch with a pure helper and a sibling test:
  `src/utils/tariffRateAge.js` (`TARIFF_RATE_MAX_AGE_MONTHS`, ARCHITECTURE.md:49) and
  `src/utils/ledgerDashboardFilters.js` (`DEFAULT_DASHBOARD_BASIS`, `normalizeDashboardBasis`) with
  `ledgerDashboardFilters.test.js:47-70`.
- Tabs already receive `basis` (`index.jsx:414`). No new prop plumbing is needed.

## Design
New pure util `src/utils/ledgerDashboardMetrics.js` (+ `.test.js`):
- `SHOW_MATCHED_ONLY_METRICS = true`. Master switch. `false` restores today's behaviour on every tab (all metrics
  always shown).
- `MATCHED_METRIC_BASES = ["so-created", "so-invoice"]`. The Count-by values whose figures are matched per SO, so
  cost/profit/margin may be shown. **Q1 decides it:** recommended default as written; set it to `[]` to hide them
  everywhere, whatever the basis.
- `MATCHED_ONLY_METRIC_KEYS`: the hidden keys, in both short and field form: `cost`, `profit`, `margin`,
  `cost_usd`, `profit_usd`.
- `showMatchedMetrics(basis)` -> boolean: `!SHOW_MATCHED_ONLY_METRICS || MATCHED_METRIC_BASES.includes(normalizeDashboardBasis(basis))`.
  The two constants are read through an optional second argument (`{ enabled, bases }`) so the tests can cover
  every combination without mocking modules.
- `isMatchedOnlyMetric(key)` -> boolean.
- `visibleMetrics(items, show, getKey = (item) => item.key)` -> the items without the matched-only ones when `show`
  is false. The same array (same reference) when `show` is true. Used for tiles, chart series descriptors, column
  descriptors and `METRICS`.
- `visibleSortKey(key, show, fallback = "sale_usd")` -> `fallback` when `key` is matched-only and hidden, else `key`.
  Also used for the Client Stats `metric`.
- `matchedMetricsHint(show, basis)` -> a muted hint, or `""` (wording per Q4):
  - hidden under the invoice basis, with SO bases allowed: "Cost, profit and margin are shown only when counting by
    Shipping Order, because sales and costs of one order can fall in different months.";
  - hidden everywhere (`bases = []`): "Cost, profit and margin are hidden: sales and costs of one order can fall in
    different months.";
  - shown: `""`.

Extend `formatUndatedNote(undated, { includeCost = true } = {})` in `src/utils/ledgerDashboardData.js`. With
`includeCost: false`:
- implemented shape: only the sales part (no "cost records" part; if only cost records are undated, `""`);
- legacy flat shape: only the Sale amount.

The default `true` keeps every current caller and test unchanged. `DashboardUndatedNote.jsx` gets one optional prop,
`includeCost`, passed through.

Tabs compute `const showMatched = showMatchedMetrics(basis);` once and filter their descriptors. The JSX stays thin.
For a table whose columns are written out in JSX today, wrap the three cost/profit/margin `Th`/`Td` groups in
`{showMatched ? ... : null}` (fewer moving parts than converting the tables to column arrays, and a minimal diff).

## Acceptance criteria
"Hidden mode" = `showMatchedMetrics(basis) === false`. With the recommended Q1 default, that means Count by =
"Invoice dates" (the default). "Matched mode" = the other case.

- AC1. **Turnover**, hidden mode:
  - one tile, "Actual Sale";
  - one chart series, "Actual Sale", in `palette.series[0]`;
  - table columns Period and Actual Sale USD, plus the Total row with sale only;
  - no "Cost", "Profit" or "Margin" text anywhere in the tab (tiles, legend, tooltip, table, undated note).
  
  Matched mode: identical to today.
- AC2. **Turnover** empty state in hidden mode: `isEmpty` looks at visible values only (every sale 0 or missing ->
  "No data for the selected period."). Matched mode keeps today's rule (`TurnoverTab.jsx:106`).
- AC3. **Client Stats**, hidden mode:
  - one tile, "Turnover";
  - the metric ButtonGroup (Turnover / Profit / Margin) is not rendered; "By period" stays and pivots turnover;
  - flat table columns Client and Turnover USD (sortable), with the Total row;
  - the chart is unchanged (turnover).
  
  Matched mode: identical to today.
- AC4. **Client Stats** state safety: if the sort key or metric is `cost_usd`, `profit_usd` or `margin` while hidden
  mode is active (for example the user sorted by Profit under the SO basis and then switched Count by to Invoice
  dates), the table sorts by `sale_usd` and the pivot shows turnover. No blank column and no console error. Switching
  back to matched mode restores the user's earlier choice. The local state is not overwritten; the util only maps it
  at render time.
- AC5. **Client Turnover**, hidden mode: one tile, "Turnover", and vessel table columns Vessel and Turnover with the
  Total row. The chart is unchanged. Matched mode: identical to today.
- AC6. **Agents**: per the Q2 decision. Recommended default (hidden mode):
  - tiles: Cost USD, Agent invoices, Agents;
  - table: Agent, Agent invoices, T/O (Cost USD) and Total;
  - chart and "By period" pivot unchanged (cost);
  - Sale USD, Profit USD and Margin hidden.
  
  Matched mode: identical to today.
- AC7. **Undated notes** on Turnover, Client Stats and Client Turnover, hidden mode: only the sales part is shown
  ("N sales records ($X) without a date are not included"). No note when only cost records are undated. On Agents
  (a cost dashboard) the note is unchanged, subject to Q2. Matched mode: unchanged everywhere.
- AC8. **Hint**: in hidden mode, on the four Count-by tabs, a muted one-line hint (text per `matchedMetricsHint`, Q4)
  sits under the filter card, next to the Count by select (`index.jsx` `basisControl` area) or at the top of the tab.
  The UI designer picks the spot. No hint in matched mode and none on Cash, Destinations, Origins or Singapore /
  Greece.
- AC9. **Unchanged tabs**: Cash, Destinations, Origins and Singapore / Greece render exactly as today (no diff in
  their files).
- AC10. **Requests unchanged**: for every tab, the request URL and params are identical before and after (same
  `date_from`, `date_to`, `interval`, `client_id`, `basis`, `so_date`). No diff in `src/api/ledgerDashboard.js` or
  `src/config/api.js`. No export or chart download is added.
- AC11. **Re-enable**: with `SHOW_MATCHED_ONLY_METRICS = false`, every tab renders exactly as today under every basis.
  Unit-tested on the util. Checked by hand once on Turnover.
- AC12. Pure logic lives in `src/utils/ledgerDashboardMetrics.js` with sibling tests. The `formatUndatedNote` option
  is tested in `ledgerDashboardData.test.js`. All existing tests pass unchanged. `npm run lint:changed` and
  `npm run test:ci` pass, and `npm run check` passes (PROGRESS:109 says it passes today).

## UI states
Every changed tab keeps its four states (loading / error with Retry and the 404 text / empty / data) from 004 C1 via
`DashboardPanel`. Only the data state changes:
- Tiles: fewer tiles in the same `SimpleGrid`. One tile on Turnover / Client Stats / Client Turnover, three on Agents.
  The `columns` prop may stay as is. The UI designer decides whether a single tile should span less width
  (cosmetic, optional).
- Charts: Turnover keeps its legend with one entry ("Actual Sale"). The y-axis may still go negative only if sale is
  negative (credit notes); nothing changes there.
- Tables: narrower, still horizontally scrollable. Sticky first column on Client Stats unchanged.
- Switching Count by flips between hidden and matched mode on the next render. Data is refetched because the params
  change (existing behaviour), and the previous content dims while loading.

## State & API changes
- No Redux changes. No change to the page state or to sessionStorage `narvi_ledger_dashboards_state` (the `basis`
  field already exists).
- No request param changes. The backend keeps returning cost/profit/margin under the invoice basis; the UI ignores
  them. A param to drop them server-side is not needed (payloads are small) and is out of scope.
- Response normalisers unchanged.

## Files
### Create
| Path | Purpose |
|---|---|
| `src/utils/ledgerDashboardMetrics.js` | Constants and helpers from "Design". Imports `normalizeDashboardBasis` from `utils/ledgerDashboardFilters`. |
| `src/utils/ledgerDashboardMetrics.test.js` | See T1. |

### Modify
| Path | Change |
|---|---|
| `src/utils/ledgerDashboardData.js` | `formatUndatedNote(undated, { includeCost })`, default `true`. |
| `src/utils/ledgerDashboardData.test.js` | Cases for `includeCost: false` (both shapes, cost-only undated -> `""`). |
| `src/components/ledger/dashboards/DashboardUndatedNote.jsx` | Optional `includeCost` prop, passed through. Default keeps today's output. |
| `src/views/admin/ledger/dashboards/tabs/TurnoverTab.jsx` | AC1, AC2, AC7. |
| `src/views/admin/ledger/dashboards/tabs/ClientStatsTab.jsx` | AC3, AC4, AC7. |
| `src/views/admin/ledger/dashboards/tabs/ClientTurnoverTab.jsx` | AC5, AC7. |
| `src/views/admin/ledger/dashboards/tabs/AgentsTab.jsx` | AC6 (per Q2). |
| `src/views/admin/ledger/dashboards/index.jsx` | AC8 hint near `basisControl` (`:252-271`), only if the UI designer places it there. Otherwise the hint goes inside each tab. |
| `docs/specs/004-ledger-dashboards.md` | One cross-reference line under D2, D4 and D6: "Cost/Profit/Margin shown only when matched per SO, see 012". Docs task only. |

### Not modified
`src/api/ledgerDashboard.js`, `src/config/api.js`, `DashboardStatTiles.jsx`, `DashboardChart.jsx`,
`DashboardPanel.jsx`, `CashTab.jsx`, `SoVolumeTab.jsx`, `RegionSalesTab.jsx`, `dashboardRegistry.js`,
`ledgerDashboardFilters.js`.

## Edge cases
- **Count by switched while a hidden metric is selected** (Client Stats sort/metric): mapped at render time
  (AC4). The user's state is kept.
- **Persisted `basis` from sessionStorage** is normalised by `normalizeDashboardBasis`. An unknown value means
  `invoice`, which means hidden mode.
- **Months with costs but no sales** (Turnover, hidden mode): the row shows sale 0. If every bucket has sale 0 the tab
  shows the empty state even though costs exist. That is accepted, because costs are deliberately not shown (AC2).
- **Negative sales** (credit notes): still shown, unchanged.
- **Agents "Other" grouping** (`topNWithOther` on `cost_usd`): unchanged, since the chart stays cost.
- **`so-invoice` basis, SO without a sales invoice**: its costs go to `undated` (contract `:92`). In matched mode
  the cost part of the undated note stays visible, which is correct there.
- **Undated legacy flat shape**: only the Sale amount in hidden mode.
- **Flag flipped to `false`**: no visual difference from today (AC11).

## Risks
- **R1. Hidden figures are still in the network response.** Anyone with devtools can see the unmatched cost. That is
  acceptable, because these are internal staff screens with the same access as Cost DB. Not a security control.
- **R2. Users may not notice the Count by select** and conclude cost/profit were removed. The AC8 hint mitigates this.
- **R3. Agents tab semantics.** Hiding cost there would empty the dashboard; keeping sale/profit there would keep a
  mismatched figure. Hence Q2.
- **R4. SO-basis figures are not yet verified on live data** (browser login missing, PROGRESS:121). If the client
  sees odd numbers under "By Shipping Order", Q1 should flip to `[]` (one line) until Step 2.
- **R5. Browser verification** needs a staging login, as for 004/010/011. Unit tests cover the util only.

## Out of scope
- Any new endpoint or param (Step 2 is described in Appendix A only).
- Changing the Count by options, their labels or the default basis (see Q3).
- Cash, Destinations, Origins and Singapore / Greece tabs.
- Exports of any kind, and the main `/admin/default` dashboard.
- Removing cost fields from the API normalisers.

## Open questions for the user (CP1 decisions, each with a recommended default)
1. **Show matched metrics under "Count by = By Shipping Order"?** The backend already counts every sale and cost of
   an SO in that SO's one month under that basis (confirmed, API_CONTRACT:92). So cost/profit/margin there are
   matched per SO, which is "where relevant".
   *Recommended:* yes. Hide them only under "Invoice dates" (`MATCHED_METRIC_BASES = ["so-created","so-invoice"]`).
   *Alternative (literal brief):* hide everywhere until Step 2 (`MATCHED_METRIC_BASES = []`).
2. **Agents tab** (T/O = cost USD by agent invoice date; sale is an estimate split by cost share).
   *Recommended:* it is an agent-cost dashboard. Keep cost, agent invoices and the agent count; hide Sale, Profit and
   Margin in hidden mode; keep the cost undated note. *Alternatives:* (b) leave Agents unchanged; (c) also hide cost,
   which leaves only counts.
3. **Default Count by**: keep "Invoice dates" as the default, or default to "By Shipping Order: first client invoice
   date" so matched figures show out of the box? *Recommended:* keep the default for now (no surprise change to
   turnover per month). Revisit once the client answers the SO-date question in Step 2.
4. **Hint text** (AC8): show it, and use the wording in "Design"? *Recommended:* yes.
5. **Client Stats metric switch**: hide it entirely in hidden mode, or keep it with Profit/Margin disabled and a tooltip
   explaining why? *Recommended:* hide it (fewer dead controls).
6. **Client communication**: should the client be told that matched cost/profit already exist under Count by =
   By Shipping Order before Step 2 is built? *Recommended:* yes. It may make Step 2 less urgent.

## Tasks
Each task ends with `npm run lint:changed` and `npm run test:ci` passing. Commit per task on `staging` only when the
workflow step says so. T3-T6 can run in any order after T1-T2.

- **T1. Metrics util + tests.** Create `src/utils/ledgerDashboardMetrics.js` and `.test.js`. Tests:
  - `showMatchedMetrics`: `invoice` -> false, `so-created` / `so-invoice` -> true, unknown / undefined -> false
    (normalised to invoice); with `{ bases: [] }` always false; with `{ enabled: false }` always true;
  - `isMatchedOnlyMetric` for `cost`, `cost_usd`, `profit`, `profit_usd`, `margin` -> true and `sale`,
    `sale_usd`, `invoices` -> false;
  - `visibleMetrics`: filters when `show` is false; returns the same reference when true; custom `getKey`;
    non-array -> `[]`;
  - `visibleSortKey`: hidden key -> fallback, visible key unchanged, `client_name` unchanged;
  - `matchedMetricsHint`: three cases.
  
  *Verify:* the new tests pass.
- **T2. Undated note option.** `formatUndatedNote(undated, { includeCost })` + `DashboardUndatedNote` `includeCost`
  prop. Tests:
  - implemented shape, sale + cost with `includeCost: false` -> sales part only;
  - cost only -> `""`;
  - legacy flat shape -> Sale amount only;
  - default call unchanged (existing tests untouched).
  
  *Verify:* all `ledgerDashboardData` tests pass, old and new.
- **T3. Turnover tab** (AC1, AC2, AC7). Filter tiles and chart series via `visibleMetrics`. Colours follow the visible
  series. Wrap the Cost/Profit/Margin `Th`/`Td` groups in `showMatched`, make `isEmpty` visible-only in hidden mode,
  and pass `includeCost={showMatched}` to the undated note.
  *Verify:* by hand, `?tab=turnover`: Invoice dates -> sale only; By Shipping Order -> as today; the network params
  are identical to before.
- **T4. Client Stats tab** (AC3, AC4, AC7). Tiles via `visibleMetrics`. Hide the metric ButtonGroup in hidden mode.
  Compute `effectiveSortKey = visibleSortKey(sort.key, showMatched)` and `effectiveMetric = visibleSortKey(metric,
  showMatched)` and use them in `sortedRows`, `pivotRows`, `renderSortTh` and `metricLabel`. Wrap the flat table
  columns. Undated `includeCost`.
  *Verify:* by hand: sort by Profit under the SO basis, switch to Invoice dates -> sorted by turnover, no blank column;
  switch back -> Profit sort restored.
- **T5. Client Turnover tab** (AC5, AC7). Tiles + vessel table columns + undated `includeCost`.
  *Verify:* by hand with a client selected, both bases.
- **T6. Agents tab** (AC6, per Q2). With the recommended default: tiles via `visibleMetrics` (keeps `cost`,
  `invoices` and `agents`, so Cost stays; only `sale`, `profit` and `margin` hide). This needs the Agents tile keys
  `sale`, `profit` and `margin` to be treated as hidden while `cost` is kept, so pass a tab-local `getKey` /
  allow-list, or use a `keep: ["cost"]` option on `visibleMetrics` (add it in T1 if Q2 = recommended). Wrap the Sale
  / Profit / Margin columns. Undated note unchanged.
  *Verify:* by hand, both bases. If Q2 = (b), skip this task.
- **T7. Hint** (AC8, per Q4). Render `matchedMetricsHint(showMatched, basis)` at the spot the UI designer picks
  (muted `Text`, theme tokens).
  *Verify:* the hint shows only in hidden mode, on the four Count-by tabs.
- **T8. Full check + docs.** Run `npm run check`. Add the 004 cross-reference lines. Update PROGRESS. Record the CP1
  answers in this spec.
  *Verify:* the check passes; AC9 and AC10 hold (`git diff --stat` shows no change in the "Not modified" files).

---

## Appendix A. Step 2: "By Shipping Order" dashboard (description only, no tasks)

**Everything in this appendix is PROPOSED, not confirmed.** No endpoint for it exists in `src/config/api.js` or
`docs/API_CONTRACT.md`. The frontend must not call anything until the backend confirms (or corrects) the contract.
Then a separate spec plans the tab.

### Idea
A new tab "By Shipping Order" (registry key proposed `shipping-orders`) with one row per SO:
- columns: SO number, client, vessel, Sale USD, Cost USD, Profit USD, Margin, SO created date, client invoice date;
- every sale and cost of the SO counts in that one row, regardless of the invoice months;
- period filter + client filter; totals tiles (Sale, Cost, Profit, Margin);
- sortable, paginated table; optional Excel export later (separate decision).

It reuses `DashboardPanel`, `DashboardStatTiles` and `LedgerSortableHeader`, plus the column flags from this spec
(matched by definition, so `showMatchedMetrics` returns true for that tab).

### Open client question (not answered yet)
Which date places an SO in a period: the **SO created date** or the **client invoice date** (first client sales
invoice)? *Suggestion:* client invoice date, because a turnover report usually follows invoicing. The backend is asked
to support both via a param, so the client can switch.

### BACKEND REQUEST MESSAGE (ready to send; everything below is a proposal)
> Hi, the client finds the per-month and per-client profit on the Master Ledger dashboards misleading, because costs
> are dated by the agent invoice and sales by the client invoice. We would like a new read-only dashboard endpoint
> that lists **one row per Shipping Order**, with all of that order's sales and costs together. Everything below is
> a proposal: please confirm or correct the path, params and field names before we build anything.
>
> **Proposed endpoint**
> `GET /api/ledger/dashboard/shipping-orders` (same style and error shape `{status:"error", message}` as the other
> `/api/ledger/dashboard/*` endpoints).
>
> **Request params (query string)**
> - `date_from`, `date_to`: YYYY-MM-DD, inclusive, required (like the other dashboards).
> - `so_date`: which date places an SO in the period. `invoice` = date of the order's first client sales invoice
>   (same meaning as the existing `so_date=invoice` on `basis=so`), or `created` = SO created date. Please support
>   both. We suggest `invoice` as the default for this endpoint, but tell us if you prefer `created` for consistency
>   with `basis=so`.
> - `client_id`: optional, one client.
> - `page` (1-based) and `page_size` (e.g. 50; `all` allowed, as on the ledger lists).
> - Optional, if cheap: `sort` (`so_number`, `client`, `vessel`, `sale_usd`, `cost_usd`, `profit_usd`, `margin`,
>   `so_created_date`, `client_invoice_date`) and `order` (`asc`/`desc`). Default: `client_invoice_date desc`, or
>   `so_created_date desc` when `so_date=created`.
>
> **Response**
> ```json
> {
>   "status": "success",
>   "date_from": "2026-03-01", "date_to": "2027-02-28", "so_date": "invoice",
>   "rows": [
>     { "so_id": 123, "so_number": "SO-0001",
>       "client_id": 7, "client": "Client name",
>       "vessel_id": 9, "vessel": "Vessel name",
>       "sale_usd": 0, "cost_usd": 0, "profit_usd": 0, "margin": null,
>       "so_created_date": "2026-04-02", "client_invoice_date": "2026-05-10" }
>   ],
>   "totals": { "so_count": 0, "sale_usd": 0, "cost_usd": 0, "profit_usd": 0, "margin": null },
>   "total_count": 0, "page": 1, "page_size": 50,
>   "undated": { "count": 0, "sale_usd": 0, "cost_usd": 0 },
>   "available_fy": { "...": "same as the other dashboards" }
> }
> ```
> - `client_invoice_date`: the date of the order's first client sales invoice, or `false` when it has none.
>   `vessel_id` / `vessel`: `false` when the SO has no vessel (as on client-turnover).
> - `totals` cover **all** rows matching the filters, not just the current page.
>
> **Rules**
> - All sales and all costs of an SO count in that SO's single row, **regardless of which month each invoice is in**.
>   The SO is placed in the period by the `so_date` choice only.
> - Same definitions as the existing dashboards: Sale = sales invoice USD amount, Cost = cost ledger USD cost,
>   Profit = Sale - Cost, Margin = Profit / Sale as a ratio (`null` when Sale is 0). Computed server-side; totals
>   from summed values, not averaged.
> - Include only non-cancelled sales and costs, and exclude Bunker lines, exactly as `basis=so` does today.
> - With `so_date=invoice`, an SO without any client sales invoice has no date. Please count it in `undated`
>   (count + its cost) rather than in the rows. With `so_date=created`, such an SO appears with sale 0 and margin
>   `null`.
>
> **Questions**
> - Q-A. Cancelled shipping orders: excluded entirely, or included with only their non-cancelled lines?
> - Q-B. MSO (multi shipping order) and its child orders: one row for the MSO with the children's sales and costs
>   included, or one row per child? Where do costs booked on a child order go?
> - Q-C. Sales or costs not linked to any SO: excluded? Could you return their totals (e.g. `unlinked: {sale_usd,
>   cost_usd}`) so the screen can mention them?
> - Q-D. Should the client filter also accept a vessel filter (`vessel_id`), or is client enough for now?
> - Q-E. Will the existing `basis=so` aggregates (Turnover, Client Stats, Client Turnover, Agents) stay consistent
>   with this endpoint, i.e. will the sum of this endpoint's rows for a period equal the `basis=so` totals for the
>   same `so_date`?
> - Q-F. Any permission restrictions beyond Master Ledger access (same as the other dashboards)?

> Update (spec 013): the new "SO case Done" tab shows Cost/Profit/Margin always (matched per SO). It is outside the 012 hiding. See docs/specs/013-so-case-done-dashboard.md.
