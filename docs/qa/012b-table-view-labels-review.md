# 012b Table-view labels + Cost "Pending approval" - Review

Scope: uncommitted diff in `src/utils/ledgerColumns.js` and `src/views/admin/ledger/cost/CostEditTablePage.jsx`. Out of scope: docs/PROGRESS.md and docs/specs/012-*.md. There is no separate 012b spec or QA report, so this review checks the change against the intent the caller gave.

`npm run check` passed with exit 0 (lint:changed, test:ci and build all ran; the build compiled successfully).

## Verdict: PASS

## Intent checks
- **Labels:** every changed heading matches the form view.
  - Cost: Currency Amount, Rate of Exchange on Invoice Date, GST in Amount, Date Agent Invoice, Date Due Agent, Date Agent Paid. These match CostFormPage.jsx:1199-1263.
  - Invoice: Date Sales Invoice, Currency Amount, Date Due, Date Paid, Vessel Name. ROE is kept and matches InvoiceFormPage.jsx:1068-1191.
  - The extra edit-table columns also match: Cost "Vessel" and "USD Cost", Invoice "USD Amount" and "Issued By".
- **The pending flag reaches the payload:** the checkbox patches `values.agent_paid_pending` through `patchEditRow`. `buildUpdatePayload` (ledgerCostUtils.js:373-376) sends `agent_paid_pending` only when the effective value (date set AND flag set) differs from the baseline.
- **Dirty detection:** `getWritableCostFields` includes `agent_paid_pending` (ledgerCostUtils.js:414). Ticking or unticking the box changes the row status between Edited and No changes, and updates the Save count.
- **Clearing the date clears the flag:** CostEditTablePage.jsx:249 does this, and the payload also forces the flag to false when there is no date. The tick only shows when a date is set, which matches CostFormPage.jsx:1273.
- **Custom renderer:** `LedgerEntryTable` calls `renderCell` for every column (LedgerEntryTable.jsx:339), so the `date_agent_paid` override takes effect. The cell is disabled correctly through `isDisabled`.
- **Tests:** no test refers to the old labels. ledgerColumns.test.js checks keys and types, not labels.
- **Hard rules:** no new endpoints or dependencies, no hardcoded colors (the Checkbox uses the default theme), and the diff is minimal.

## Findings (by severity)

1. **Medium.** `src/views/admin/ledger/cost/CostEditTablePage.jsx:249` - **Behavior change:** typing a paid date in the table no longer clears "pending approval".
   - The old code always sent `agent_paid_pending: false` when a date was typed. docs/PROGRESS.md:107 records that as a deliberate decision ("typing a paid date there marks it processed (sends false)").
   - Now a row that is pending on the server stays pending after a new date is typed, unless the user unticks the box. This matches the form view and the stated intent, but it reverses a documented rule.
   - **Suggested fix:** get the human to confirm the new behavior at CP4, then update PROGRESS.md:107 so it no longer describes the old rule.
2. **Low.** `src/views/admin/ledger/cost/CostEditTablePage.jsx:332` - **Accessibility and style:** the custom `DateField` drops the `aria-label` (column label) and `borderColor` that the default date cell passes (LedgerEntryTable.jsx:136,148).
   - Result: the date input has no accessible name, and its border can differ from the other cells.
   - **Suggested fix:** add `aria-label={column.label}` to the `DateField`. For the border, match the table's `useColorModeValue("gray.200", "gray.600")`.
3. **Low.** `src/utils/ledgerColumns.js:96,102` - **Create views get the wider columns too:** `COST_TABLE_ENTRY_COLUMNS` is shared with the create view (CostEntryTableView.jsx:414). The create view now also gets the new labels and the 240px Date Agent Paid width, but it has no checkbox there.
   - The new labels are fine there (they match the form). The extra 70px of empty width in the create view is a side effect.
   - **Suggested fix:** if that's unwanted, set the 240px `minW` only in `COST_TABLE_EDIT_COLUMNS`, for example with a width override in `toEditColumns`. Otherwise, accept it.
4. **Low.** `src/views/admin/ledger/cost/CostEditTablePage.jsx:341` - **Label text differs:** the checkbox says "Pending approval", while the form says "Pending approval (payment not processed yet)" (CostFormPage.jsx:1280). The shorter text is reasonable for a table cell.
   - **Suggested fix:** if it's kept short, put the full text in a tooltip on the checkbox.
5. **Info.** **Uneven row heights:** rows with a paid date get taller because the checkbox sits under the date (`ROW_H` 52px acts as a minimum on `Td`). This is cosmetic and doesn't block. It still needs a check in the browser, since PROGRESS says this change has not been verified there.
