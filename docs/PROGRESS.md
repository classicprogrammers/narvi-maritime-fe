# Progress

The handoff file. The orchestrator rewrites it after every phase. After `/clear` or a crash, run `/resume`.

## Current feature
004-ledger-dashboards: Master Ledger dashboards (frontend only + a backend request message). Financial year starts 01 March (FY 2024/25 = 01 Mar 2024 to end Feb 2025). Dashboards: (1) CASH outstanding to Agents + Clients; (2) CLIENT STAT turnover/profit/margin per client; (3) DESTINATIONS (agents who sent an invoice); (4) TURNOVER GRAPH sum of Actual Sale / Cost / Profit; (5) TO SINGAPORE and TO GREECE per month per FY (2024/25, 2025/26, 2026/27), sum of Actual Sales (Singapore = Martin, Alexandra, Bali; Greece = Igor, Tasos, Amanta); (6) client turnover with vessel breakdown. All except 1 and 5 filterable by year or selected period. More dashboards to come.

## Phase
Implemented T1-T12; verifier PASS (docs/qa/004-ledger-dashboards-review.md), findings 1-5,8,11 fixed; npm run check exit 0. WAITING AT CP4. T13 done (backend answers applied); T14 docs after CP4.

## Side task: Invoice DB totals (done, uncommitted)
Client asked for "Totals for all matching records" on Master Ledger InvoiceDB like CostDB. Backend confirmed `POST /api/ledger/invoice/summary` (see API_CONTRACT). Added `getLedgerInvoiceSummary`/`buildInvoiceSummaryBody` (src/api/ledgerInvoice.js + tests), `InvoiceSelectionSummary.jsx`, wired in invoice/index.jsx. Not yet checked in the browser against the live backend.

## Branch
`staging` (no feature branch: CLAUDE.md hard rule + user preference; user confirmed). No commits unless user asks.

## Decisions (from user)
- One new "Dashboards" page under Master Ledger, tab per dashboard.
- Actual Sale = sales invoice USD amount, Actual Cost = cost ledger USD cost, Profit = Sale - Cost, Margin = Profit / Sale. Backend computes.
- Singapore/Greece grouping rule: backend decides; frontend only shows the two series. Ask backend which field (agent vs issuer).
- Chart lib: apexcharts + react-apexcharts already installed (no new deps).
- No dashboard endpoints exist in src/config/api.js: frontend must not invent them. Deliverable includes a backend request message; frontend uses the proposed contract only after user approves it (CP1/CP2).

## Tasks
T1-T12 done (T6,T8-T12 browser-unverified, no backend). T13 done (undated note, available_fy, destinations sale/profit/margin, 400 message). T14 check passed; /update-docs pending.

## QA / review
(none yet)

## Blockers / open questions
- Backend contract for dashboard endpoints does not exist yet.

## Next action
Architect writes docs/specs/004-ledger-dashboards.md incl. proposed backend contract. Stop at CP1.

