# API Contract (frontend view of the backend)

The backend is a black box. This file records what the frontend actually uses. Agents must not use anything not listed here
or in `src/config/api.js` / `src/api/*` without asking. Update via `/update-docs`.

- Base URL: `REACT_APP_BACKEND_URL` or `REACT_APP_API_BASE_URL`
- Client: `src/api/axios.js` (JSON, 60s timeout, repeated-key array params)
- Endpoint map: `src/config/api.js` (`API_CONFIG.ENDPOINTS`), e.g. `/api/login`, `/api/customers`, `/api/countries`
- Resource modules: `src/api/*.js` (stock, cipl, shippingInstructions, shippingOrders, ledger*, rate, vessels, warehouses, ...)

## Per-resource notes
<!-- One section per resource: endpoint, method, request fields, response shape, enums, known quirks. -->
_TODO (Phase 0): fill from `src/api/*` and the payload builders in `src/utils/*Payload.js`._

### CIPL simple form: item currency conversion (`src/api/cipl.js`)
- `stock_list[]` items carry `source_currency_id` ({id,name,symbol}|null), `needs_conversion`, `roe` (number|false), `roe_date`,
  `roe_manual`, `entries[].source_value`. ROE = form-currency units per 1 item-currency unit; `value_in_usd` = `source_value` x `roe`,
  always in the form's `currency_id` despite the name.
- `POST /api/cipl/form/update` per line (only changed keys): `source_currency_id`, `roe` (>0 manual, `null` = automatic),
  `entries[].source_value` (instead of `value_in_usd` when `needs_conversion`). No rate -> `{status:"error", message}`, nothing saved.
- `POST /api/cipl/form/convert` `{id}` -> updated `form` (refreshes non-manual ROEs).
- `POST /api/currency/roe` `{from_currency_id, to_currency_id, date}` -> `{roe|null, roe_date}` (preview only).
- Per-unit CIPL and invoice/manifest forms do not support this yet.

### CIPL Manual form (feature 009, `src/api/cipl.js`, `src/utils/ciPlManual.js`)
- `form_type` on `POST /api/cipl/form` (list, `latest_only`, archived): omitted = Simple only, `"manual"` = Manual only, `"all"` = both. Required on `POST /api/cipl/form/create` for a Manual draft (`{form_type:"manual"}`). Load by `id` (`POST /api/cipl/form {id}`) returns any type without `form_type`. Every form response has `form_type`, `cipl_number` (read-only) and `vessel_id` (`{id, name}` or `null`; send only the id when saving).
- Manual header: same fields as Simple plus `job_no` (typed) and `vessel_id`; no SI/SIC/DI numbers, no ship-by, `agent_cnee_id` not required.
- `stock_list[]` on `POST /api/cipl/form/update` and archive, Manual line shapes: `{stock_list_id}` adds a stock item (`id` of the stock list record); `{description, hs_code, quantity, unit_price, box, weight}` adds a free-text line; `{id, ...changed fields}` edits (never send `stock_list_id` with `id`); `{id, delete:true}` removes. Line value = `quantity` x `unit_price`.
- Totals come from the backend (`total_box`, `total_weight`, `total_value_in_usd`, `totals`, `packed_as {boxes, kg}`); values are strings like "125.00", zero comes back as `false`.
- Rule: on Manual forms every update that sends `stock_list` resets `packed_as` and the packed totals to the line sums. Packed edits (`total_packed_quantity`, `total_packed_weight`, `packed_as`) must go in a SEPARATE update without `stock_list`, sent after the line save (the screen keeps the typed override and re-sends it after each line save).

### Agent / client tariffs: rate age (`src/api/rate.js`)
- `GET /api/agent/rate/tariff` and `GET /api/client/rate/tariff` (read by `agent-tariffs.jsx` / `client-tariffs.jsx` as `result.data`, `result.total_count`, `result.total_pages`):
  - each row has `last_update`: `"YYYY-MM-DD"`, or `false` when unknown (some older rates have no date). `false` is "unknown", never "old".
  - the list response has `oldest_last_update`: the oldest `last_update` across ALL rows matching the current filters/search/active, same on any page and with or without `fetch_all`; `false` if no matching row has a date.
  - per the backend team, `last_update` changes only when a rate, sales rate, calculation or currency changes (not remarks, status or sort order).
- The frontend decides "old" (more than 12 months, all charge types) in `src/utils/tariffRateAge.js`; the backend sends dates only.

