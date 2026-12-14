# 016-sales-quotations: Sales Notes v2 (category, vessel, quotation text, SO/SI/DI, stats, SO + portal view)

Status: Spec, waiting at CP1. Branch `staging`, no commits until asked. Extends 002-sales-notes.

## Goal (client request)
Sales can log each quotation sent by email: category (Sales / Quotation / SOA), vessel, pasted quotation text, and the SO / SI / DI number once the client confirms. Quotations then show on the Shipping Order (staff) and on the client portal SO detail, and sales can see how many quotations per client turned into shipments.

## Backend contract (confirmed by backend, to be copied to API_CONTRACT)
- `/api/client/sales` create/update/list: `category` = `sales` | `quotation` | `soa` (default `sales`, invalid = 400; returned with `category_label`); `vessel_id` (id or null to clear; returned `{id,name}`); `quotation_text` (separate field; `remarks` now optional but one of the two is required, else "remarks is required."); `so_number`, `si_number`, `di_number` free text; `so_number` matching an SO auto-fills `sale_order_id`; `sale_order_id` may be sent instead (fills `so_number`); empty `so_number` clears both. Returned per note: `converted` (SO number or linked order exists), `sale_order_id`, `so_number`, `si_number`, `di_number`, `quotation_text`.
- List filters: `category`, `vessel_id`, `so_number`/`si_number`/`di_number` (partial), `sale_order_id`, `converted=true|false`; `search` also covers quotation_text, SO number, vessel.
- Staff `GET /api/shipping/order?id=` -> `quotations[{id, entry_date, vessel_id, quotation_text, remarks, todo_remarks, created_by}]`. Portal `GET /api/client/shipping/order?id=` -> `quotations[{id, entry_date, vessel_id, quotation_text}]` only. Only category `quotation` notes linked to the order; list endpoints unchanged.
- `GET /api/client/sales/stats` (filters `client_id`, `vessel_id`, `entry_date_from/to`, `category` default `quotation`) -> `totals{total, converted, not_converted, conversion_rate}`, `data[{client_id, client_code, total, converted, not_converted, conversion_rate}]` sorted by most quotations. (conversion_rate ratio vs percent: confirm.)
- `GET /api/client/stock` already supports `so_number` (partial) and `so_id` (exact) with server paging.

## Scope / tasks
- T1 `src/config/api.js` + `src/api/clientSales.js`: stats call, new params whitelisted. Tests.
- T2 `src/utils/salesNotes.js`: category constants/labels, payload builders (category, vessel_id, quotation_text, so/si/di; empty so_number sent as ""), validation (remarks OR quotation_text), list params (category, vessel_id, converted, so_number), state persistence. Tests.
- T3 `SalesNoteForm.jsx`: Category select, Vessel select (useMasterData vessels), "Quotation (paste email)" textarea (plain Enter, no numbering), SO / SI / DI number inputs; Remarks optional when quotation text present; show "linked to SO" hint on edit.
- T4 `SalesNotes.jsx` + `SalesNotesTable.jsx` + details modal: Category tabs/filter (All, Sales, Quotations, SOA), columns Category, Vessel, SO/SI/DI, Converted badge; filters vessel, SO number, converted.
- T5 Stats view on the Sales screen (Quotations per client: total, converted, not converted, rate), filter by client/vessel/dates.
- T6 Staff SO detail (`ShippingOrderDetailPage.jsx`): "Quotations" card (date, vessel, text, remarks, by).
- T7 Portal SO detail modal (`views/client/shipping-orders/index.jsx`): "Quotations" card (date, vessel, text only).
- T8 Portal Stock Report: send `so_number` to the server instead of local filtering (optional, see Q4).
- T9 API_CONTRACT + DECISIONS docs.

## Open questions (default in bold)
1. Add Note stays a full page form (as today), not a modal: **yes**.
2. Stats placement: **a "Statistics" tab on the Sales screen**, default category quotation.
3. Converted shown as badge "Converted" (SO number present): **yes**.
4. Portal SO filter: **switch to server `so_number` + keep "only with SO" tick local-free via fetching all when ticked** (the tick has no server param, so it keeps the local path). Or leave as built: keep as is.
5. conversion_rate display: **treat as ratio 0-1 and show %; confirm with backend**.
6. Quotation text in list: **truncated with tooltip, full text in details modal**.
