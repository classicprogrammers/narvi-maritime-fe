# 011 client points batch - Verifier review

Scope: uncommitted diff on `staging` (`git diff HEAD` plus untracked `ShippingOrderLedgerCosts.jsx`, `ledgerSoCosts.js(+test)`, `SoVolumeTab.jsx`, `agentPaidPending.test.js`, `soAgent.test.js`, `shippingOrderAgent.test.js`). `docs/email-signature-christmas.html` ignored.
No spec file exists. Judged against the intended behaviour in the review request, docs/API_CONTRACT.md and the CLAUDE.md hard rules.

`npm run check`: PASS (lint:changed 26 files clean, 82 suites / 720 tests pass, build compiles).

## Verdict: FAIL

One intended behaviour is missing: the SO list cannot filter by agent `empty` / `not_empty`. The rest is small.

## Findings (most severe first)

1. src/utils/shippingOrderListState.js:153-171 - The new "Agent" list column (`field: "agent"`, SoNumberTab.jsx:194) has no entry in `SHIPPING_ORDER_EMPTY_FILTER_PARAM_BY_FIELD`. So the header never shows the empty / not-empty menu, and `readShippingOrderEmptyFilters` / `mergeShippingOrderEmptyFilters` drop `agent_id`. The documented `GET /api/shipping/orders?agent_id=empty|not_empty` (API_CONTRACT.md "Shipping order agent") can't be reached from the UI. Only the id filter works. - Add `agent: "agent_id",` to the map. The existing concrete-value check already lets the "Search by Agent" id win over empty / not_empty. Add a case to the list-state tests.

2. docs/PROGRESS.md (011 section) - This section disagrees with docs/API_CONTRACT.md and with the actual check result:
   - It calls the dashboards "PROPOSED contract, backend not built, tabs show not available until live". API_CONTRACT.md says "confirmed by backend".
   - It calls `agent_paid_pending` "PROPOSED, client has not confirmed". API_CONTRACT.md says "confirmed by backend".
   - It says "`npm run check` still fails only on old lint errors". It now passes.
   - Fix: update PROGRESS.md so it matches the contract and the check result.

3. src/views/admin/ledger/dashboards/tabs/SoVolumeTab.jsx:50-63 - `buildMoneyBarOptions` sets `tooltip.y.formatter` to `formatDashboardMoney`, and the tab does not override it. The bar tooltip shows SO counts as money with 2 decimals ("3.00"). - Add `tooltip: { y: { formatter: whole } }` to the returned options.

4. src/views/admin/ledger/dashboards/tabs/SoVolumeTab.jsx:71 - The "Total weight (kg)" tile uses `type: "count"`, which rounds to 0 decimals (DashboardStatTiles.jsx:15). The table rounds the same total to 2 decimals (`formatKg`), so the tile and the Total row disagree. - Format the tile value with `formatKg`, or use a number type that keeps 2 decimals.

5. src/views/admin/ledger/cost/index.jsx:936 together with src/views/admin/ledger/cost/ledgerCostUtils.js:104-109 - `getSoAgent(row)` falls back to `row.agent_id` when `so_agent_id` is absent. On a cost row, `agent_id` is the cost's own agent. If the server ever leaves out `so_agent_id`, the "SO Agent" column shows the cost agent as the SO agent. - In the list cell, read only `row.so_agent_id` / `row.so_agent`, for example `getMany2oneName(row.so_agent_id) || row.so_agent`. Keep `getSoAgent` for shipping-order objects.

6. src/views/admin/ledger/cost/CostEditTablePage.jsx (no pending control) together with ledgerCostUtils.js:372-376 - In the edit table, `agent_paid_pending` comes from the record through `recordToForm`, and nothing can change it. If an operator replaces a pending paid date with the real date there, the update keeps `pending=true` and sends no `agent_paid_pending: false`. The row stays blue. API_CONTRACT.md says to send `false` when the real date replaces a pending one. PROGRESS notes "Not in table edit view", but the user is not warned. - Either clear the flag whenever `date_agent_paid` changes in the table view, or add the checkbox to the table edit columns.

7. src/utils/ledgerBulkEdit.js:69 - When the "Agent Paid: pending approval" field is ticked but left on the "Select..." placeholder, it sends `agent_paid_pending: false` and silently marks the rows as processed. - Treat an empty value as "not sent", or have the modal block submit until an option is chosen.

8. src/views/admin/shipping-order/ShippingOrderFormFields.jsx:71-76 and src/views/admin/shipping-order/SoNumberTab.jsx:301 - If loading the agent options fails, `useLedgerAgentOptions().error` is ignored and the dropdown is just empty. CostFormPage.jsx shows "Could not load agents." with a retry. - Show the same error and retry text under both selects.

9. src/utils/ledgerSoCosts.js:17 - `mismatchCount` is computed and tested but ShippingOrderLedgerCosts.jsx never reads it (dead code). - Show it, for example "n differ from SO agent" in the Total row, or remove it.

10. src/api/ledgerDashboard.js:202 (`getDashboardDestinations`) and src/config/api.js:73 (`LEDGER_DASHBOARD_DESTINATIONS`) - Since the Destinations tab became the Agents tab, nothing in the UI calls these; only ledgerDashboard.test.js does. API_CONTRACT.md says the endpoint is "no longer used by the UI". - Remove them in a follow-up, or keep them on purpose and add a comment. Not blocking.

## Checked and OK
- Renaming DestinationsTab to AgentsTab: no other file imports `DestinationsTab`. Old stored or URL `tab=destinations` falls back to the default tab (`isTabKey`). No in-app links use it.
- SoNumberTab: the header (`SHIPPING_ORDER_TABLE_COLUMNS`), body `<Td>` order and Excel headers/rows all put Agent between Vessel and Destination. No `colSpan` or index-based logic depends on the column count. The list fetch and the Excel export share `buildListRequestParams`. The filter is in the effect deps, persisted state, the badge count, "Clear" and the empty-state text.
- ledgerColumns parity: the new `so_agent` and `covers: ["agent_paid_pending"]` keep `ledgerColumns.test.js` green. Column keys are unique.
- SO agent payloads: create sends the id only when set; update sends the changed id or `false` when cleared; `false` from the server is normalised to `null` (tests in shippingOrderAgent.test.js are meaningful).
- `agent_paid_pending`: create sends `true` only with a date. Update sends changes and `false` when the date is cleared. The form untoggles the checkbox when the date is cleared. The list shows a blue badge with a tooltip. `isDueOverdue` treats pending as unpaid. The bulk field is a real boolean.
- Cost form: the SO agent pre-fills only when `agent_id === ""`, the mismatch is a warning and not a block, and the save path still runs the invoice pre-check. `pinAgent` is declared before `handleSoChange`, so its deps are fine.
- SO detail "Booked cost" uses the existing `GET /api/ledger/cost` with `sale_order_id`, `state=active` and `page_size=all`. It is an admin-only route (routes.js:672-678), and the client portal does not import it. Loading, error and empty states are handled, and the effect cancels on unmount.
- No endpoints were invented: the three dashboard endpoints and `agent_id` are documented in API_CONTRACT.md. Colours are Chakra tokens. No new dependencies.