## Active feature 005 (runs in parallel with 004 above; 004 notes untouched)
005-tariff-last-updated: Agent + Client tariffs, VIEW mode. Add a "Last Updated" column and a stale-rate warning ("Rates in this tariff seem to be old, please check") when a rate is older than 12 months, for ALL charge types. Backend (confirmed) returns `last_update` per row on GET /api/agent/rate/tariff and GET /api/client/rate/tariff: "YYYY-MM-DD" or `false` (unknown -> show "—", never old). Changes only when rate, sales rate, calculation or currency change. No sort/filter/hide changes. Threshold = one constant in src/utils; pure age helper + unit tests. Frontend only, no new endpoints.
- Specs: docs/specs/005-tariff-last-updated.md (main, wins on conflict) and docs/specs/005-tariff-last-updated-ui.md.
- Branch: `staging` (no feature branch, user confirmed). No commits unless user asks.
- Decisions: 12 months for all charge types (user decision); warning, not hiding.
- Decision (user): the warning must cover ALL matching rates, not just the loaded page. Chosen approach: backend adds a whole-filtered-set value to the list response (e.g. `oldest_last_update`). Per-row Old badge/column still use loaded rows. Specs 005 (both files) still say "page-scoped" and must be revised once the backend names the field.
- Backend confirmed: `oldest_last_update` ("YYYY-MM-DD" or false) in list meta beside `total_count`, over ALL matching rows, same on any page / fetch_all. Rows without date ignored. Server restart needed.
- Specs revised (T1-T8): banner driven by `meta.oldestLastUpdate` via `isRateOld`; column + Old badge per loaded row; TariffTable `renderCell`; new TariffLastUpdated.jsx + TariffStaleBanner.jsx.
- CP1 APPROVED by user (defaults accepted: future dates ok, "—" vs "-" accepted, exports unchanged, keep last banner value while paging).
- CP2 APPROVED by user (plan T1-T8 from the main spec, branch `staging`).
- Phase: CODING. Tasks done: T1 (src/utils/tariffRateAge.js, lint ok), T2 (src/utils/tariffRateAge.test.js), T3 (TariffTable column.renderCell, lint ok), T4 (TariffLastUpdated.jsx, lint ok), T5 (TariffStaleBanner.jsx, lint ok), T6 (agent-tariffs.jsx wired, browser-unverified), T7 (client-tariffs.jsx wired, browser-unverified). CP1 decision: banner gate is `meta.totalCount > 0` only (stays visible while paging), applied in both screens.
- QA phase (qa-tester): unit tests 18/18 pass; code inspection OK for column placement, exports untouched, single `12` constant, gate `meta.totalCount > 0`. Browser ACs UNVERIFIED: app requires login and no test credentials are available (not faked); see docs/qa/005-tariff-last-updated-qa.md. Note: banner has a second line (spec section says single line) - decide at CP4.
- Verifier loop 1 fixes done: banner reduced to single line (main spec governs), minW removed, default export added to TariffLastUpdated, date pattern tightened, test gaps filled. Next: re-verify.
- T8 done: `npm run check` exit 0 (68 suites pass, build compiled). Verifier re-verify: PASS (docs/qa/005-tariff-last-updated-review.md). Browser ACs still UNVERIFIED (no login/test credentials).
- Phase: WAITING AT CP4.
- Next action: user approves CP4 (ideally after a browser walk with a login), then prepare PR into `staging` (no push without explicit OK) and run /update-docs.

## Feature 006-soa (client answer received)
Master Ledger > SOA (`/admin/ledger/soa`). Built from GET /api/ledger/invoice (no new endpoint): SOA date (as-at, invoices dated <= date) + optional client, then one currency; rows = non-cancelled invoices with balance > 0; columns Client, Currency, Date Invoice, Invoice Number, Customer Billing Ref (client_case_invoice_ref), Vessel, Date Due, Invoice Amount (currency_amount), Account Balance (invoice_balance), Grand Total. PDF (letterhead + bank details) and Excel export. Files: src/utils/soaReport.js(+test), src/views/admin/ledger/soa/{index.jsx,soaExport.js}. Unit tests pass, build ok; browser unverified (needs login). Open for client: balance is the current balance, not historic as-at; bank details/account no. are USD-specific constants in soaReport.js.

