# 015 Client portal items and ledger edit limit

Status: SPEC, waiting at CP1. Branch `staging` (no feature branch). Frontend only.
Source: docs/PROGRESS.md "Active feature 015". Related: docs/NARVI_FEEDBACK_TODO.md item 5 ("Merge PDFs from Items + SO").

Three independent parts. Part A can be built now. Part B is mostly blocked on backend answers (see Backend requests).

---

## PART A: Cost DB / Invoice DB, more than 50 rows

### What exists today (findings)
- `src/utils/ledgerEditNav.js`: `LEDGER_EDIT_MAX_ROWS = 50`. `validateEditSelection` blocks "Edit selected" above 50.
  `parseEditIds` cuts `?ids=` to 50 and sets `truncated`. Used by `CostEditTablePage.jsx`, `InvoiceEditTablePage.jsx`,
  `CostFormPage.jsx`, `InvoiceFormPage.jsx` (Prev/Next through `?ids=`).
- Bulk "Set same value" (`LedgerBulkEditModal`, `POST /api/ledger/{cost,invoice}/bulk-update`) already allows
  **500** ids (`BULK_MAX_IDS`, `src/utils/ledgerBulkEdit.js`). It already has `agent_paid_pending` and
  `date_agent_paid` (cost) and `date_paid` / dates (invoice). **The client's example (one pending date on more than
  50 lines) already works through "Set same value" up to 500 rows.** The real blocker is selection: the list has
  page sizes 20/50/80 only, and the header checkbox selects the current page only, so 500 rows need about 7 pages of ticking.
- Selection: `selectedIds` (array, `useState`) in `src/views/admin/ledger/cost/index.jsx` (~L270, L609-635) and
  `invoice/index.jsx` (~L402, L580). It is kept across pages and cleared on any filter, search or sort change. Cancelled rows
  cannot be ticked.
- Totals: `CostSelectionSummary.jsx` / `InvoiceSelectionSummary.jsx` POST the list filters plus `ids` only when rows
  are ticked (`/api/ledger/cost/summary`, `/api/ledger/invoice/summary`; ids go in the POST body, so size is no problem).
- "Fetch all" pattern: `src/views/admin/quotations/FetchAllSwitch.jsx` (enabled only when a filter is applied),
  used by `agent-tariffs.jsx` / `client-tariffs.jsx` / `rate-list.jsx` with `fetch_all: true`.
  The ledger API modules already pass `page_size: "all"` (`src/api/ledgerCost.js` L19-24, `ledgerInvoice.js` L19).
  The contract documents `page_size=all` only for cost by `sale_order_id` (API_CONTRACT "Shipping order agent").
  `ShippingOrderLedgerInvoices.jsx` uses it for invoices. `soa/index.jsx` `fetchAllInvoices` walks pages of 80 instead.
- Edit table load: one `GET ?ids=<all>&page_size=n` request. If it fails, it loads one row at a time through `mapWithConcurrency(…, 5)`.
  Save (`handleSave`, CostEditTablePage ~L526, InvoiceEditTablePage ~L415) is **sequential**, 2 requests per
  row (update + refetch). It shows no "x of y" progress. Partial failure is per-row status plus the `saveSummary` toast.
- `LedgerEntryTable.jsx` renders every row and does not memoise rows. Every keystroke re-renders all rows, so a large edit
  table will feel slow.
- Pattern to copy for chunked id loading: `src/utils/stockSelectionLoad.js` + `chunkIds` in `src/utils/stockSelection.js`.

### Other lists with a cap (scope check)
| List | Cap | Recommendation |
|---|---|---|
| Cost DB / Invoice DB edit (table + form) | 50 (`LEDGER_EDIT_MAX_ROWS`) | **In scope** |
| Cost DB / Invoice DB bulk "Set same value" | 500 (`BULK_MAX_IDS`) | In scope (chunking, see A4) |
| Stock View/Edit `Stocks.jsx` | edit 100, selection 500 (`stockSelection.js`, feature 014) | Out of scope: 014 is in QA |
| Merge PDF admin + client stock | 100 (`MERGE_PDF_MAX_ITEMS`) | Out of scope: the server builds the PDF |
| Ledger SO list (`ledger/so/index.jsx`) | no selection | n/a |

