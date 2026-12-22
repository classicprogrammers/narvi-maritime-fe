# Ledger amounts with 2 decimals - Verifier review

Date: 2026-12-22. Scope: uncommitted diff on `staging`. No spec; checked against the client request (ledger money always 2 decimals; ROE and percentages, inputs and payloads unchanged) and `ledger-amount-decimals-qa.md`.

`npm run check`: exit 0 (rerun by the verifier). Not checked in the browser: login needed, so on-screen results are confirmed by code reading only.

## Verdict: PASS

No blocker. Three low findings, all optional before commit.

## Findings (by severity)

### Low

1. `src/views/admin/ledger/invoice/InvoiceFormPage.jsx:172` - A tiny negative balance now shows as `-0.00`. The live preview is not rounded (`computeInvoicePreview`), so amount 100, ROE 1.23456, paid 123.46 gives -0.004: the form shows `-0.00` next to status Paid (before: `-0.004`). Display only. Suggested fix: in `formatCostNumber`, turn a value that rounds to zero into 0 before formatting.
2. `src/views/admin/ledger/cost/ledgerCostUtils.js:173` - The changed rule (2 digits padded, other digit counts trimmed) has no unit test; neither does the new `money` cell in `LedgerEntryTable.jsx:140`. Only `ledgerViewValue` is tested. Suggested fix: add `formatCostNumber` cases to `ledgerCostUtils.test.js` (280.4 -> 280.40, 0 -> 0.00, ROE 1.5 with 6 digits -> 1.5, empty -> "-").
3. `docs/PROGRESS.md:208` - "Not covered: SO Number tab (whole USD)" is inaccurate: `formatCurrency` in `src/views/admin/shipping-order/SoNumberTab.jsx:165` is never called, so that tab shows no whole-USD amounts through it. Suggested fix: remove that item from the note.

## Checked, no problem

- Cost DB and Invoice DB lists, view dialog, selection totals, SO ledger list and form, shipping order cost and invoice tables, read-only form fields, and derived edit-table cells all show 2 decimals.
- Already 2 decimals before this diff: dashboard tables and tiles, SOA page, PDF and Excel. Dashboard chart axes stay whole numbers.
- ROE still uses up to 6 decimals without padding; `formatProfitPercent` is untouched.
- Editable inputs still show the raw value (280.4 stays 280.4 while editing). Payload builders are untouched, and formatted text is never written back to form state.
- Behaviour change to know about: USD Cost, USD Amount, balances and other Invoice DB amounts could show up to 4 decimals before and are now rounded to 2 on screen. Saved values are not changed.