## Active feature 007-ledger-table-edit (client request; earlier notes untouched)
Master Ledger > Cost DB and Invoice DB: when editing, the user chooses Table view or Form view (like Items). Table view = one editable row per selected record, saved with the existing update endpoints (/api/ledger/cost/update, /api/ledger/invoice/update). No new endpoints. Reuse LedgerEntryTable, CostEntryTableView, InvoiceTableView. Cost DB table also shows the agent invoice file (LedgerCostFileCell, already built, uncommitted). Frontend only; backend needs go in a message.
- Branch: `staging` (user confirmed: CLAUDE.md rule, no feature branch). Working tree has other UNCOMMITTED work (Shipping docs + UI fixes, SOA paid check, Cost DB Invoice File column); user chose to leave it uncommitted. No commits unless user asks.
- Spec: docs/specs/007-ledger-table-edit.md (T1-T15). CP1 APPROVED by user with defaults: 50-row limit; buttons "Edit selected" + "Set same value"; default view Form; NO drafts for failed saves (first version); one "Save changes" only; Prev/Next in form view; Invoice duplicates left to server; SO Number and Invoice Number NOT editable in table (first version). Create table views stay off (isTableView=false) and out of scope.
- UI spec: docs/specs/007-ledger-table-edit-ui.md. Main spec updated to match CP1 answers (T14 dropped, SO/Invoice Number read-only).
- CP2 APPROVED by user (plan T1-T13 + T15, T14 dropped, branch staging).
- Phase: CODING. Batch 1 DONE (T1 ledgerEditNav, T2+T3 ledgerEditRows, T4 mapWithConcurrency, T5 edit columns; 57 tests pass, lint ok). Batch 2 DONE (T6 LedgerEntryTable edit mode: props mode,statusBadges,pendingCount,saveLabel,renderActions,isRowDisabled; derived cols read-only; no Retry slot -> use renderActions. T7 LedgerEditViewToggle props view,onChange,isDisabled. T8 RoeCell/DueCell exported from CostEntryTableView + InvoiceTableView with previewEnabled). Cost batch DONE (T9 CostEditTablePage.jsx + route /ledger/cost/edit, T10 cost/index.jsx buttons, T11 CostFormPage toggle + Record i of n). AC13 other-agent check NOT built (Invoice Number read-only in table, cannot trigger). Browser-unverified. Invoice batch DONE (T12 InvoiceEditTablePage.jsx + route /ledger/invoice/edit, T13 invoice/index.jsx + InvoiceFormPage.jsx). Backend confirmed invoice_file in Cost columns; withCostFileColumn fallback REMOVED (COST_FILE_COLUMN now in COST_COLUMNS). Backend ids= batch filter NOT working yet (returns all records) -> keep per-row loads. Checks: 73 suites/616 tests pass; feature files lint-clean; npm run check FAILS on pre-existing errors only (129 lint errors in StockForm/NewStockItem unchanged by us; build fails on Stocks.jsx/stockReportPdf.js/stockCreatePayload.js no-undef). Browser (read-only): Cost + Invoice edit tables load, toggle works; saves/uploads NOT exercised (writes staging). Verifier PASS (docs/qa/007-ledger-table-edit-review.md); findings 2,3,4 + id 0 fixed (loop 1). Phase: WAITING AT CP4.
- Client answers received: CI/PL Manual tab = YES; Invoice Issued by = selected from a list. Invoice-files-to-SO/portal question still unanswered. Need backend input before building both (no issuer field exists in invoice data).
- Util API notes: ledgerEditRows exports EDIT_ROW_STATUS (no_changes, edited, saving, saved, missing, duplicate, check_invoice, error, cancelled, load_error), recordToEditRow, isRowDirty, patchEditRow, rowsToSave, buildRowUpdate (validate separately), applySavedRecord, saveSummary, shouldPreviewAuto, otherAgentKey/otherAgentCheckNeeded/markOtherAgentWarning. ledgerEditNav: parseEditIds, buildLedgerEditPath, read/writeLedgerEditView, validateEditSelection (null when ok).
- Side note: backend asked to add `invoice_file` to GET /api/ledger/cost `columns`; then remove withCostFileColumn fallback (ledgerColumns.js) and re-test.

## Previous features (archived summary)
- 001-drafts: frontend draft-on-failure; T1-T16 done (docs/specs/001-drafts.md).
- 002-sales-notes: Sales Notes + follow-up filters; verified PASS by verifier, browser flows unverified (docs/specs/002-sales-notes.md).
- 003-rate-list-location-filters: Rate List cascading filters via POST /api/rate/list/options (docs/specs/003-rate-list-location-filters.md).

- 007 follow-ups done: ids batch loading in Cost/Invoice edit tables (fallback per row), Invoice number duplicate warning on blur (POST /api/ledger/invoice/check-number), API_CONTRACT updated. Verified read-only against local backend: ids filter, check-number, Record not found row, blur warning. 73 suites/623 tests pass. Not exercised: real saves/uploads. Pending: backend answers for Issued by (issued_by_id + list) and CI/PL Manual tab; client answers for SOA and invoice-file sync. Nothing committed.