### Design
- A1 **Fetch all switch** on the Cost DB and Invoice DB lists, using `FetchAllSwitch` imported as is. When it is on, the list
  requests `page_size: "all"` with the same filters and sort. The pager and the Page Size select are hidden or disabled. The setting is
  kept in the list's sessionStorage state (like `pageSize`). Enabled only when a filter or search is active (the same
  `hasAdvancedFilters || searchQuery` test the summary uses). It switches off by itself when the filters are cleared. It is disabled
  when the last known `total_count > LEDGER_FETCH_ALL_MAX` (tooltip "Too many matching records (N). Narrow the filters.").
- A2 **"Select all N matching"** button in the table toolbar or selection bar, shown when `total_count > 0`.
  - With Fetch all on, it takes the ids from the loaded records.
  - With Fetch all off, it makes one `page_size: "all"` request with the current filters (button shows a spinner) and keeps only the ids.
  - Both modes drop cancelled rows (`isLedgerCancelled`) and merge with the existing selection.
  - The selection is capped at `LEDGER_SELECTION_MAX`. Above it nothing is added, and a warning toast reads "N records match. Select all works up to {max}.
    Narrow the filters."
  - The header checkbox keeps meaning "this page".
- A3 **Selection and totals**: no change in behaviour. The summary keeps sending the ticked ids in the POST body. When all
  matching non-cancelled rows are ticked, "Selected totals" equals the server's "all matching" totals (the server skips
  cancelled rows), so no special case is needed. Selection is still cleared on filter, search or sort change.
- A4 **Bulk "Set same value" above 500**: split the ids into chunks of `BULK_MAX_IDS` and send them **one after another** with
  progress ("Updating 500 of 1,340…"). Results are combined. A chunk that throws marks its ids as failed. Failed ids feed
  `buildLedgerBulkRetryRequests`, one request per chunk, so a draft retry never sends more than 500. The modal limit
  becomes `LEDGER_SELECTION_MAX`. (Depends on BR1b.)
- A5 **Edit table / form cap**: `LEDGER_EDIT_MAX_ROWS` goes from 50 to the new value (Q1, default 200). Messages follow
  the constant. Load: ids in chunks of 100 through `mapWithConcurrency(…, 3)`, with per-row fallback only for ids from
  failed chunks. Progress text "Loading x of y" stays. The URL keeps `?ids=` (200 ids is about 1.4 KB).
- A6 **Saving many rows**: keep the sequential save (avoids parallel writes on the same SO on the server). Add
  "Saving x of y" next to the Save button. The final toast is unchanged (`saveSummary`). Rows that need attention keep their
  status badge and message. A browser close is still guarded (`beforeunload`).

### Acceptance criteria (Part A)
1. Cost DB and Invoice DB show a "Fetch all" switch. It is disabled with no filter or search, and its text matches `FetchAllSwitch`.
2. With a filter and the switch on, the list request has `page_size=all` plus the same filter and sort params. All matching rows
   show, the pager and Page Size are hidden or disabled, and the totals block is unchanged.
3. Clearing all filters turns Fetch all off and the list goes back to paged loading. A reload restores the switch state from
   sessionStorage (it is only on when a filter is still active).
4. When `total_count > LEDGER_FETCH_ALL_MAX` the switch is disabled with the "Too many matching records" tooltip.
5. "Select all N matching" ticks every non-cancelled matching row, on every page. The count shows "{n} item(s) selected". With
   Fetch all off, exactly one extra list request is made and its params match the list's filters and sort.
6. Matching rows above `LEDGER_SELECTION_MAX`: nothing is added and the warning toast shows. Rows ticked earlier stay.
7. Changing a filter, search or sort after Select all clears the selection (unchanged rule).
8. "Edit selected" works up to `LEDGER_EDIT_MAX_ROWS`. Above it the button is disabled and shows
   "Edit supports up to {max} records. Clear some rows." `?ids=` with more than the cap loads the first {max} and warns.
