# Review: Invoice SOA tick and Cost DB column order

Date: 2026-12-23. Scope: uncommitted diff on `staging` (`git diff HEAD`). No spec or QA report exists; reviewed against the client's requests and the backend's confirmation.

## Verdict: PASS

`npm run check`: lint, 115 test suites (1016 passed, 4 skipped) and build all pass.
Not checked in a browser (sign-in needed). No live API response was seen.

## Requirements

| Requirement | Result | Evidence |
| --- | --- | --- |
| New invoices default to `invoice_soa = true` | Met | `emptyInvoiceForm()` feeds both create paths (`InvoiceFormPage.jsx`, `InvoiceTableView.jsx`); `buildCreatePayload` always sends the field |
| Existing invoices keep their saved tick on edit | Met | `recordToForm` reads the record, not the new default |
| Staff SOA leaves out unticked invoices and credit notes | Met | `buildSoaRows` filters before the credit note / balance logic; the screen, grand total, PDF and Excel all use its rows |
| Client portal SOA | Backend | No frontend filter; relies on the backend's confirmation |
| Cost DB: Internal Remarks, Agent, Client | Met | `COST_LIST_ORDER`; covered by tests |
| Cost DB: Destination Type right after Destination | Met, if the server sends it | Matched by key or by the heading "Destination Type"; the real key was not confirmed |

## Findings

Blocking: none.

Low:

- `src/views/admin/ledger/soa/index.jsx:131` - The currency list is built from all loaded invoices, so a currency whose invoices are all unticked is still offered and then shows "No outstanding ... invoices". Fully paid invoices already behave this way. Suggested fix: optional; build the list from the rows that qualify for the SOA.

## Release note

The staff SOA now drops every invoice with `invoice_soa = false`. Until the backend upgrade sets existing invoices to true, old unticked invoices disappear from it. Release the frontend with or after that upgrade.