## Active feature 008-invoice-issued-by (client request; 007 notes above untouched)
Invoice DB: new "Issued by" dropdown (client: selected from a list). Backend (confirmed, live locally): POST /api/ledger/invoice/issuers {q?} -> {id,name}; issued_by_id REQUIRED on create, sent on update, cannot be cleared; rows return issued_by_id + issued_by; list `columns` includes it; filter ?issued_by_id=. Scope: Invoice form create+edit, list column + filter, InvoiceEditTablePage select. Bulk modal/SOA untouched.
- Branch: `staging` (user confirmed). Other work stays UNCOMMITTED; no commits unless user asks.
- Phase: SPEC (architect). Next: stop at CP1.

## Active feature 009-cipl-manual-tab (runs in parallel with 008; user asked to finish all remaining points)
CI/PL: 4th "Manual" tab so a CI/PL can be issued without an SI No; user picks stock items or adds free-text lines. Client said YES. Backend (confirmed, live locally): POST /api/cipl/form/create with form_type:"manual"; every response has form_type, cipl_number, vessel_id; lists/latest take form_type:"manual" (omitted = Simple only, "all" = both); job_no and vessel_id typed by user on manual forms; lines in stock_list on update/archive: {stock_list_id} add stock item, {description,hs_code,quantity,unit_price,box,weight} add free-text line, {id,...} edit, {id,delete:true} remove; free-text lines return hs_code, quantity, unit_price; line value = quantity x unit_price; update/archive/delete work as other forms.
- Branch: `staging`. Other work stays UNCOMMITTED. Phase: SPEC (architect). Next: CP1 for 008 and 009 together.
- Not buildable yet (waiting on client): SOA Date Paid question; invoice-file sync to SO/portal question.

- Backend answered 008 + 009 questions; recorded at the end of docs/specs/008-invoice-issued-by.md and docs/specs/009-cipl-manual-tab.md. Waiting at CP1 for BOTH specs (user has not approved yet). Also open: user decision to fix 2 medium verifier bugs (cancelled cost view "[object Object]" for file column in ledgerViewValue; invoice duplicate warning not cleared on id change) and what to do about the check gate (old lint errors in StockForm/NewStockItem). Nothing committed.

- CP1 APPROVED by user for BOTH 008 and 009 (specs incl. backend answers). User also asked to fix the 2 medium verifier bugs (done by a developer, see below). Phase: PLAN. Next: CP2 for 008 (T1-T10) and 009 (T1-T14), build 008 first. Commits still on hold (user answered neither commit grouping nor check-gate question yet).

- CP2 APPROVED by user for BOTH 008 (T1-T10) and 009 (T1-T14); 008 built first, then 009. 2 medium 007 bugs FIXED (ledgerViewValue file case + test; InvoiceFormPage warning reset on id change); 73 suites/623 tests pass. Phase: CODING 008 batch 1 (T1 API+config, T2-T4 ledgerInvoiceUtils, T5 ledgerColumns, T6 hook) started. Then batch 2 (T7 InvoiceFormPage, T8 InvoiceEditTablePage, T9 invoice/index.jsx), T10.

- 008 batch 1 DONE: T1 getLedgerInvoiceIssuers/issued_by_id filter/columns (67 api tests pass), T2-T4 ledgerInvoiceUtils (issued_by_id/issued_by in form, create always sends, update only when changed+non-empty, validateInvoiceForm(form, original)), T5 columns (issued_by list col, issued_by_id issuer edit col), T6 hook useLedgerIssuerOptions {options,isLoading,error,onSearchChange,pin,retry}. One 007 test (ledgerEditRows.test.js adapter.validate one-arg) fails until T8 passes baseline. Batch 2 (T7 InvoiceFormPage, T8 InvoiceEditTablePage + that test, T9 invoice/index.jsx) started.

- 008 batch 2 DONE (T7 InvoiceFormPage Issued By dropdown, T8 InvoiceEditTablePage issuer cell + validate(values, baseline), T9 invoice/index.jsx server columns + Issued By col + filter) and T10 API_CONTRACT updated. 73 suites/636 tests pass; 008 files lint clean. Browser read-only (logged-in Chrome): list shows Issued By column after Invoice Number, New Invoice shows required Issued By dropdown listing issuers. Not exercised: real create/save with an issuer (writes staging). Verifier running -> docs/qa/008-invoice-issued-by-review.md. Then CP4 for 008, then 009 build.