9. The edit table with {max} ids loads in chunks of 100 (at most 3 requests at once). A failed chunk falls back to per-row
   loading for its ids only. Rows keep selection order.
10. Save shows "Saving x of y" while running. Failed rows keep the status and message. The toast reads "{s} saved, {a} need attention".
11. "Set same value" with more than 500 ids sends ceil(n/500) bulk requests one after another, with progress. A failed chunk leaves
    a draft whose retry requests hold at most 500 ids each. With 500 or fewer ids, behaviour is identical to today.
12. Stock list, Merge PDF and other lists are unchanged.

### Files (Part A)
| Path | Change |
|---|---|
| `src/utils/ledgerEditNav.js` (+test) | Raise `LEDGER_EDIT_MAX_ROWS`. Messages already use the constant. |
| `src/utils/ledgerSelection.js` (+test, new) | `LEDGER_SELECTION_MAX`, `LEDGER_FETCH_ALL_MAX`, `selectableIds(records, isCancelled)`, `mergeSelection(prev, ids, max) -> { ids, added, rejected }`, `canFetchAll({ hasFilters, totalCount })` |
| `src/utils/ledgerEditLoad.js` (+test, new) | `loadLedgerRecordsByIds({ ids, fetchPage, chunkSize=100, concurrency=3 }) -> { byId, failedIds }`. Reuses `chunkIds` + `mapWithConcurrency`. |
| `src/utils/ledgerBulkChunks.js` (+test, new) | `runBulkInChunks({ ids, values, call, chunkSize=BULK_MAX_IDS, onProgress }) -> { updated_count, ids, updated_fields, failedIds }`. Retry requests built per chunk. |
| `src/views/admin/ledger/cost/index.jsx`, `invoice/index.jsx` | Fetch all switch, Select all button, chunked bulk, persisted `fetchAll` |
| `src/views/admin/ledger/cost/CostEditTablePage.jsx`, `invoice/InvoiceEditTablePage.jsx` | chunked load, save progress |
| `src/components/ledger/LedgerBulkEditModal.jsx` | limit text uses the selection max, progress line |
| No API change | `page_size: "all"` already supported in `src/api/ledgerCost.js` / `ledgerInvoice.js` |

### Edge cases (Part A)
- Fetch all on and the user ticks rows: header checkbox = all loaded rows (= all matching).
- Show cancelled on: cancelled rows show but are never selected by Select all.
- Select all, then a bulk save, then a list reload: selection cleared (as today). Rows that no longer match disappear.
- A `page_size=all` request fails: toast with the API message, list stays as it was, Fetch all switches off.
- A record is cancelled by someone else between select and edit: the edit table shows it as Cancelled and read-only (existing).
- A chunk in the edit-table load returns fewer records: the missing ids get "Record not found" rows (existing `pickRecordsByIds`).

### Tasks (Part A)
- T1 `ledgerEditNav.js`: new cap constant (Q1) + tests (51 → cap+1 cases). Verify: `npm run test:ci`.
- T2 `ledgerSelection.js` + tests (cap, cancelled filter, merge order, dedupe, canFetchAll). Verify: unit tests.
- T3 `ledgerEditLoad.js` + tests (chunk sizes 1/100/101/200, a failed chunk gives failedIds, concurrency peak ≤ 3). Verify: unit tests.
- T4 `ledgerBulkChunks.js` + tests (≤500 = one call, 1,340 = 3 sequential calls, thrown chunk = failedIds, retry requests ≤500 each). Verify: unit tests.
- T5 Cost list: Fetch all switch + persistence + auto-off + max guard (AC1-4). Verify: network panel shows `page_size=all`.
- T6 Cost list: Select all N matching + cap toast (AC5-7). Verify: by hand with a filter that matches > 80 rows.
- T7 Cost list: chunked bulk + modal limit/progress (AC11). Verify: unit test of T4 + by hand on staging with > 500 rows.
- T8 Cost edit table: chunked load (T3) + "Saving x of y" (AC8-10). Verify: open 200 ids, check request count.
- T9 Invoice list: T5-T7 equivalents.
- T10 Invoice edit table: T8 equivalent.
- T11 `npm run check`, QA, PROGRESS.md update.