### Ledger lists: ids filter and invoice number check (`src/api/ledgerCost.js`, `src/api/ledgerInvoice.js`)
- `GET /api/ledger/cost?ids=1,2,3` and `GET /api/ledger/invoice?ids=1,2,3` return only those records (same shape as the normal list: `data[]`, `total_count`; works with `page`/`page_size`). Unknown ids give an empty list; bad ids give 400 "ids must be a comma separated list of numbers.". The frontend sends `params.ids` (array or comma string) as comma-separated `ids`; the table edit pages load the selected records in requests of at most 100 ids (`page_size` = ids in the request, up to 3 requests at once) and fall back to per-row `id=` loading only for a chunk that fails.
- CONFIRMED (backend answer BR1, feature 015): `GET /api/ledger/cost` / `GET /api/ledger/invoice` with `page_size=all` returns every matching row, at most 5,000, with all list filters and sort applied. When more rows match, the response has `truncated: true` and `total_count` is the real total. About 2,000 rows take 2.5-3 s and about 3 MB. `fields=id` returns `data: [{id}]` only, also with `page_size=all`; "Select all N matching" uses it with `state=active`. Cost DB and Invoice DB "Fetch all" use `page_size=all`. Bulk update accepts at most 500 ids per call. The frontend sends the calls one after another and stops at the first error; each call is all-or-nothing, so earlier batches stay saved and the failed and unsent ids go to Drafts.
- `POST /api/ledger/invoice/check-number` `{invoice_number, exclude_id?}` -> `result {status, has_duplicates, duplicates[{invoice, record_id, so_number, booked_by, booked_on}]}` (same envelope as `POST /api/ledger/cost/check-invoice`). Used only to warn on leaving the Invoice Number field; create/update still return `status: "error"` ("Invoice number 654 was already booked on 4364 by admin on 2026-09-09.") and that error is shown as before.

### Stock list ids filter (feature 014, confirmed by backend)
- `GET /api/stock/list?ids=101,102,103`: `ids` are stock list record ids (the `id` of each row, not `stock_item_id`). Same row shape and envelope as the normal list; works with `page`, `page_size`, `sort_by`, `sort_order`. Up to 500 ids per request; the frontend sends chunks of 100 with `page=1&page_size=<ids in chunk>`.
- With `active=all` every status is returned; without `active` also every status; `active=true` / `active=false` still filter. Other filters are ANDed with `ids` (the frontend sends none).
- Unknown, deleted or not-permitted ids are silently left out (no error); compare `total_count` / returned rows with the ids sent to find the missing ones.
- Invalid ids give HTTP 400 `{status:"error", message:"ids must be a comma separated list of numbers."}`. Empty `ids=` is ignored (normal list).
- Do not use `GET /api/stock/list/single?stock_id=` as a fallback (different payload); use `ids` with one id.
- Frontend: `getStockListApi` (`src/api/stock.js`) sends `params.ids` via `formatIdsParam`; `loadStockItemsByIds` (`src/utils/stockSelectionLoad.js`) sends `ids`, `active=all`, `page=1`, `page_size` = chunk length and `sort_by` only when given.

### Invoice "Issued By" (feature 008)
- `POST /api/ledger/invoice/issuers` body `{}` or `{ "q": "..." }` -> `{ result: { status, issuers: [{ id, name }] } }` (empty body returns every issuer, `q` filters by name). Config key `LEDGER_INVOICE_ISSUERS`; client `getLedgerInvoiceIssuers({ q })` in `src/api/ledgerInvoice.js`.
- `POST /api/ledger/invoice/create`: `issued_by_id` is REQUIRED. `POST /api/ledger/invoice/update`: send `issued_by_id` only when the user picked someone (id from the issuers list); an old invoice without an issuer saves without it. Never send `null`, `false` or `""`: the server answers "issued_by_id cannot be cleared; choose another person."
- `GET /api/ledger/invoice`: rows carry `issued_by_id` and `issued_by` (name; `false`/null on old invoices); the response has a `columns` array that includes `issued_by` after `invoice_number`; filter with `?issued_by_id=`.

## Error handling
Form API errors are mapped by `src/utils/formApiErrors.js`. _TODO: document the backend error shape._

### Failure shapes treated as failure by the drafts feature
Implemented in `defaultIsFailure` (`src/config/draftModules.js`); see ARCHITECTURE.md "Drafts (frontend only)". A draft is created when:
- the API call throws (network error, HTTP error, or an API function that throws on `result.status === "error"`);
- `result.status === "error"`;
- `result.result.status === "error"`;
- `result.errors[]` or `result.result.errors[]` is non-empty (partial failures keep only the failed lines);
- by default, the result has no recognisable success marker (`status` of `success`/`ok`, or `success === true`). A `null`/non-object result is not a failure.

