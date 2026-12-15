# 017 Portal SOA tab

Client approved (2026-12-15): a separate "SOA" tab in the client portal, right after Hub Locations. It shows the logged-in client's own open invoices, with PDF and Excel download. Backend confirmed the endpoint. Frontend only. Branch `staging`, no commits unless asked.

## Backend contract (confirmed)
`GET /api/client/soa` (portal token). Add `CLIENT_SOA: "/api/client/soa"` to `src/config/api.js` and a section to `docs/API_CONTRACT.md`.
- Scope: only the logged-in client's invoices. A login with several clients gets all of them; `client_id=` narrows to one.
- Params: `date=YYYY-MM-DD` (as-at, invoices dated on or before; default today), `currency=USD` (optional, case-insensitive), `client_id` (optional).
- Only non-cancelled invoices with balance > 0; invoices with no invoice date are left out.
- `data[]` oldest first: `invoice_date`, `invoice_number`, `client_case_invoice_ref`, `vessel`, `due_date`, `currency`, `invoice_amount`, `balance`; extras `amount_paid`, `so_number`, `days_overdue` (0 if not overdue at the as-at date), `client_id`, `id`.
- `totals[]` one row per currency: `{currency, invoice_count, invoice_amount, balance, overdue_balance}`. Never add amounts across currencies.
- Also: `as_at_date`, `count`, `total_count`, `truncated` (cap 5000 rows), `multi_client`, `clients`, `selected_client`, `balance_basis: "current"`, `balance_note`.
- Balance is the CURRENT balance (invoice amount minus payments so far). The date only decides which invoices are listed.
- PDF and Excel: built on the frontend (JSON only).

## Acceptance criteria
1. Sidebar item "SOA" after "Hub Locations", route `/Client/SOA`.
2. Filters: As-at date (default today), Currency (options from `totals`; default the first), Client select only when `multi_client` (reuse the portal client context). Changing a filter reloads.
3. Table columns: Date Invoice, Invoice Number, Customer Billing Ref., Vessel, Date Due, Invoice Amount, Account Balance, Days Overdue (badge when > 0). No Client column for a single client; show Client when `multi_client` and all clients are selected.
4. Totals strip for the selected currency: invoice count, invoice amount, balance, overdue balance. Never a cross-currency sum.
5. Show `balance_note` as a small hint under the filters ("balance is current, date only selects invoices").
6. `truncated: true` shows a warning (showing first 5000 of total_count) and the downloads carry the same warning text.
7. PDF (letterhead, bank details, table, grand total) and Excel download for the selected currency, same layout as the staff SOA, from the loaded rows. Filename `SOA-<client>-<currency>-<date>`.
8. Empty state ("No open invoices up to this date"), loading spinner, error alert with the backend message. No cost, profit or margin anywhere.
9. Late responses are ignored (request counter, as in Hub Locations).

## Design
- `src/api/clientSoa.js`: `getClientSoa(params)` + `normalizeClientSoa` (numbers coerced, false/null to ""; copies only the documented fields).
- `src/utils/clientSoa.js` (+ test): map normalised invoices to the existing `soaReport.js` row shape (`dateInvoice, invoiceNumber, billingRef, vesselName, dateDue, amount, balance, client, currency`), pick totals for a currency, pick default currency. Reuse `buildSoaTable`, `soaFilenameBase`, `formatSoaMoney`; do not copy them.
- `src/views/client/soa/index.jsx`: page, modelled on `views/client/hub-locations`. Use `usePortalClient`.
- Exports: reuse `downloadSoaPdf` / `downloadSoaExcel` from `views/admin/ledger/soa/soaExport.js`. They always draw the Client line and the Client column (SOA_COLUMNS); T4 checks they accept a column list (small optional param, staff behaviour unchanged).
- `src/layouts/client/index.js`: nav item + Route after Hub Locations (icon `MdReceiptLong`).

## Tasks
- T1 config endpoint + `src/api/clientSoa.js` + tests.
- T2 `src/utils/clientSoa.js` + tests.
- T3 `views/client/soa/index.jsx` (filters, table, totals, states).
- T4 export reuse (optional column list / warning line) + wire buttons.
- T5 nav + route.
- T6 API_CONTRACT section, PROGRESS, `npm run check`.

## Open questions (defaults in brackets)
1. Bank details and letterhead on a client SOA: the backend reply was cut off at "see below", so this is UNANSWERED. [Use the same letterhead and DBS USD bank block as the staff SOA. Note the account number is USD-specific; for other currencies the block is wrong.] Needs the backend or client answer before T4 ships.
2. Currency default when the client has several [first currency in `totals`, one currency at a time like staff SOA].
3. Show `days_overdue` and overdue balance [yes, they are in the contract; the client asked only for open invoices].
4. Include the SO number column [no, not requested].