- 009 batch 1 DONE: T1 cipl.js form_type passthrough (75 api tests), T2-T5 src/utils/ciPlManual.js (20 tests: parse, payload builders, readManualTotals, buildManualPdfRows 7 cols, buildManualPackedPayload separate call), T6 CiPlManualHeaderFields.jsx (display=contents rows CI/PL NO, JOB NO, VESSEL; mount inside orange header Grid), T7 CiPlManualStockPicker.jsx (props isOpen,onClose,onAdd(ids),existingStockListIds,isBusy,vesselId). Unconfirmed assumption: stock-line response field names (stock_list_id, stock_item_id, hs_code, quantity, unit_price, value_in_usd, box, weight, description) and whether Manual packed save wants total_packed_quantity/weight; check on a live manual form. Batch 2 (T8 CiPlManualLines, T9-T12 CiPlDetail wiring/reset/PDF/archived detail, T13 archived list filter) started.

- 008 verifier PASS (docs/qa/008-invoice-issued-by-review.md): 75 suites/664 tests, build ok, no blockers; low findings 1-5,7 being fixed (loop 1). Manual 009: T8 CiPlManualLines + T13 archived list done; T9-T12 CiPlDetail wiring running.

- 009 batch 2 DONE: T8 CiPlManualLines, T9-T12 CiPlDetail.jsx (tab index 3, resolveFormApis manual branch, header, handleManualSaveLines, renderManualFooter, packed via buildManualPackedPayload separate call, Reset/Archive guard, manual PDF, archived manual layout), T13 archived list Type filter. 589+ tests pass; 0 lint errors in CiPlDetail (24 warnings, pre-existing kinds). NOT browser-tested: opening the Manual tab may create a draft on the backend (writes) so waits for user OK. Unconfirmed: stock-line response field names and whether packed save wants total_packed_quantity/weight. Verifier running -> docs/qa/009-cipl-manual-tab-review.md.

- COMMITTED on staging (not pushed): 9ac4c74 Shipping docs, 7aac6f8 ledger (007 table edit + cost file column + dup check + ids + 008 Issued By), f4bb855 docs, a3208a6 SOA paid check, cb3f69a CI/PL Manual tab. SOA bug CLOSED by client (data entry; Client Amount Paid must be filled). 009 verifier FAIL (docs/qa/009-cipl-manual-tab-review.md): HIGH packed override lost after line save, MEDIUM lines locked by parent loading flag, MEDIUM Simple data on Manual tab when no latest, lows. Fix loop 1 running (uncommitted). Open: client answer on invoice files -> SO/portal; user staging tests (Shipping docs upload, cost file upload, table save, issuer create, manual CI/PL).

## 010 invoice files: upload once in Master Ledger (client decided)
Client: invoice files are uploaded only in the ML Invoice DB and appear automatically in the SO and the client portal. No review step (visible as soon as the invoice is active). Old invoice files uploaded on the SO stay where they are (no migration). Backend confirmed: staff SO detail and portal detail return `economy` (portal without amounts); portal download = `/api/client/shipping/order/{id}/economy/{file_id}/download` via the file's `download_url`; cancelled invoices never returned.
- Frontend done (uncommitted): SO file dropdown hides "Invoice" + hint (DocumentTypeSelect `excludeTypes`, `selectableDocumentTypes`); portal uses `downloadClientShippingOrderEconomyFileApi`. Tests pass, browser-unverified. Open: user staging check, then client check.