Per-module overrides in `draftModules.js` (`isFailure(apiName, result)`): most config/contact/user modules use `isExplicitFailure` (`src/utils/draftFailure.js`: only `status === "error"`, `success === false` or non-empty `errors[]`, since their success shape is undocumented); vessel bulk calls fail only on `result.result.status === "error"` (after unwrapping a nested `result`). `isExplicitFailure` also treats a truthy `error` (JSON-RPC `{error}` or `{result:{error}}`), `result === false` and `status` `"failed"`/`"fail"` as failures. It is used by charge category, quotation detail, quotation wizard and ledger bulk (the ledger screens add a partial-failure check; their success body is `{updated_count, ids, updated_fields}`). Rate/rate copy use `isRateSaveFailure`, stock modules `isStockSaveFailure`, shipping order modules `getMsoApiError`, customer `result.result.status !== "success"`, vendor `isSuccessResponse`; Drafts-page Retry uses the same registry checks. Client-side validation errors before the call never create a draft.

## Open questions about the backend
-

### Cost DB selected totals (`src/api/ledgerCost.js`)
- `POST /api/ledger/cost/summary` body = the same filter values the Cost DB list sends (`search`, `so_number`, `agent_id`, `client_id`, `vessel_id`, `currency_id`, `biz_category`, `agent_paid_status`, `destination`, `so_done_status`, `client_case_invoice_ref`, `state`, `date_*_from/to`; empty ones left out), plus `ids` only when rows are ticked. Response unchanged: `count`, `by_currency[]`, `total_usd_cost`, `mixed_currencies`. Shown above the table as "Totals for all matching records" (no ticked rows) or "Selected totals". Needs the backend to accept filters; confirm final parameter names.

### Invoice DB totals (`src/api/ledgerInvoice.js`, confirmed by backend)
- `POST /api/ledger/invoice/summary` body = the invoice list filters (`search`, `so_number`, `client_id`, `invoice_number`, `payment_status`, `destination`, `so_done_status`, `client_case_invoice_ref`, `issued_by_id`, `date_sales_invoice_*`, `date_due_*`, `date_paid_*`; empty ones left out), plus `ids` only when rows are ticked (must also satisfy the filters). Never send `state`, `page`, `page_size`, `sort_by`, `sort_order` (ignored); cancelled invoices are always excluded. Response: `count`, `by_currency[]` (`currency`, `count`, `currency_amount`, `client_amount_paid`, `invoice_balance` in that currency; `usd_amount`, `usd_balance`, `bank_change_usd`), `total_usd_amount`, `total_usd_balance`, `total_bank_change_usd` (USD, 0 when none), `mixed_currencies`. Errors: `{status:"error", message}`. No USD paid total exists (paid is per currency only). Shown above the Invoice DB table as "Totals for all matching records" (no ticked rows) or "Selected totals".

### Cost invoice numbers across shipping orders (`checkLedgerCostInvoices`)
- `POST /api/ledger/cost/check-invoice` body `{agent_id, sale_order_id, invoices, exclude_id?}` (`exclude_id` only when editing). Response: `duplicates[]` = same agent + same SO -> saving is blocked and the error shown; `warnings[]` = same agent on OTHER SOs (`invoice, record_id, so_number, booked_by, booked_on`) -> listed and the operator confirms before saving. Server rule: same agent + invoice number is allowed on different SOs, blocked on the same SO. Form: modal with "Confirm and save"; entry/edit tables: the row asks once and the next Save confirms.

### Shipping order agent (`src/api/shippingOrders.js`)
- `agent_id` on a shipping order: optional link to an Agent ID (same records as the cost `agent_id`). Responses: `{id, name, company}` or `false`. Create/update send a plain id; update clears with `false`/`null`/`""`. Backend errors ("The selected agent was not found.", "The selected contact is not an agent.") are shown as is.
- SO form Agent dropdown uses `POST /api/ledger/agent/options` (`useLedgerAgentOptions`).
- `GET /api/shipping/orders?agent_id=<id>|empty|not_empty` filters the SO list ("Search by Agent").
- Client portal responses never include the agent.
- `GET /api/ledger/cost` rows add `so_agent_id` (`{id,name}`/`false`), `so_agent` (label/`false`) and `so_agent_mismatch` (true only when both agents are set and differ). Cost form pre-fills the agent from the SO when empty and warns on mismatch (the server does not reject it). Cost list has an "SO Agent" column.
- SO detail (staff only) "Booked cost (Master Ledger)" section: `GET /api/ledger/cost?sale_order_id=<id>&state=active&page_size=all` (no new endpoint), shows agent, invoice no., dates, amount, USD cost total and a "Differs from SO agent" badge from `so_agent_mismatch`. Never shown in the client portal.

