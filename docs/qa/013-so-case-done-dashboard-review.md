# 013-so-case-done-dashboard - Verifier review

Scope: the uncommitted diff on `staging` (`git diff` plus the untracked files `src/utils/ledgerSoDone.js` (+test) and
`src/views/admin/ledger/dashboards/tabs/SoDoneTab.jsx`), checked against docs/specs/013-so-case-done-dashboard.md and
the CLAUDE.md hard rules. No QA report for 013 existed in docs/qa when this review ran.

`npm run check`: exit 0. lint:changed linted 8 files; the untracked files were also linted directly with eslint (clean).
86 suites, 800 tests passed (4 skipped). Build compiled successfully.

## Verdict: FAIL

Two medium issues. Both are small fixes in `SoDoneTab.jsx`. Everything else meets the spec.

## Findings (by severity)

### Medium
1. `src/views/admin/ledger/dashboards/tabs/SoDoneTab.jsx:125-130, 335-338` - **Client-row click does not match the approved Q5.** The spec (Design > Client view; CP1 "all recommended") says clicking a client "sets the page client filter and switches to the SO view". The code uses a tab-local `drill` state instead and leaves the page filter alone. Results:
   - The Client select still shows "All clients" while the SO table shows one client.
   - The drill applies only to the SO view (`allParams` at `:152-155` uses `clientId`). Switching to Client or Period shows all clients, and the tiles change. Switching back to SO quietly brings the drilled client back. This breaks AC4: the tiles are not the same in every Group by view.
   - **Suggested fix:** do what the spec says. Have the page pass a client setter (e.g. reuse `handleClientChange` through a prop) and call it, then `setGroupBy("so")`. Or, if the local drill is wanted, record it as a CP decision in the spec and apply the drill to `allParams` too.
2. `src/views/admin/ledger/dashboards/tabs/SoDoneTab.jsx:127-135` - **The drill and the page number come back when the filters return to an earlier value.** `drillClient` and `page` are only hidden when `baseKey` / `filterKey` changes. The stored state is never cleared. A user can:
   - Drill into client X under the Current FY, change the period, then click "Clear filters" (back to the Current FY). The SO view is filtered to X again, even though the user just cleared the filters.
   - Do the same with paging: on page 3 of period A, switch to B, then back to A. Page 3 is requested, not page 1. AC6 says "Changing the period or client resets to page 1".
   - The comment on `:126` ("It is dropped when the period or the page client changes") does not match what the code does.
   - **Suggested fix:** clear the state when the key changes. For example, when `drill && drill.key !== baseKey`, call `setDrill(null)`, and when `pageState.key !== filterKey`, reset `pageState` to `{ key: filterKey, page: 1 }`. Use an effect on the keys or a render-time state adjust.

### Low
3. `src/views/admin/ledger/dashboards/tabs/SoDoneTab.jsx:230-233` - **The active sort header trusts `sort_by` from the server without checking it.** The spec says to follow the echo only "when they are valid". `data?.sort_by || sort.sortBy` accepts any string. Also, `handleSort` toggles from the requested `sort`, not from the column shown as active. If the echo differs, clicking the highlighted column starts a new sort instead of flipping it. **Suggested fix:** use `SO_DONE_SORT_KEYS.includes(data?.sort_by) ? data.sort_by : sort.sortBy`, and pass `activeSort` into `nextSoDoneSort`.
4. `src/views/admin/ledger/dashboards/tabs/SoDoneTab.jsx:150,156` - **Switching between SO and Client/Period re-sends every request, even when no filter changed.** Because `enabled` flips, `useLedgerDashboard` re-runs its effect. So every SO -> Client/Period switch repeats the full fetch-all (up to 10 x 500-row requests, R1), and every switch back reloads the SO page. Client <-> Period does not refetch, as the spec requires. **Suggested fix:** acceptable for v1. If R1 matters, skip the fetch on re-enable when `paramsKey` is unchanged and data is present. That change would be in the hook, which is a "Not modified" file, so it needs approval.
5. `src/utils/ledgerSoDone.js:20` - **Dead code.** `SO_DONE_GROUP_BY` is exported but never used. The tab defines its own `GROUP_BY_OPTIONS` keys (`SoDoneTab.jsx:46-50`). **Suggested fix:** build `GROUP_BY_OPTIONS` from `SO_DONE_GROUP_BY`, or drop the constant.

## Checked and OK
- **Endpoint:** only `/api/ledger/dashboard/so-done`. It is in `src/config/api.js` and in `docs/API_CONTRACT.md`, with the confirmed contract text.
- **Params whitelist:** no `interval`, `basis` or `so_date`. `page_size` is clamped to 1..500. An invalid `sort_by` / `sort_order` is dropped. `client_id` is left out when empty (AC3).
- **Normaliser:** `false` becomes ""/null. `is_mso` is true only for `true`, `1`, `"1"` and `"true"`. `total_count` falls back to `totals.so_count`, then `rows.length`. `undated` and `available_fy` come from `normalizeMeta`.
- **Fetch-all:**
  - Page 1 at 500 rows, then pages 2..N through `mapWithConcurrency(3)`.
  - Any failed page rejects the whole call.
  - `tooMany` returns after one call.
  - Rows are de-duplicated. `complete` is computed on the rows before de-duplication against `total_count`, so it is correct.
  - The sort is fixed to `so_number asc`.