## 011 client points batch (agent on SO, booked cost, dashboards, pending paid date)
Client message points, all frontend done on `staging`; backend confirmed every contract (see docs/API_CONTRACT.md). Browser-unverified (no login/test account; qa report docs/qa/011-client-points-qa.md). Verifier findings fixed (docs/qa/011-client-points-review.md).
- Point 2: SO Agent field (agent_id, options from POST /api/ledger/agent/options) in SO form, detail, list column + Excel, list filter incl. empty/not_empty; Cost form pre-fills agent from the SO and warns on mismatch; Cost list "SO Agent" column; SO detail "Booked cost (Master Ledger)" (staff only).
- Point 3: Agents tab (T/O = cost USD, replaces Destinations tab), SO Destinations and SO Origins tabs (SO count + weight kg; origin = stock item origin country; no interval picker).
- Point 4: agent_paid_pending flag: "Pending approval" tick next to Date Agent Paid, blue date badge, bulk edit field. Table edit view: typing a paid date there marks it processed (sends false); it cannot set pending.
- Waiting: backend upgrades narvi_ledger before staging tests. Client question on statistics (cost vs sale dated differently) answered; a "By Shipping Order" view needs the client's choice of date + backend basis=so.
- npm run check passes (82 suites). Old lint errors no longer block it.
- 010 T1+T2 DONE (uncommitted): src/utils/ledgerDashboardTeams.js(+test), ledgerDashboard.js normaliser (+3 tests). Lint clean, test:ci 83 suites pass. Deviation: absent backend fields are omitted (not []/null) so old tests pass; T3/T4 must check presence of data.teams / data.undated. Field names `// PROPOSED` (unconfirmed). Phase: BLOCKED on backend (T0 message BR1-BR8 must be sent by user; T3-T5 gated on BR2). Next action: record backend answers in spec, then T3-T4, QA, verifier, CP4.
- 010 backend reply received: BR2 + BR8 confirmed (also excludes Bunker invoices); BR1,3-7 unanswered. Gate for T3-T5 open; fields stay PROPOSED with fallbacks. Phase: CODING T3+T4 (developer).
- 010 T3+T4 DONE (RegionSalesTab.jsx: caption, Team Singapore/Greece titles + member lines, unassigned/undated notes with fallbacks; lint ok, 43 tests pass, browser-unverified). Follow-up backend message (BR1,3-7) drafted for user. Phase: QA (qa-tester), then verifier.
- 010 QA PASS automated (lint, test:ci 83 suites/736, build ok); evidence docs/qa/010-team-dashboard-pic-qa.md; browser ACs + AC4/AC5 UNVERIFIED (no login). Phase: verifier.
- 010 backend round 2 received: BR1,3-7 all answered, field names confirmed (see spec). TODO after verifier: developer removes // PROPOSED markers, uses response teams as source (constants only fallback), checks normaliser vs confirmed shapes (other_pics per FY, breakdown per month), update tests, then re-QA/verify, CP4.
- 010 developer pass DONE: PROPOSED markers removed, normaliser aligned (teams pic_ids, other_pics per FY merged, FY totals breakdown), response teams = source of member lines (constants fallback); lint ok, test:ci 83 suites/741 pass. Browser-unverified. Phase: verifier (first run in progress, re-verify on updated diff next), then CP4.
- 010 re-verify PASS (docs/qa/010-team-dashboard-pic-review.md); earlier low findings moot. Phase: WAITING AT CP4. T5 (AC4/AC5, browser) UNVERIFIED needs staging login; T6 docs via /update-docs after approval.
- 010 CP4 APPROVED by user (010 files only; sign-in change src/views/auth/signIn/index.jsx is out of scope, left alone). Next: /update-docs (T6); PR prep into staging only, no push without explicit OK.
- 010 T6 docs done (API_CONTRACT region-sales section, 004 D5 cross-ref, DECISIONS). Phase: DONE pending PR prep; no push without OK.
- 010 T6 docs done (API_CONTRACT region-sales section, 004 D5 cross-ref, DECISIONS). Phase: DONE pending PR prep; no push without OK.
- 010 verifier low findings fixed (empty team pic_names no longer falls back to constants -> 'no PIC assigned'; 004 Region sales cross-ref). Uncommitted; tests 48 pass in feature suites.
- Backend confirmed upgrade + restart DONE on staging (2026-12-08): Agents/SO Destinations/SO Origins dashboards, basis/so_date, so_agent, agent_paid_pending, region-sales (teams, other_pics, undated, unassigned_breakdown). No data step; PIC names not matching team names (e.g. "Alexandra K.") appear in other_pics until team set on Person Incharge record. Next: live-data check on staging (login needed), incl. 010 AC4/AC5; then PR/merge to main (CP5).