### Ledger dashboards: Agents, SO Destinations, SO Origins (confirmed by backend)
- `GET /api/ledger/dashboard/agents` (date_from, date_to, interval): T/O per agent. rows `{agent_id, agent_name, invoice_count, sale_usd, cost_usd, profit_usd, margin, buckets[{key,cost_usd,invoice_count}]}`, totals + buckets + undated like the other period dashboards. T/O = cost USD of the agent's invoices. Replaces the old "Destinations" tab (the `/destinations` endpoint is no longer used by the UI).
- `GET /api/ledger/dashboard/so-destinations` and `/so-origins` (date_from, date_to only): rows `{destination | origin, so_count, weight_kg}`, totals `{so_count, weight_kg}`. Origin = stock item origin country; weight = sum of the SO's stock weight (kg).

### Ledger dashboard: SO case Done (`so-done`, confirmed by backend)
- `GET /api/ledger/dashboard/so-done`
- Params:
  - `date_from`, `date_to`: YYYY-MM-DD, required.
  - Optional `client_id`, `page`, `page_size` (default 50, max 500).
  - Optional `sort_by`: `so_number` | `client` | `vessel` | `sale_usd` | `cost_usd` | `profit_usd` | `margin` | `last_invoice_date` (default).
  - Optional `sort_order`: `asc` | `desc` (default `desc`).
- Rows: `sale_order_id, so_number, client_id, client, vessel_id, vessel, is_mso, so_done_status, sale_usd, cost_usd, profit_usd, margin, last_invoice_date`.
- The response also has:
  - `totals {so_count, sale_usd, cost_usd, profit_usd, margin}` over ALL matching rows, not just the page;
  - `total_count, page, page_size, sort_by, sort_order`;
  - `available_fy`;
  - `undated {count, sale_usd, cost_usd}`.
- Rules:
  - An order is DONE when its status is set to Done manually. The date of its last client sales invoice places it in the period.
  - All the order's sales and costs count in its single row. Cancelled and Bunker lines are excluded.
  - A Done order with no dated invoice is not in the rows, only in `undated`.
  - MSO: a Done MSO has one row that includes its child orders (`is_mso` true). The children get no row of their own. A Done child whose MSO is not Done has its own row.
- Confirmed answers:
  - `margin` is a RATIO (0.125 = 12.5%), 4 decimals, `null` when sale is 0, in rows, totals and groups.
  - Paging has a fixed tie-breaker: `sort_by`, then `sale_order_id` in the `sort_order` direction, so no row repeats or is skipped between pages.
  - `client`, `client_id`, `vessel`, `vessel_id` are `false` when empty. `last_invoice_date` is always a `YYYY-MM-DD` string. `so_number` and amounts are never null. `so_done_status` is always `done`.
  - Errors are HTTP 400 `{status:"error", message}`.
  - `available_fy`: `{from, to, from_label, to_label, fys:[{fy, label}]}`.
- Optional param `group_by=client|month`. The response then has `groups` (`null` when `group_by` is not sent) and `group_by`:
  - Client groups `{client_id, client, so_count, sale_usd, cost_usd, profit_usd, margin}`, sorted by `sale_usd` desc. Orders without a client form one group with `client_id` false.
  - Month groups `{key "YYYY-MM", label like "Nov 2026", so_count, sale_usd, cost_usd, profit_usd, margin}`, sorted oldest first.
  - Groups cover ALL matching rows (not only the page) and follow `client_id` and the date range. Send a small `page_size` when only the groups are needed.