- **Margin units:** consistent. `marginPct` returns a ratio, `formatMarginPct` multiplies by 100, and group margin is summed profit / summed sale, never an average of row margins. Whether the server sends a ratio is still unconfirmed (R3, Q-B3). If it sends a percent, the group rows and the server Total row would be 100x apart.
- **Totals:** the tiles and every Total row use the server `totals`. The grouped tables use only the complete fetch-all set. The incomplete warning has Reload, wired to `allResult.reload`.
- **Hooks:** called in a fixed order with no conditional hooks. The `enabled` flags are mutually exclusive. The latest-response guard comes from the hook. The page-beyond-last effect runs once.
- **Negative colouring:** `red.500` / `red.300` via `useColorModeValue` on Profit and Margin cells and Total rows. The tiles set `negativeRed: false` on Turnover and Cost. No hardcoded hex colours.
- **a11y:**
  - The sort headers use `LedgerSortableHeader` (role, `aria-sort`, keyboard).
  - The Group by `ButtonGroup` has an `aria-label` and `aria-pressed`.
  - The client drill is a real `<button>`.
  - The SO link is `RouterLink`, so ctrl/cmd-click works.
- **Empty and undated states:**
  - The empty text gets the undated note appended (the panel hides children when empty).
  - The undated note shows under the table in every view.
  - `formatSoDoneUndatedNote` handles singular, plural, absent and count 0.
- **Spec 012 hiding is not applied:** no import of `ledgerDashboardMetrics`, and `basis` is ignored (AC12).
- **AC13:** outside the new files, the only changes are the `index.jsx` client-control condition and placeholder (one line, plus a whitespace fix on the same line), the registry entry, the config key, the API functions and tests, and the docs. Every "Not modified" file is untouched.

## Re-verify (loop 1)

`npm run check`: passed. The script chains lint:changed, test:ci and build with `&&`, and the build completed, so lint and tests passed too. Direct eslint on the untracked files (`ledgerSoDone.js`, its test, `SoDoneTab.jsx`): clean.

### Verdict: PASS

### Earlier findings
- **1 (Medium) Fixed.** The tab-local `drill` state is gone. A client-row click calls `onClientChange(String(g.client_id))` and then `setGroupBy("so")` (`SoDoneTab.jsx:331-335`). The page passes `onClientChange={handleClientChange}` (`index.jsx:428`). The page Client filter, `params` and `allParams` all use the same `clientId`, so the tiles agree across every Group by view (AC4). `handleClientChange` (`index.jsx:211-220`) sets only `clientId` and `clientLabel`. It does not touch period, interval, basis, regionFys or tab. Sharing the client with Client Turnover is by design (spec Q3). The other tabs do not get the new prop and are unaffected.
- **2 (Medium) Fixed.** The page is now stored as `{ key: filterKey, page }` and reset to 1 when the key changes (`SoDoneTab.jsx:126-130`). This is the documented React way to adjust state from props. It converges after one extra render, and `page` already reads 1 in that render, so no stale request goes out. Going A -> B -> A now gives page 1. The comment matches the code.
- **3 (Low) Fixed.** `activeSort` checks `sort_by` against `SO_DONE_SORT_KEYS` and `sort_order` against asc/desc (`:163-166`). `handleSort` now toggles from `activeSort`.
- **4 (Low)** Not changed. It is still acceptable for v1, as noted before.
- **5 (Low) Fixed.** `GROUP_BY_OPTIONS` is built from `SO_DONE_GROUP_BY` (`:48-49`).

### New findings
- Low - `src/views/admin/ledger/dashboards/index.jsx:211-219` with `SoDoneTab.jsx:333` - **A drilled client that is not in `clientOptions` makes the Client select say "All clients" while the data is filtered.** `handleClientChange` sets `clientLabel` to "" when the id is not found. `SearchableSelect` (`:118-122`) then has no option and no fallback label, so it shows the placeholder, which for this tab is "All clients". This can happen when the master client list failed to load or is still refreshing (`getCached` / `refreshClients`, `:131-178`), or when the client is not in the master list. It is rare, because the list normally holds every client, but in that case the label is misleading, not just blank. **Suggested fix:** let `handleClientChange(value, label)` accept an optional label and use `found ? found.name : label || ""`. Pass `g.client` from the Client view row.

No other new problems found. There are no conditional hooks. The render-time `setPageState` is guarded by a key comparison, so it cannot loop. The page-beyond-last effect still uses the current `filterKey`.