---

## PART B: Client Portal

### B1 Merge PDFs of selected items into one download
**Available (in `src/api/mergePdf.js`, server-built PDFs; no browser merge library is installed, only jspdf, which cannot merge existing PDFs):**
- Portal stock list: menu "Download client PDF of the selected stock" (`ClientStockReportView.jsx` ~L1072, L1477)
  → `POST /api/client/stock/merge-pdf {ids}` (MSDS left out, files in id order, headers `x-merge-*`), max 100.
- Portal, one item: `GET /api/client/stock/<id>/merge-pdf` (+ `?preview=true` JSON). It exists in the API module but is not used by any screen.
- Admin (reference): `StockMergePdfModal.jsx` → `POST /api/stock/list/merge-pdf` with `preset`, `exclude_types`,
  `attachment_ids`, `preview` (file list with untick), `download`. Staff only.
- Portal SO: per-order downloads only: attachments, CIPL files, economy invoice files, and `shipping_package` (already
  one merged PDF per SO) (`src/api/clientShippingOrders.js`). The SO list has **no row selection** and no multi-SO merge.

**Frontend-only gap found:** `handleDownloadClientPdf` sends only `pagedRows` that are ticked. In "local" mode
(`usesLocalSearchSort`, fetch_all) the selection survives local paging, so rows ticked on other pages are silently left out. Fix:
use `processedRows`, the same as `handleDownloadExcel`.

**Missing (backend):** (a) preview / untick / preset on the portal stock merge, like admin (is it accepted by
`/api/client/stock/merge-pdf`?). (b) A merge across **SOs** (documents of several SOs, and/or SO documents plus their stock item
PDFs, "Items + SO") for the logged-in client. See BR3.

ACs (B1):
- B1.1 Client PDF of selected stock includes every ticked row across local pages (max 100, existing message above).
- B1.2 (after BR3a) The portal shows the file list before download like `StockMergePdfModal`, with the portal endpoint. Component
  note: reuse `StockMergePdfModal` through an injected `fetchMerge` prop rather than a copy.
- B1.3 (after BR3b) SO list gets row checkboxes and a "Merge PDF" action calling the new endpoint. UI by ui-designer.

### B2 Invoice value per period per vessel (client dashboard, no cost/profit)
**Available:** `GET /api/client/dashboard` (`src/api/clientDashboard.js`): `cards`, `charts.primary` (unspecified
series), `charts.jobs_by_status`, `summary`, `recent`. No invoice amounts. `src/api/clientSales.js` (`/api/client/sales`)
is the admin **sales notes** CRUD (feature 002), not client invoices. The SO detail has `economy.invoices` per order
(`readEconomy`), but adding it up would need one detail request per SO, so it is not usable for a dashboard.
Admin `GET /api/ledger/dashboard/client-turnover` already gives one client's buckets **split by vessel** but includes
cost/profit/margin and is staff-only, so it must not be called from the portal.

**Missing:** a portal endpoint (BR4). Nothing to build until it exists.

Component notes (after BR4): a new card on `src/views/client/dashboard/index.jsx` that reuses
`DashboardPeriodFilter` (preset/FY/interval) and the apexcharts stacked bar pattern of `ClientTurnoverTab.jsx`. The table has
vessel rows × period columns plus a Total. Only invoiced USD is shown. It follows the portal client selection (`usePortalClient`).

ACs (B2, after BR4): rows per vessel (incl. "No vessel"), one column per bucket, totals row = response totals. No
cost/profit/margin field is ever read or shown. An empty period shows an empty state. An error shows Retry.