### Ledger dashboard: Singapore / Greece (`region-sales`, confirmed by backend)
- `GET /api/ledger/dashboard/region-sales?fy=<start year>` (`fy` repeated). Same path, params, months and totals fields as before; new fields are added beside them.
- Rule: the Invoice date (`date_sales_invoice`) decides FY and month. The PIC (`pic_new`) of the invoice's shipping order decides the team. Amount = invoice USD amount. Cancelled and Bunker invoices excluded. The PIC is read as it is now, not as on the invoice date. An invoice links to exactly one SO and is counted once; an MSO uses its own PIC (child orders ignored). Before, the team came from the invoice issuer (`issued_by_id`, else creator), so past team numbers move; total sales per month are unchanged.
- Team membership is matched by PIC record id (backend "Ledger Team" field on Person Incharge: Singapore or Greece), not by name.
- New fields: `teams: [{key, label, pic_ids, pic_names}]` (names sorted; the UI shows them and falls back to the constants in `shippingOrderListState.js` only when absent). `unassigned_breakdown {no_so_usd, no_pic_usd, other_pic_usd}` on every month and each FY `totals` (`unassigned_usd` = their sum; the UI reads the FY `totals` one). `other_pics: [{pic_id, pic, usd}]` per FY, highest first (PICs with no team). Top-level `undated {count, usd}`: active, non-Bunker invoices without an invoice date, excluded from the months.
- Per-client breakdown (confirmed by backend 2026-12-29): `fys[].clients` keyed by team (`singapore`, `greece`, `unassigned`), each a list of `{client_id, client, months: [{key, usd}] (12, March to February), total_usd}`, highest total first. Per-client totals add up to the team totals in `fys[].totals`. The UI shows Singapore, Greece and both together (A to Z); `unassigned` is not shown.
- Needs `narvi_ledger` upgraded and the service restarted before staging tests.

