# 012b Table-view labels + Pending approval checkbox - QA

Scope: uncommitted diff to src/utils/ledgerColumns.js and src/views/admin/ledger/cost/CostEditTablePage.jsx. No spec; TESTING.md used as far as relevant.

## Automated
- `npm run test:ci`: PASS (84 suites, 744 passed, 4 skipped) before my additions.
- Added tests in src/utils/ledgerColumns.test.js ("edit table headings match form-view labels"): cost and invoice headings. 14/14 pass in that file.
- `npm run build`: PASS (compiled; exit 0).

## Acceptance criteria
| Criterion | Result | Evidence |
|---|---|---|
| Cost edit-table headings use form labels (Currency Amount, Rate of Exchange on Invoice Date, GST in Amount, Date Agent Invoice, Date Due Agent, Date Agent Paid) | PASS (unit) / UNVERIFIED (browser) | Jest assertions on COST_TABLE_EDIT_COLUMNS |
| Invoice edit-table headings use form labels (Date Sales Invoice, Currency Amount, Date Due, Date Paid, Vessel Name) | PASS (unit) / UNVERIFIED (browser) | Jest assertions on INVOICE_TABLE_EDIT_COLUMNS |
| Cost table: "Pending approval" checkbox appears under Date Agent Paid only when a date is set | UNVERIFIED | Code review only; no component test; needs login |
| Clearing the date clears the checkbox (agent_paid_pending=false) | UNVERIFIED | Code review: handler sets it false when value is empty |
| Setting a date no longer auto-resets pending (behaviour change) | UNVERIFIED | Code review: old reset-on-date removed, so a ticked box stays ticked when the date is changed to another date. Intended per the comment, but confirm. |
| Console/network errors | UNVERIFIED | Dev server started on :3001; app redirects to /auth/sign-in. |

## Browser walkthrough
Blocked. preview_start "web" served http://localhost:3001 and /admin/ledger redirects to the sign-in page. There are no test credentials and I did not guess any. Nothing was saved or uploaded to staging. The banner shows this build points at the staging environment.

## Observations / bugs
- No functional bugs found by static review.
- Risk to check manually: the Date Agent Paid column is now minW 240px (wider table), and the Pending approval checkbox sits in a cell that other rows' height now depends on (row height changes when a date is set).
- Existing column widths: the longer "Rate of Exchange on Invoice Date" heading widened to 230px; check header wrapping and the frozen/sticky columns.
- No component test exists for CostEditTablePage; checkbox behaviour is untested automatically.

## Next step for a human
Log in, open Master Ledger > Cost DB > select rows > Edit selected > Table view: verify headings, tick/untick behaviour, no save. Repeat for Invoice DB headings.
