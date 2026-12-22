# Client points 2026-12-22 - Verifier review

Date: 2026-12-22. Scope: uncommitted diff on `staging`, including untracked files and the two late additions (points 6 and 7). No spec or QA report; checked against the client requests.

`npm run check` was NOT run by the verifier (run separately, as instructed). Run here: the 7 test files related to the diff (6 changed or new, plus `vesselTurnover`), all pass; ESLint on the changed files, 0 errors, 7 warnings (unused variables, none added by this diff). Not checked in the browser or against the backend.

## Verdict: PASS for commit on `staging`, once `npm run check` passes on the final tree

No blocking code defect found. Point 4 (sort) is not proven to work: it depends on a backend sort key nobody has confirmed. Do not report it to the client as done until it is seen working on staging.

| # | Request | Result |
|---|---|---|
| 1 | Credit notes on SOA | Met in code, for credit notes with a negative amount, a negative balance and no paid date. Real data not checked |
| 2 | Customer Billing Remarks in Invoice DB and View | Met in code. Blank if the list rows do not carry `customer_billing_remarks` (not confirmed) |
| 3 | SO Numbers on the Shipping Order | Met in code. Same fields as the SO Ledger list; placed after Changes (and Quotations, when present), before Invoices |
| 4 | Sort SO Case Closed Date, keep Filled/Empty | Frontend done, Filled/Empty kept. Ordering UNCONFIRMED, see finding 1 |
| 5 | New Invoice defaults to USD, changeable | Met |
| 6 | SO Case Closed Date right after Status | Met. Field moved, same value and change handling, no duplicate left |
| 7 | One line per destination with deliveries and turnover | Met, staff dashboard and client portal |

## Findings (by severity)

### Medium

1. `src/utils/shippingOrderListState.js:356` - `sort_by=so_delivery_date` on `GET /api/shipping/orders` is not in `docs/API_CONTRACT.md`, and PROGRESS.md itself lists it as unconfirmed. If the server ignores it, the client sees unsorted dates and a warning banner. The banner only checks the loaded page. - Get backend confirmation, test A-Z and Z-A across two pages on staging, then add the key to the contract.
2. `src/utils/soaReport.js:75` - A credit note that has a paid date is left out even when its balance is still negative, while a normal invoice with a paid date and a balance stays listed. If staff fill the paid date on credit notes, they will still be "missing". - Check a few real credit notes, and drop the paid-date condition if the backend sets the balance to 0 on settlement.

### Low

3. `src/utils/soaReport.js:109` - Credit notes reduce Account Balance but not Overdue Balance, so the grand total can show more overdue than owed (the unit test has balance 300, overdue 500). This is deliberate in the code but is a business choice printed on the PDF and Excel. - Confirm with the client.
4. `src/components/ledger/dashboards/VesselTurnoverTable.jsx:210` - The "Includes N vessels" line prints every matching name with no limit. A short search such as "m" can print a very long list above the table. - Show the first few names, then "and N more".
5. `src/components/ledger/dashboards/VesselTurnoverTable.jsx:233` - Rows are keyed and opened by the displayed destination text, but `groupByDestination` groups by `destination_key`. Two groups with different keys and the same text would share a React key and open together. - Return the group key from `groupByDestination` and use it for both.
6. `src/components/shipping-order/ShippingOrderSoNumbers.jsx:27` - The `sale_order_id` filter on `GET /api/ledger/so` is supported by the existing API module but is not in the contract. If the server ignores it, only the first 50 rows are searched and the card wrongly says "No SO Ledger numbers". It never shows another order's figures. - Confirm the filter and document it.
7. `docs/PROGRESS.md:211` - The new section leaves out points 6 and 7, and its "npm run check: 107 suites pass" line was written before they were added. - Add both and update the check result.

## Checked, no problem

- SOA: cancelled rows stay out, overpaid normal invoices are not treated as credit notes, and the screen, PDF and Excel share the same rows. The portal SOA uses its own rows and is unchanged; it still has no credit notes (noted in PROGRESS.md as waiting on backend).
- Invoice DB: a remarks column sent by the server keeps its position and label; the list and View dialog use the same columns.
- USD default: applied once after the new-form reset, does not replace a chosen currency, does not touch existing invoices, and does not trigger autosave while required fields are missing. The switched-off table entry view has no default, which is not reachable today.
- SO sort: the choice survives leaving the page, resets to page 1, and the header is a real button, separate from the Filled/Empty filter.
- SO Numbers card: loading, error and empty states are present, and late responses for a previous order are ignored. It is only used on the staff page.
- Turnover: deliveries count distinct SOs per destination, the search recalculates the totals, and the portal gets no cost, profit or margin columns and no staff SO links.
- No hardcoded hex colors, new dependencies or unrelated refactors.