### B3 SO final destination in portal list/detail
**Available:** the portal SO list already has a **Destination** column, filter, Excel column and detail field
(`src/views/client/shipping-orders/index.jsx` L191, L1080-1183, L1312). They use `formatShippingOrderDestinationDisplay`
(`destination` / `destination_name` / `destination_id` + country). The client API sends `destination` and `destination_id` filters.
Admin SO has `destination_type`, `destination`, `destination_id`, `country_id` and `delivery_via_service_boat`. **No
"final destination" field exists anywhere in the frontend.** API_CONTRACT does not say which destination fields the
portal response carries.

**Missing:** what "final destination" means (Q11). If it is a new or different field (e.g. a vessel port behind a hub
destination, or a child order's destination under an MSO), the backend must add it to the portal list and detail (BR5).

ACs (B3): if Q11 = existing Destination, then T-B3 only verifies the values arrive and closes the item. Otherwise (after BR5) a
"Final destination" column, detail field and Excel column, showing "-" when empty.

### Tasks (Part B)
- TB1 Client stock merge uses all ticked rows (`processedRows`), B1.1. Verify: local mode, tick on pages 1 and 2, the request body has both.
- TB2 Network check on staging: do `GET /api/client/shipping/order` list and `?id=` carry destination fields? Record the result in API_CONTRACT. No code.
- TB3 (blocked BR3a) Portal merge preview modal.
- TB4 (blocked BR3b) SO selection + merge action (ui-designer first).
- TB5 (blocked BR4) API module `src/api/clientDashboard.js` function + normaliser test, then the dashboard card.
- TB6 (blocked Q11/BR5) Final destination column/detail/export.

### Out of scope
Stock list caps (014). Merging PDFs in the browser (needs a new dependency). Admin dashboard changes. Any portal cost or profit data.

---

## Open questions (defaults)
1. Edit table/form cap? **Default 200** (render cost of `LedgerEntryTable`). Options: 500 with in-screen paging (more work), or no cap.
2. Select-all cap? **Default `LEDGER_SELECTION_MAX = 2000`.**
3. Fetch all only with a filter, max matching records? **Default yes, `LEDGER_FETCH_ALL_MAX = 2000`.**
4. "Select all N matching" also when Fetch all is off? **Default yes** (one id request).
5. Bulk "Set same value" above 500 in sequential chunks of 500? **Default yes**, if BR1b confirms.
6. Edit table save stays sequential with progress (no parallel saves)? **Default yes.**
7. Scope: Cost DB + Invoice DB only? **Default yes.**
8. "Show only rows that need attention" filter in the edit table? **Default no** (later if asked).
9. B1: which "items"? **Default:** stock items AND SO documents ("Items + SO", feedback item 5). Ship TB1 now and send BR3.
10. B2: currency, period, date basis? **Default:** USD, invoice date, monthly buckets for the current FY with the
    `DashboardPeriodFilter` presets, cancelled and Bunker excluded (same as admin), on the portal Dashboard page.
11. B3: is "final destination" the existing SO Destination? **Default:** ask the client with a screenshot. If it is the same,
    it is already shown and TB2 confirms the data. Otherwise BR5.

## Backend requests
Copy-paste message:

> Hello backend team, for frontend feature 015 we need the following. We will not build against anything until you confirm.
>
> **BR1 (Master Ledger lists, needed for Part A)**
> a) `GET /api/ledger/cost` and `GET /api/ledger/invoice` with `page_size=all`: do they apply every list filter (`search`,
> `so_number`, `agent_id`/`client_id`, `vessel_id`, `currency_id`, `agent_paid_status`, `payment_status`, `destination`,
> `so_done_status`, `client_case_invoice_ref`, `issued_by_id`, `state`, `date_*_from/to`) and `sort_by`/`sort_order`?
> Is there a server maximum of rows, and is about 2,000 rows OK for response time?
> b) `POST /api/ledger/cost/bulk-update` and `/api/ledger/invoice/bulk-update`: what is the maximum number of `ids` per call
> (we assume 500)? Is it safe to send several calls one after another for 2,000 records?
> c) (optional) Can the lists return only ids (e.g. a `fields=id` option) so "Select all" does not download full rows?
>
> **BR3 (Client portal merged PDF)**
> a) Does `POST /api/client/stock/merge-pdf` accept `preview`, `preset`, `exclude_types` and `attachment_ids` like
> `POST /api/stock/list/merge-pdf`? If not, can it, so the client can see and untick files before download?
> b) The client wants ONE PDF for several selected items: "Items + SO". Can you add a client-portal endpoint that merges, for
> the logged-in client only, the documents of several selected shipping orders (attachments, CIPL files, shipping package; invoice
> files yes/no?) and optionally the PDFs of their stock items? Please send the path, the body (ids, options), the limit, the
> order of files, and the response headers (like `x-merge-files` / `x-merge-skipped`).
>
> **BR4 (Client portal dashboard: invoice value per period per vessel)**
> Can you add a client-portal endpoint (scoped to the logged-in client and to the selected client for multi-client users) that
> returns invoiced amounts per period per vessel, with **no cost, profit or margin**? Params like the admin dashboards
> (`date_from`, `date_to`, `interval` month/quarter/year). Rows `{vessel_id, vessel, buckets[{key, sale_usd, invoice_count}],
> sale_usd}` including a "No vessel" row, `totals` with buckets, and `undated {count, sale_usd}`. Rule: invoice date decides the period,
> cancelled and Bunker excluded, amounts in USD (or tell us if per-currency is needed). Please confirm the path and shape.
>
> **BR5 (Client portal SO "final destination")**
> Which field is the "final destination" of a shipping order? Is it the same as `destination` / `destination_id` + `country_id`
> (already in the portal list), or a different value? If it is different, please add it to `GET /api/client/shipping/order`
> (list and `?id=`) and tell us the name and the type (text or `{id, name}`, `false` when empty).