### Client portal vessel invoices (feature 015)
- `GET /api/client/dashboard/vessel-invoices` (`src/api/clientDashboard.js`, confirmed by backend). Params: `date_from`, `date_to`, `interval` (`month|quarter|year|total`), optional `client_id` (the portal's selected client).
- Frontend usage (client decision): calendar year only. The card sends `date_from=YYYY-01-01`, `date_to=YYYY-12-31` for the year picked (default: current year) and always `interval=month`; columns are Jan to Dec. Quarter, year and total intervals and the 1 March financial year are not used by this card.
- Response: `rows [{vessel_id, vessel, sale_usd, invoice_count, buckets[{key, sale_usd, invoice_count}]}]` ("No vessel" row last), `totals {sale_usd, invoice_count, buckets}`, `undated {count, sale_usd}`. USD only. The invoice date decides the period; cancelled and Bunker invoices excluded. Month bucket keys are `YYYY-MM` with `label` like `Jan 2026` (confirmed: Jan 1 to Dec 31 with `interval=month` returns 12 buckets, `totals.buckets` use the same keys; the 1 March FY applies only to quarter/year).
- The UI reads only these sale fields; no cost, profit or margin is read.

### Cost: Paid Agent "pending approval" (confirmed by backend)
- `agent_paid_pending` (boolean) on a ledger cost: the Paid Agent date was entered while preparing the payment, not processed yet. Sent on create/update (`true` only with a paid date; cleared with `false`), returned on `GET /api/ledger/cost`. Cost form shows a "Pending approval" tick next to Date Agent Paid; the list shows the date as a blue badge (green when processed). A pending date still counts as overdue-unpaid in the list.
- Backend rules (confirmed): all dashboards need `date_from` + `date_to`. Agents: bunker and cancelled lines excluded, sales split between an order's cost agents by cost share, cost dated by agent invoice date. SO dashboards: period = SO created date, cancelled SOs/items excluded, destination empty = "No destination", `totals.so_count` counts a multi-origin order once. `agent_paid_pending`: always false without a paid date; when the real date replaces a pending one send `agent_paid_pending: false` with it (bulk edit has a field for it). `agent_paid_status` and `/api/ledger/cost/summary` treat pending as unpaid. `so_agent` is in the cost `columns`. Needs `narvi_ledger` upgraded before staging tests.
- Dashboard "Count by" (confirmed by backend): client-stats, turnover, client-turnover and agents take `basis=invoice` (default) or `basis=so` with `so_date=created` (default, SO created date) or `so_date=invoice` (date of the order's first client sales invoice). `basis=so` counts every sale and cost of an SO in that SO's one month; all SOs included; with `so_date=invoice` an SO without a sales invoice has its costs in `undated`; cancelled and Bunker lines excluded. Responses add `basis` and `so_date`. The UI "Count by" select sends nothing for the default.

### Client portal merge PDFs (feature 015, confirmed by backend: BR3a, BR3b)
- Used by the frontend: only the stock merge, `POST /api/client/stock/merge-pdf`, body `ids` (stock record ids, max 100) plus optional `preset` (`client` default, `cipl`, `all`), `exclude_types`, `attachment_ids`, `preview`. Preview JSON has `included[]` (`attachment_id`, `filename`, `document_type`, `stock_id`, `stock_item_id`, `source`, `pages`), `skipped[]` (same fields without `pages`; `source` is always `item`; `reason` is one of `Excluded document type`, `Not a PDF`, `Empty file`, `Password protected PDF`, `Unreadable or damaged PDF`, `PDF has no pages`; show unknown values as they come), `document_types[{key,label,count}]` (types present, used for the "Leave out types" chips; the UI falls back to the included files if absent), `file_count`, `page_count`, and echoes `preset` and `exclude_types`. Without `preview` it returns the PDF; headers `X-Merge-Files`, `X-Merge-Skipped`, `X-Merge-Items-Without-Pdf`, `X-Merge-Not-Available`. Client: `getClientStockListMergePdf` (`src/api/mergePdf.js`), shown by `StockMergePdfModal` (`fetchMerge`, `showOptions`).
- Confirmed: invoice files are NEVER merged or listed on the client portal, whatever `preset`, `exclude_types` or `attachment_ids` (also `/api/client/stock/<id>/merge-pdf`). The frontend sends nothing for invoices.
- BR3b `POST /api/client/shipping/order/merge-pdf` (SO merge with `include_*` flags) exists on the backend but is NOT used by the frontend (client decision: the POD already gives the full set per SO). No config key or client code for it.
- Confirmed: `exclude_types` takes codes `msds`, `stock_report`, `supplier_doc`, `shipping_docs`, `cipl`, `other` (list or comma text; `[]` excludes nothing). `invoice` is not a valid code.

### Sales notes v2 (quotations, confirmed by backend)
- `/api/client/sales` (list, create, update): `category` (`sales` default | `quotation` | `soa`; invalid = 400; returned with `category_label`), `vessel_id` (id, null clears; returned `{id,name}`), `quotation_text` (separate from `remarks`; one of the two is required, else "remarks is required."), `so_number` / `si_number` / `di_number` (free text). An `so_number` that matches a shipping order fills `sale_order_id`; `sale_order_id` may be sent instead; empty `so_number` clears both. Each note returns `converted`, `sale_order_id`, `so_number`, `si_number`, `di_number`, `quotation_text`.
- List filters: `category`, `vessel_id`, `so_number`/`si_number`/`di_number` (partial), `sale_order_id`, `converted=true|false`; `search` also covers quotation text, SO number and vessel. The Sales screen sends `category`, `vessel_id`, `so_number`, `converted`.
- `GET /api/client/sales/stats` (`client_id`, `vessel_id`, `entry_date_from/to`, `category` default `quotation`) -> `totals{total, converted, not_converted, conversion_rate}`, `data[{client_id, client_code, total, converted, not_converted, conversion_rate}]`. `getClientSalesStats`; the UI shows rate as a percent (ratio 0-1 or percent both handled).
- Shipping order detail: staff `GET /api/shipping/order?id=` -> `quotations[{id, entry_date, vessel_id, quotation_text, remarks, todo_remarks, created_by}]`; portal `GET /api/client/shipping/order?id=` -> `quotations[{id, entry_date, vessel_id, quotation_text}]` only. Quotation notes only. Shown by `ShippingOrderQuotations`.
- Portal stock `GET /api/client/stock`: `so_number` (partial) and `so_id` (exact). The Stock Report SO Number box sends `so_number`; "Only items with an SO number" is applied locally.

## Client portal: Statement of Account (feature 017)
`GET /api/client/soa` (portal token; the portal client is attached by the axios interceptor, `client_id` narrows a multi-client login).
- Params: `date=YYYY-MM-DD` (as-at, invoices dated on or before, default today), `currency` (optional, case-insensitive).
- Only non-cancelled invoices with balance > 0 and an invoice date. `data[]` oldest first: `invoice_date`, `invoice_number`, `client_case_invoice_ref`, `vessel`, `due_date`, `currency`, `invoice_amount`, `balance`; extras `amount_paid`, `so_number`, `days_overdue`, `client_id`, `id`. `client_case_invoice_ref` is the invoice's `customer_billing_remarks` when filled, else the SO's ref (backend confirmed 2026-12-24).
- `totals[]` per currency: `{currency, invoice_count, invoice_amount, balance, overdue_balance}` (never add across currencies).
- Also `as_at_date`, `count`, `total_count`, `truncated` (cap 5000), `multi_client`, `clients`, `selected_client`, `balance_basis: "current"`, `balance_note`. Balance is the current balance; the date only selects invoices.
- JSON only: PDF and Excel are built on the frontend (utils/soaReport.js + views/admin/ledger/soa/soaExport.js).
- `currency` is applied BEFORE the 5000-row cap (backend confirmed 2026-12-15); `totals[]` are computed over every matching invoice even when `data[]` is cut (`truncated: true`, `total_count`). The endpoint returns no letterhead, bank or company details. Frontend: one request without `currency` (currency list + totals); if that response is truncated, a second request with the chosen `currency` for the rows.

## Dashboard currency filter and Vessel Turnover (feature 018, confirmed by backend)
- `currency_id=<id>` or `currency_id=3,5` on dashboards client-stats, agents, turnover, client-turnover, so-done, destinations, region-sales and cash (non-number: 400). Filters invoices and costs by their original currency; `sale_usd` / `cost_usd` stay USD. so-done: an SO shows only with an invoice or cost in that currency. Invoice and cost lists and `POST .../summary` accept the same param.
- Every dashboard response has `available_currencies: [{id, code, invoice_count, cost_count}]` (currencies with data in `date_from..date_to`, not narrowed by the chosen one) and `currency_id` (echo, false if none). The page Currency select (single choice, "All currencies") is fed from it; tabs with the filter: Cash, Client Stats, Agents, Turnover, Singapore / Greece, Client Turnover, SO case Done, Vessel Turnover.
- `GET /api/ledger/dashboard/vessel-turnover`: `date_from`, `date_to` (required), `client_id`, `currency_id`, `basis` / `so_date`, `include_cost=false`, `page`, `page_size` (50, max 500), `sort_by` (`vessel` | `so_number` | `sale_usd`, plus `cost_usd` | `profit_usd` | `margin`), `sort_order`. `rows[]` one per vessel + SO: `vessel_id`, `vessel`, `sale_order_id`, `so_number`, `client_id`, `client`, `destination`, `country {id,name}`, `invoice_count`, `sale_usd`, `cost_usd`, `profit_usd`, `margin` (ratio). `vessels[]` (`vessel_id`, `vessel`, `so_count`, `invoice_count`, sale + cost fields) and `totals` (`vessel_count`, `so_count`, `invoice_count`, ...) cover all rows; paging is for `rows` only. Also `undated`, `available_fy`, `available_currencies`, `currency_id`. Unconfirmed: name of the row-count field for paging (frontend reads `total_count`, else `count`, else rows.length).
- Vessel turnover rows also carry `destination_key` (same place, any spelling = same key); the By destination view groups on it (fallback: lower-cased text). `so-destinations` groups case/space/punctuation-insensitively on the server.
- `GET /api/ledger/dashboard/active-items`: `date_from`, `date_to`, `interval` (`month` | `quarter` | `year`; the screen's "total" is sent as `year`), `client_id`, `vessel_id` (no vessel filter in the UI yet). `series[]` = overall buckets, `rows[]` = one per client with `buckets[]`; each bucket `{key, label?, items_received, items_closed, active_items, weight_kg, turnover_usd}`; `totals {active_items, weight_kg}` = today; `totals {active_items_at_date_to, weight_kg_at_date_to}` = at `date_to`. Confirmed by backend: bucket `active_items` / `weight_kg` = stock on hand at the bucket end (clipped `date_to` in the bucket); `interval=year` buckets are financial years 1 Mar - end Feb (key = start year, label `FY 2025/26`), quarters follow the FY; `items_received`, `items_closed`, `turnover_usd` are per-period flows. Unconfirmed: exact `series` / row name fields (frontend reads `client_name` | `client` | `name`, bucket `label` else `key`). Active items tab: no currency or basis filter.
- `GET /api/client/dashboard/vessel-turnover` (portal): same without `basis`, `include_cost` and cost fields; `client_id` for multi-client logins; sort keys `vessel` | `so_number` | `sale_usd`. Frontend card: calendar year select + currency select, `include_cost=false` always sent.
- `GET /api/ledger/cost` `columns` now in the client's order; `so_agent` and the duplicate SO Created are gone; `so_done_status` and `biz_category` carry `label_key`. Biz Category keys: `others`, `innospec` (also `shipspares`, `bunker`); `GET /api/ledger/invoice?biz_category=` filter exists (no UI yet).
- Cost DB Issued By (backend confirmed): `GET /api/ledger/cost` rows carry `issued_by_id` (id or null) and `issued_by` (name or `false`; old costs blank); `columns` includes `issued_by` after `invoice_number`; filter `?issued_by_id=` (not used in the UI yet); `sort_by=issued_by`. `POST /api/ledger/cost/create`, `/update` and `/bulk-update` accept `issued_by_id`, sent only when a person is picked, never `null`/`false`/`""`. OPTIONAL on create. Picker = `POST /api/ledger/invoice/issuers` (`useLedgerIssuerOptions`). UI: list column, Form view, both table views; no bulk-edit field.

## Client points 2026-12-22 (confirmed by backend)
- SO status `pending_billing_ref` ("Pending Billing Ref / PO#"): shipping order create/update, `?done=`, ledger `so_done_status` (label included), returned as `done` on the client portal. No automatic rules.
- `GET /api/shipping/orders?sort_by=so_delivery_date&sort_order=asc|desc`; orders without a delivery date are last in both directions.
- Stock `brand_issue` (text, like `t_1`): stock create/update, list, detail, client portal stock list. `GET /api/stock/list?brand_issue=X` is a "contains" match; also covered by free-text search.
- `GET /api/client/soa` includes open credit notes (negative balance): rows have `is_credit_note`, `totals[]` have `credit_note_count`; balances are netted.
- Ledger credit notes: `currency_amount` and `invoice_balance` negative while open, balance 0 when settled. `customer_billing_remarks` is in invoice rows and `columns`.
- Invoice SOA (backend confirmed 2026-12-23): `invoice_soa` defaults to true (existing invoices set true on the upgrade). `GET /api/client/soa` rows and `totals[]` include only `invoice_soa = true`. `GET /api/ledger/invoice`, `/create`, `/update`, `/cancel` always return it; `/create` and `/update` accept it. The staff SOA (built from Invoice DB rows) filters it in the frontend.
- `GET /api/ledger/so?sale_order_id=<id>`: numeric `sale.order` id only (a non-numeric value returns the whole list). `so_status` is the SO type, not the case status. It returns cost/profit/margin for any SO; the UI shows them at every stage, not only when the SO is `done` (client, 2026-12-22).

## Agent currency and Shipping Order bulk destination (confirmed by backend 2026-12-22)
- `/api/agent/register` and `/update` accept `currency_id` (id or `{id,name}`; `null` clears; omitted on update = kept). `/api/agent/get` and `/api/agents` return `currency_id: {id,name}`; `POST /api/ledger/agent/options` returns `currency_id` + `currency` (code).
- `POST /api/shipping/order/bulk-update` `{ids, values: {destination_type, destination, country_id}}`: only these fields, `null`/`""` clears, all or nothing, max 500 ids, does not raise client "updated" flags.
- `GET /api/ledger/destinations/variants?format=csv` also has `destination_type`, `country_id`, `country`; JSON has `destination_types`.

- `GET /api/shipping/orders?destination_type=` (backend confirmed): `port_country` | `city_country` | `airport_country` | `country` | `empty` | `not_empty`, comma lists allowed; works with all filters and pagination; invalid value = 400. On staging with the next backend deploy.
- `GET /api/shipping/orders?exclude_done=cancelled` (backend confirmed 2026-12-23): comma list, applied before pagination, combines with all filters; orders with an empty status are still returned; unknown value = 400. To show cancelled send `done=cancelled` without it (both together return nothing). The SO list and its export send it by default.
- Invoice pay in full (backend confirmed): `POST /api/ledger/invoice/bulk-update` accepts `values.pay_balance: true` with `date_paid` and sets Client Amount Paid to the full invoice amount of each line. Never sent with `client_amount_paid`.

## Cost DB agents: `use_in_cost_db` (confirmed by backend 2026-12-29)
- Agents have a yes/no field `use_in_cost_db` (default false since 2026-12-30; the upgrade sets existing agents to false once): accepted by `/api/agent/register` and `/api/agent/update`, returned by `/api/agent/get`, `/api/agents` and `POST /api/ledger/agent/options`.
- `POST /api/ledger/agent/options` accepts optional `cost_db_only: true` (ticked agents only). Sent by the Cost DB booking pickers only, not the Shipping Order picker or list filters.
- Cost create, update and bulk update return an error message (shown as is) when the agent is not ticked. A cost already on an unticked agent can still be edited if its agent is unchanged.
- The options search is a "starts with" match on Agent ID and name, not on the database id.
- Client decision 2026-12-29: agents are NOT ticked by default (new Agent form sends `false`). Backend must still set the default and existing agents to `false`.
- Client decision 2026-12-29: a Shipping Order has no single agent in the UI (form, detail, list filter, Cost pre-fill and mismatch notes removed). `agent_id` on the shipping order and `so_agent*` on cost rows remain in the API, unused on screen. `vsls_agent_dtls` (destination agent) stays.
