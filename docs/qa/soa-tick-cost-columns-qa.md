# QA: Invoice SOA tick and Cost DB column order (uncommitted on staging, 2026-12-23)

## Result
No defect found in the code or automated checks. **All three criteria are UNVERIFIED in the browser**: the app stops at the sign-in page and no test account was supplied. No credentials were entered.

## Automated checks
- `npm run test:ci`: PASS (115 suites; 1016 tests passed, 4 skipped).
- `npm run build`: PASS.
- `npm run lint:changed`: ran on 6 files, no errors reported.
- No tests were added or edited (instructed not to).

## Browser
- Dev server "web" started on port 3001 (3000 was taken).
- `/auth/sign-in` renders with the staging banner. Console: only the React DevTools info line. No API requests were made.
- Not exercised: validation, empty, loading and error states of the changed screens, and their console and network output.

## Criteria

### 1. New invoice has "Invoice SOA" ticked by default: UNVERIFIED (code and unit test agree)
- `emptyInvoiceForm()` now returns `invoice_soa: true` (`ledgerInvoiceUtils.js:66`); test "a new invoice is ticked for the SOA" passes.
- Form page: a new record hydrates from `recordToForm(null)`, which is `emptyInvoiceForm()`; the checkbox reads `form.invoice_soa` (`InvoiceFormPage.jsx:1314`).
- Table entry view: new rows use `emptyInvoiceForm()` (`InvoiceTableView.jsx:26`) and save through `buildCreatePayload`, which always sends `invoice_soa`.
- Existing records show their stored value, so unticked ones stay unticked.

### 2. Staff SOA leaves out invoices and credit notes with invoice_soa = false: UNVERIFIED (code and unit test agree)
- `buildSoaRows` drops `false` and `"false"` (`soaReport.js`); the unit test covers an unticked invoice and an unticked credit note, and a ticked invoice still appears.
- The screen, grand total and PDF/Excel buttons all use those rows (`ledger/soa/index.jsx`).
- Depends on the live `/api/ledger/invoice` response returning `invoice_soa` (stated in `docs/API_CONTRACT.md`; not observed).

### 3. Cost DB columns: Internal Remarks, Agent, Client; Destination Type after Destination: UNVERIFIED (code and unit tests agree)
- `COST_LIST_ORDER` puts `internal_remarks`, `agent_label`/`agent`, `client` in that order, and `destination_type` after `destination`.
- Table and record view both derive from `arrangeCostColumns` (`ledger/cost/index.jsx:1144-1145, 1856`).
- Destination Type appears only if the server `columns` array sends it (the local `COST_COLUMNS` has no such column). It is matched by the key `destination_type`/`destination_type_label` or the heading "Destination Type". Whether the live server sends it, and under what key or heading, was not observed.

## Notes (not bugs in this diff)
- On the SOA screen, a currency whose invoices are all unticked can still be offered in the Currency list and then shows "No outstanding ... invoices". The list is built from all loaded invoices, as it already is for paid ones.
- Release risk (already in `docs/PROGRESS.md`): without the backend upgrade that sets existing invoices to true, unticked old invoices drop off the staff SOA.

## To finish in the browser (needs a test account)
1. Invoice DB, new invoice (form and table view): box is ticked.
2. Untick one invoice and one credit note, load the SOA for that client and currency: both are gone, totals and PDF/Excel match; tick again and they return.
3. Client portal SOA for the same client (filtered by the backend).
4. Cost DB table and record view: check the column order, including Destination Type.
