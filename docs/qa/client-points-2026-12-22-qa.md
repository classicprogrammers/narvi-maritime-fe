# QA: client points 2026-12-22 (uncommitted on staging)

No spec. Criteria come from the task. Walkthrough date: 2026-12-22.

## Result

All five criteria are **UNVERIFIED in the browser**. The app stops at `/auth/sign-in` and there are no test credentials. None were entered or guessed, and no data was written.

The dev server was started for this check, showed the sign-in page with no console errors and no `/api/` requests, and was then stopped (port 3000 is free).

`npm run check` and the unit tests were not run by this QA pass (run separately). No tests were added.

## Criteria

The "Code reading" column is inspection only. It is not a PASS.

| # | Criterion | Browser | Code reading |
|---|-----------|---------|--------------|
| 1 | Staff SOA lists credit notes (negative amount and balance, no paid date), never overdue | UNVERIFIED | `buildSoaRows` (`src/utils/soaReport.js`) keeps rows with amount < 0, balance < 0 and no `date_paid`, ignores their payment status, and sets days overdue and overdue balance to 0. Depends on `/api/ledger/invoice` returning credit notes with negative amount and balance (unconfirmed). |
| 2 | Invoice DB shows Customer Billing Remarks in columns and View mode | UNVERIFIED | `withRequiredColumns` adds the column when the server `columns` omits it. The same list is passed to the table and to `LedgerRecordViewModal`. Depends on list rows carrying `customer_billing_remarks` (unconfirmed). |
| 3 | SO detail shows "SO Numbers (Master Ledger)" above Invoices | UNVERIFIED | Card is rendered before the Invoices card, with status, T/O, cost, profit and margin, plus loading, error and empty states. Rows of other orders are rejected. |
| 4 | SO list sorts by SO Case Closed Date both ways; Filled/Empty still works; warning on unsorted rows | UNVERIFIED | Menu items and header button send `sort_by=so_delivery_date` with `sort_order`. The Filled/Empty control is still rendered for the column and its code is unchanged. Backend support for this `sort_by` is unconfirmed. |
| 5 | New Invoice defaults to USD and can be changed | UNVERIFIED | Applied once, only when the currency is empty and only on a new invoice. A blank form with only the default does not pass validation by itself, so it does not trigger an autosave create. |

## Bugs

None confirmed.

## Observations (from code, not reproduced)

1. SOA totals can show an overdue balance larger than the total balance, because credit notes reduce the balance but not the overdue figure (the new test expects balance 300, overdue 500). This follows "never overdue"; confirm the client reads it that way.
2. The unsorted-rows warning only checks the current page. Order across pages is not checked, and a page that happens to be in order gives no warning.
3. On choosing the Case Closed sort, the warning may flash briefly: the old rows are on screen before the fetch sets the loading state.
4. During this run `git status` showed two more modified files that were not in the status at the start: `src/components/ledger/dashboards/VesselTurnoverTable.jsx` and `src/views/admin/shipping-order/ShippingOrderFormFields.jsx`. They are outside these criteria and were not reviewed here.

## To finish (needs a signed-in staff session)

- SOA: load a client with an open credit note; check the row, totals, PDF and Excel.
- Invoice DB: check the remarks column and the View dialog on a record that has remarks.
- SO detail: check one order with SO Ledger numbers and one without.
- SO list: sort both ways across at least two pages, apply Filled and Empty, and check the request returns 200 with sorted rows.
- New Invoice: confirm USD is preselected, change it, clear it, and confirm it stays. Do not complete a record on shared data.
