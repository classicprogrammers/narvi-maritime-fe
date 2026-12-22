# QA: Master Ledger amounts always show 2 decimals

Date: 2026-12-22. Branch: staging (uncommitted diff). No spec; criterion from the client request.

## Result
Browser walkthrough not done: the app opens on the sign-in page and no test account was provided. All on-screen items are UNVERIFIED.

## Checks performed
- Dev server (`web`, port 3000) started and the sign-in page rendered. No console errors on that page. Authenticated screens, their network calls and their loading, empty and error states were not reached.
- `formatCostNumber` evaluated in Node from the source: 280.4 -> 280.40, 365 -> 365.00, 0 and "0" -> 0.00, 1234.5678 -> 1,234.57, -5.5 -> -5.50, empty and false -> "-". With 6 digits (ROE): 1.5 -> 1.5, 2 -> 2.
- Code review of the diff and callers.
- `npm run check` reported as passed (exit 0) by the requester; not rerun.

## Criteria
| Item | Browser | Code review |
|---|---|---|
| Cost DB list: Amount, USD Cost, GST In with 2 decimals; ROE unchanged | UNVERIFIED | OK |
| Invoice DB list: all money columns with 2 decimals; ROE unchanged | UNVERIFIED | OK (every "number" column there is money) |
| View dialog (Cost DB, Invoice DB) | UNVERIFIED | OK (`ledgerViewValue`) |
| Forms: read-only USD Cost, USD Amount, Invoice Balance, Balance USD | UNVERIFIED | OK |
| Edit tables: derived USD Cost, USD Amount, Invoice Balance | UNVERIFIED | OK |
| Shipping order ledger tables | UNVERIFIED | OK (`ledgerViewValue`) |
| Percentages unchanged | UNVERIFIED | OK (`formatProfitPercent` untouched) |
| Editable inputs unchanged | UNVERIFIED | OK (no input formatting changed) |

## Observations (not confirmed bugs)
1. `formatCostNumber(x, 2)` callers also change, beyond the screens listed: SO ledger list and form (Actual Sale, Actual Cost, Actual Profit, Invoice Balance) and the Cost DB and Invoice DB selection summaries. These are money, so this matches the request. Check them on staging too.
2. USD Cost, USD Amount, balances and the other Invoice DB amounts could previously show up to 4 decimals. They are now rounded to 2 for display.
3. No new test covers `formatCostNumber` or the derived money cell in `LedgerEntryTable` (test files were out of scope for this run). `ledgerViewValue` is covered.

## To verify after login
Use a record with a one-decimal amount (280.4), a whole amount (365), zero, and a manual ROE such as 1.5. Check each row of the table above, plus observation 1, with console and network open.