- 012b table-view fixes (uncommitted): Cost/Invoice edit-table headings now use the form-view labels (src/utils/ledgerColumns.js); Cost table has the "Pending approval" tick under Date Agent Paid (CostEditTablePage.jsx; clearing the date clears the tick). Lint ok, ledger tests pass, browser-unverified (no login). Spec 012 still waiting at CP1.

## Active feature 012-dashboard-matched-cost-profit
Spec: docs/specs/012-dashboard-matched-cost-profit.md (T1-T8). Branch: `staging` (no feature branch). CP1 APPROVED by user: all recommended (Q1 show matched metrics under By Shipping Order, hide under Invoice dates; Q2 Agents keeps cost, hides sale/profit/margin; Q3 default Count by unchanged; Q4 hint shown; Q5 hide Client Stats metric switch; Q6 tell client). Phase: CP2 approved, implemented, QA+verifier PASS. Step 2 (By Shipping Order tab) not started; backend message held until client answers the SO date question.
- 012 T1-T8 DONE (uncommitted): ledgerDashboardMetrics util, undated note includeCost, Turnover/Client Stats/Client Turnover/Agents tabs, hint under filter card (index.jsx). npm run check exit 0. Browser-unverified (no login). Phase: QA + verifier, then commit (user: commit once both pass). Step 2 (By Shipping Order tab) not started.

## Active feature 013-so-case-done-dashboard
Spec: docs/specs/013-so-case-done-dashboard.md (T1-T10). Backend CONFIRMED GET /api/ledger/dashboard/so-done (contract in spec). Branch `staging`. CP1 APPROVED by user: all recommended (Q1-Q9). Phase: WAITING AT CP2. Also: cancelled stock items now left out of forms by backend (no frontend work). SOA Reset/persist already live.
- 013 T1-T10 DONE (uncommitted): so-done endpoint config+contract, src/utils/ledgerSoDone.js, API functions, registry+client filter, SoDoneTab.jsx (SO/Client/Period). npm run check exit 0 (86 suites). Browser-unverified. Phase: QA + verifier, then CP4. margin ratio vs percent unconfirmed (R3).
- 013 amendment (uncommitted on top of e671eb3): Client/Period views use server group_by (backend confirmed; margin is a ratio, stable paging); fetch-all code removed; blank Client select fixed. npm run check exit 0 (793 tests); verifier PASS (loop 2). Browser-unverified (no login). QA report rows AC7-AC9 describe the old fetch-all design.

