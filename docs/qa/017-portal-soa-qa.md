# QA 017 Portal SOA tab

Date: 2026-12-15. Branch staging, uncommitted code.
Browser walkthrough: NOT done. The portal needs a login and no test credentials were provided, so none were guessed. Browser-dependent criteria are marked UNVERIFIED and checked by code inspection plus unit tests only.

## Automated
- `npm run test:ci`: 99 suites passed, 915 passed, 4 skipped (pre-existing). New: `src/api/clientSoa.test.js` (4 tests), `src/utils/clientSoa.test.js` (4 tests).
- ESLint on the 4 changed source files: no output (clean).
- `npm run build`: passed.
- No component test exists for `views/client/soa/index.jsx` (request counter, states, disabled downloads untested automatically).

## Acceptance criteria
| # | Criterion | Result | Evidence |
|---|-----------|--------|----------|
| 1 | Sidebar "SOA" after Hub Locations, route /Client/SOA | Met (code) / UNVERIFIED in browser | `layouts/client/index.js`: tab appended after Hub Locations with `MdReceiptLong`; `Route exact path="/Client/SOA"` before the redirects. |
| 2 | Filters: as-at date (default today), Currency from totals (default first), Client select only when multi_client, change reloads | Partly met | Date defaults to local today; changing it reloads (`loadReport` deps). Currency options come from `totals`, sorted alphabetically (default is the first alphabetically, not the first in `totals`; spec default says first in `totals`). Currency change is client-side only (no reload, no `currency` param sent), which is fine for one-currency view. No own client select: intentional deviation, reload on portal client change via `selectedClientId`. Browser UNVERIFIED. |
| 3 | Columns; badge when overdue; Client column only when multi_client and all clients | Partly met | All 8 columns present ("Overdue" header instead of "Days Overdue"; badge shows "N days" when > 0, "-" otherwise). No Client column ever: consistent with the no-own-picker deviation, but unmet if the portal login has several clients and "all" is chosen. `multi_client` / `clients` are not read by the normaliser. |
| 4 | Totals strip for selected currency, no cross-currency sum | Met (code) / UNVERIFIED in browser | 4 cards from `clientSoaTotalFor(totals, currency)`: count, amount, balance, overdue balance. No summing across currencies. |
| 5 | `balance_note` hint under filters | Met (code) / UNVERIFIED | Rendered as small text under the filter row when present. Hidden when backend sends no note (no fallback text). |
| 6 | truncated warning, downloads carry the same warning | Partly met | Warning alert shows "first {count} of {totalCount}". Downloads are DISABLED when truncated instead of carrying the warning: intentional deviation, unmet as written. |
| 7 | PDF (letterhead, bank, table, grand total) and Excel for selected currency; filename SOA-<client>-<currency>-<date> | UNVERIFIED | Reuses `downloadSoaPdf` / `downloadSoaExcel` unchanged with rows built for the selected currency; filename comes from `soaFilenameBase` inside the export (not exercised). The staff exports always draw the Client line and the Client column and the USD DBS bank block (spec open question 1 is still unanswered; bank block is wrong for non-USD). Downloads not opened or inspected. |
| 8 | Empty state, spinner, error alert with backend message; no cost/profit/margin | Met (code) / UNVERIFIED | Empty text "No open invoices up to this date." (trailing period vs spec text). Spinner "Loading statement...". Error alert uses `response.data.message`, then `message`. API layer also throws on body `status: "error"`. No cost/profit/margin fields copied by the normaliser or shown. Minor: when the empty state shows, the stale totals card is gone only if currencies are empty; ok. |
| 9 | Late responses ignored | Met (code) | `requestIdRef` counter checked after await, in catch and in finally. Not covered by an automated test. |

## Findings / bugs
1. (Medium, spec gap) Several-client logins: no Client column and no client filter, `multi_client` ignored. Intentional deviation, confirm acceptable.
2. (Medium) Downloads disabled when truncated rather than carrying the warning text (AC 6/7). Intentional.
3. (Medium) PDF/Excel are the staff layout: Client line and column, USD bank block for every currency. Needs an answer to spec open question 1 before release.
4. (Low) Default currency is alphabetical-first, not first in `totals`.
5. (Low) Header "Overdue" vs spec "Days Overdue"; empty-state text has an added period.
6. (Low) Loading spinner shows while the previous report/table stays visible; invalid/cleared date silently does nothing (no validation message, old data remains).
7. (Low) The export Excel button's `isDisabled` includes `isExporting` but the PDF button uses `isLoading` only; fine.
8. (Low) `usePortalClient` `selectedClientId == null` skips loading with no spinner or message: page shows nothing if the context never resolves.
9. (Low) No component test for the page.

## Build
`npm run build` succeeded (compiled, build folder produced).