## Backend answers (received 2026-12-10)
- BR1: `GET /api/ledger/cost|invoice` `page_size=all` returns every matching row (max 5,000) with all list filters and sorting; if more match, response has `truncated: true` and `total_count` is the real number. 2,000 rows ~2.5-3 s / 3 MB. `fields=id` returns `data:[{id}]` only (fast; also with page_size=all): use for Select all. Bulk-update max 500 ids per call; send several calls one after another and STOP ON FIRST ERROR; each call is all-or-nothing, earlier batches stay saved.
- BR3a: `POST /api/client/stock/merge-pdf` accepts `preset` (`client` default, `cipl`, `all`), `exclude_types`, `attachment_ids`; preview response includes `preset` and `exclude_types`.
- BR3b: `POST /api/client/shipping/order/merge-pdf` body `ids` (SO ids) + optional `preview`, `client_id`, `download`, `preset`, `exclude_types`, `attachment_ids`; flags `include_order_files`(true) `include_cipl`(true) `include_invoices`(false) `include_package`(false) `include_items`(true). Files per order in `ids` order: attachments, CIPL, invoice files, package, then stock item PDFs. Limits 50 orders, 100 stock items, 200 MB. Preview: `included`, `skipped` (each: source, so_number, filename, document_type, reason for skipped), `orders_without_pdf`, `not_available_ids`, `file_count`, `page_count`. PDF headers: X-Merge-Files, X-Merge-Skipped, X-Merge-Orders-Without-Pdf, X-Merge-Not-Available. Keep include_invoices false until client decides.
- BR4: `GET /api/client/dashboard/vessel-invoices` params date_from, date_to, interval (month|quarter|year|total), optional client_id. rows `{vessel_id, vessel, sale_usd, invoice_count, buckets[{key,sale_usd,invoice_count}]}` ("No vessel" last); `totals {sale_usd, invoice_count, buckets}`; `undated {count, sale_usd}`; USD only; invoice date decides period; cancelled + Bunker excluded; quarters/year follow FY starting 1 March.
- BR5: no separate final-destination field on an SO; use `destination` and `country_id`. Backend is checking with the client. => TB6 = nothing to build unless client says otherwise.