## Active feature 014-stock-multi-vessel-select
Stocklist View/Edit: select items across different vessel searches, then VIEW SELECTED shows all of them and they can be edited before an SO/SI is submitted (client sheet "New Features" line 67; Igor Narvi confirmed). Steps: 1 select items in 1st vessel search; 2 add search for a new vessel and select more (earlier picks persist); 3 VIEW SELECTED lists all picked items from all vessels; 4 edit them.
- Branch: `staging` (user confirmed: CLAUDE.md rule, no feature branch). Tree was clean at start. No commits unless user asks.
- Finding: Stocks.jsx `selectedRows` is already a Set of ids kept across searches, but View Selected / edit / export filter only the currently loaded `stockList`, so earlier picks vanish. No ids filter for the stock list is documented in API_CONTRACT.
- Decisions (user): data source = ask backend for an `ids` filter on the stock list (like Ledger lists), no invented endpoint; selection survives navigation (Back after edit) but clears on reload; scope = ALL stock list tabs (View/Edit, By Client, By Vessel).
- Phase: SPEC (architect). Next: CP1.
- 014 spec written: docs/specs/014-stock-multi-vessel-select.md (17 ACs, backend message BR1-BR6, tasks T0-T12). Findings: no live "By Vessel" tab (disabled code); tabs = Stock View/Edit, StockDB Main, Stocklist view for clients. Phase: WAITING AT CP1 (8 open questions with defaults). User must send backend message T0.
- 014 CP1 APPROVED by user: all 8 recommended defaults (see spec Open questions). Phase: PLAN, waiting at CP2 (T1-T12 from spec; T0 backend message is the user's; T10 blocked until backend answers). Branch `staging`.
- 014 CP2 APPROVED by user (T1-T12 from spec, branch staging). Phase: CODING. Batch 1: T1-T6 (utils, store, loader, api ids param, logout clear); then T7-T9 (tab 0), T11 (tab 1), T12. T10 waits for backend.
- 014 batch 1 DONE (T1-T6): stockSelection.js, stockSelectionStore.js, stockSelectionLoad.js (+tests), api/stock.js ids param (gate STOCK_LIST_IDS_FILTER_ENABLED=false), logoutUser clears selection. 4 suites/35 tests pass (re-run by orchestrator). Phase: CODING batch 2 (T7-T9 Stocks.jsx tab 0), then T11 tab 1, T12.
- 014 batch 2 DONE (T7-T9 tab 0 in Stocks.jsx, both variants): store persistence, View Selected across searches (snapshots + warning while gate off; gate-on path unrun), alerts with Remove, actions use resolved items, Edit Selected cap 100. Lint 58 errors before and after (same set), 737 tests pass, build compiled. Browser-unverified (no login). Next: T11 tab 1, then T12 QA + verifier.
- 014 batch 3 DONE (T11 tab 1 "view for clients": own store scope, View Selected/Show All, alerts, actions + Selected totals use resolved items). Lint 58 errors same set, 737 tests pass, build ok. Known deviation: tab 1 rows with only stock_item_id (no id) cannot be ticked. Browser-unverified. Phase: QA (qa-tester) then verifier; T10 waits for backend.

- 014 QA done (docs/qa/014-stock-multi-vessel-select-qa.md): 90 suites/834 tests pass, build ok, Stocks.jsx lint 58 errors same as HEAD. BUG (medium): tab 1 rows with only stock_item_id (no id) cannot be ticked (regression). Residual risks: AC5 (Back from edit may end View Selected via filter-restore), AC14 (debounce key omits SO/SI/DI/PO filters). Phase: fix loop 1 (developer), then verifier.
- 014 fix loop 1 DONE: tab 1 stock_item_id-only rows tickable (getStockRowKey, prefixed string keys never sent in ids; also stockListMemoRows.jsx), link-search filter now ends View Selected; AC5 traced OK. 90 suites/837 tests, build ok, Stocks.jsx lint 58 errors same as HEAD. docs/specs/015-client-portal-and-edit-limit.md is untracked and NOT ours. Phase: verifier.
- 014 verifier loop 1 FAIL (docs/qa/014-stock-multi-vessel-select-review.md): (1) medium: every tick re-renders all rows in tab 0 (shippingOrdersFromStock depends on stockViewSelectedItems even when View Selected off); (2) low: "Remove these from selection" uses item.id, misses stock_item_id keys; (3) low: requestStockListRefresh ends View Selected in both tabs. 014 tests 44 pass. One unrelated failure src/utils/ledgerBulkChunks.test.js (other untracked ledger work, not 014; npm run check fails until fixed). Phase: fix loop 2 (last allowed before CP3).
- 014 fix loop 2 DONE (perf: stockViewViewItems/clientViewViewItems null when View Selected off; Remove buttons use getStockRowKey; requestStockListRefresh ends View Selected for active tab only). 144 tests in stockSelection+api pass, build ok, Stocks.jsx lint 58 errors. Phase: re-verify (verifier), then CP4.
- 014 verifier re-verify PASS (docs/qa/014-stock-multi-vessel-select-review.md): no remaining findings; 014 tests 44 pass; Stocks.jsx lint 58 errors same as HEAD. Browser ACs 1-6, 8, 9, 12-15 UNVERIFIED (no login); AC11 untestable until backend ids filter is on (T10, T0 backend message not yet sent by user). Unrelated: src/utils/ledgerBulkChunks.test.js failing (other work) breaks npm run check. Phase: WAITING AT CP4. Nothing committed.
- 014 CP4 APPROVED by user. /update-docs done: ARCHITECTURE.md "Stock list selection across searches", DECISIONS.md entry; API_CONTRACT.md deliberately NOT changed (ids filter PROPOSED). Phase: DONE pending commit (user's call) + T10/T0 backend. The same doc files also hold feature 015's uncommitted edits (parallel work), so a 014 commit needs partial staging of docs. No push.
