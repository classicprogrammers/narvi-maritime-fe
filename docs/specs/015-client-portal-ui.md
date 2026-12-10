# 015 Client portal: UI (TB3, TB4, TB5)

Parent spec: `docs/specs/015-client-portal-and-edit-limit.md` (Part B, "Backend answers"). Frontend only. Theme tokens only (`brand.*`, `secondaryGray.*`, `navy.*`, `red.*`, `blue.*` via `useColorModeValue`); no hex. Use Chakra `Modal`, `Table`, `Checkbox`, `Alert`, `Spinner`, `Skeleton`, `Tag`, `Button`. Success/failure toasts follow the existing `useToast` use in the sibling screens.

Hard rule for all three: no cost, profit or margin field is read, rendered, exported or typed anywhere in the portal.

## Shared component decisions
| Need | Reuse (path) | New? |
|---|---|---|
| Stock merge preview modal | `src/components/stock-list/StockMergePdfModal.jsx` | No. Add an injected `fetchMerge(params)` prop (default = `getStockListMergePdf`, so admin is unchanged). Portal passes `getClientStockListMergePdf`-based function. Needs `title`, `preset` as today. |
| Period + interval filter | `src/components/ledger/dashboards/DashboardPeriodFilter.jsx` | No, but see flag F1. |
| Loading / error+Retry / empty shell | `src/components/ledger/dashboards/DashboardPanel.jsx` (props `title, isLoading, error, hasData, isEmpty, onRetry`) | No |
| Chart | `src/components/ledger/dashboards/DashboardChart.jsx` (as in `ClientTurnoverTab.jsx`) | No |
| Undated note | `src/components/ledger/dashboards/DashboardUndatedNote.jsx` with `includeCost={false}` | No |
| Truncated cell text | `TruncatedText` as used in `ClientTurnoverTab.jsx` | No |
| SO merge modal | none matches (SO has flags, per-order grouping, limits) | **Yes, new:** `src/components/shipping-order/ClientSoMergePdfModal.jsx` (flag F2). Reuse the row markup and `normalizeMergePreview`, `pickAttachmentIds`, `mergeFilename` from `utils/mergePdf` (extend normaliser for the new fields, with a test). |
| Dashboard card | `Card` from `components/card/Card` | No |

Flags:
- F1 `DashboardPeriodFilter` `INTERVAL_OPTIONS` has Month / Quarter / Total but **no Year**, and BR4 supports `year`. Add an optional `intervals` prop (default = current list) so the portal can pass `month, quarter, year, total` without changing the admin tabs. Small change to a shared component; approve at CP1/CP2.
- F2 New shared component `ClientSoMergePdfModal` (above).
- F3 `DashboardPanel`, `DashboardChart` live under `components/ledger/dashboards/`. Import them from there as is; no move.

---

## TB3 Portal stock merge preview (replaces direct download)

Screen: `src/views/client/stock/ClientStockReportView.jsx`.

Trigger: the existing menu item "Download client PDF of the selected stock" (~L1477) now opens the modal instead of downloading. Same label, same disabled rule (`isBulkReportLoading`). Selection source is `processedRows` ticked ids (TB1), max 100, checked with `validateMergeIds` before opening; on failure show the existing toast and do not open.

Modal (`StockMergePdfModal`, `size="xl"`, `scrollBehavior="inside"`), title "Client PDF of the selected stock":
1. Header line under the title: preset select (see below), then the summary text "{n} item(s): {ticked} of {fileCount} PDF file(s) will be merged ({pageCount} pages). Untick a file to leave it out."
2. Preset select (Chakra `Select size="sm"`), label "Include":
   - `client` "Client PDF (no MSDS)" (default)
   - `cipl` "CI/PL documents only"
   - `all` "All documents"
   Changing it reloads the preview (preset is already in the effect deps) and resets ticks.
3. File list: checkbox, filename (`noOfLines={1}`, `title` = full name), type `Tag`, pages. Rows as in the current modal.
4. Document type exclusion (`exclude_types`): a "Leave out types" row of `Checkbox` chips built from the types in the preview (via `getDocumentTypes` fallback `DEFAULT_DOCUMENT_TYPES`); ticking one adds it to `exclude_types`, re-runs the preview. Backend echoes `preset` and `exclude_types` in preview; use the echo as the source of truth for the chips.
5. Skipped list ("Skipped (n)", `fontSize="xs"`, muted `secondaryGray.600`): `filename: reason`.
6. Footer: "Cancel" (ghost), "Download PDF" (`colorScheme="blue"`, `isLoading` while downloading, disabled when preview missing or 0 ticked). Download sends `attachment_ids` of ticked files plus preset and exclude_types, then runs the existing download helper and the existing success toast including `itemsWithoutPdf` / `notAvailable` text.

States:
- Loading: centered `Spinner` in body; footer button disabled; preset select disabled.
- Empty (0 included): `Alert status="info"` "No PDF files to merge for the selected items." Download disabled; skipped list still shown.
- Error: `Alert status="error"` with message; add a "Retry" button in the body (re-runs preview). Download disabled.
- Disabled: all controls disabled while downloading.
- Long text: filenames truncate with `title` tooltip; reasons wrap (`fontSize="xs"`, `wordBreak="break-word"`).
- Narrow: `size={{ base: "full", md: "xl" }}`; file rows `Flex` with `wrap` so the type tag and pages drop under the filename below `sm`; footer buttons full width stacked is not required, they stay side by side.

---

## TB4 Portal SO list: select rows + Merge PDF

> Superseded by client decision 2026-12-10: TB4 is dropped (the POD already gives the full set per SO). Not built.

Screen: `src/views/client/shipping-orders/index.jsx` (table at ~L1071, toolbar at ~L1040).

List changes:
- New first column (`Th w="40px"`) with a header `Checkbox` ("this page") and a row `Checkbox` (`aria-label="Select {so_number}"`). Selection is a `Set` of SO ids in component state, kept across pages (the screen's local paging) and cleared when filters/search change, matching the ledger rule. Rows are never disabled by status. If a row id is missing, the checkbox is disabled.
- Toolbar (next to "Download Excel", same `size="sm"` button style): `Button leftIcon=MdPictureAsPdf` "Merge PDF" with a count badge text "Merge PDF ({n})". Disabled when `n = 0`. Tooltip when disabled: "Tick shipping orders to merge their PDFs".
- Above 50 selected: button stays enabled but clicking shows a warning toast "Merge supports up to 50 orders. Clear some rows." and does not open the modal. A muted helper text "{n} selected" and a "Clear" link-button appear in the toolbar when `n > 0`.
- Selected rows keep the existing row backgrounds; no extra colour (the checkbox shows state).

Modal `ClientSoMergePdfModal` (`size={{ base: "full", md: "2xl" }}`, scroll inside), title "Merge PDF of selected shipping orders". Props: `isOpen, onClose, ids, clientId`.
Layout, top to bottom:
1. Options block (`Checkbox` list, 2 columns on `md`, 1 on mobile). Defaults from the backend:
   - "Order files (attachments)" `include_order_files` ON
   - "CI/PL files" `include_cipl` ON
   - "Stock item PDFs" `include_items` ON (helper text: "Up to 100 stock items in total.")
   - "Shipping package" `include_package` OFF
   - "Invoice files" `include_invoices` OFF, bold label, `Tag colorScheme="orange"` "Invoices", helper text "Invoice files contain prices. Leave off unless you want them in the PDF." When ticked, an `Alert status="warning"` line: "Invoice files will be included in the merged PDF."
   Changing any flag re-runs the preview (debounced 300 ms) and resets file ticks.
2. Summary line: "{ordersCount} order(s): {ticked} of {file_count} PDF file(s) will be merged ({page_count} pages)." Muted limits note: "Limits: 50 orders, 100 stock items, 200 MB."
3. Included files, grouped under a small heading per SO number (`fontWeight="600"`), each row: `Checkbox`, filename (truncate), `Tag` document type, `Tag variant="outline"` source (Order file / CI/PL / Invoice / Package / Stock item), pages. Group order follows `ids` order; files keep server order.
4. "Skipped (n)" list: `so_number`, `filename`, `document_type`, `reason` (muted, `fontSize="xs"`).
5. `orders_without_pdf`: `Alert status="warning"` "These orders have no PDF to merge: {so_number list}."
6. `not_available_ids`: `Alert status="warning"` "{n} selected order(s) are not available to you and were left out." (show ids only if the preview returns SO numbers, otherwise count).
7. Footer: "Cancel", "Download PDF" (`colorScheme="blue"`, disabled with 0 ticked or loading). Download = same body plus `attachment_ids` of ticked files, `download: true`; success toast reads the `X-Merge-Files`, `X-Merge-Skipped`, `X-Merge-Orders-Without-Pdf`, `X-Merge-Not-Available` headers ("Merged PDF downloaded. n order(s) had no PDF.").

States:
- Loading: `Spinner` in body (first load); on flag change keep the old list at reduced opacity with a small `Spinner` in the summary line.
- Empty: `Alert status="info"` "No PDF files to merge for the selected orders." Download disabled; options stay usable.
- Error: `Alert status="error"` + "Retry" button. 413/limit style errors show the API message as is.
- Over limit before open: handled by the toast above, never an error inside the modal.
- Disabled: options and download disabled while downloading.
- Long text: SO numbers and filenames truncate with `title`; reasons wrap.
- Narrow: full-screen modal, options 1 column, file rows wrap, footer sticks at the bottom (Chakra default).

---

## TB5 "Invoice value per vessel" card on portal dashboard

> Superseded by client decision 2026-12-10: calendar year only (1 Jan to 31 Dec), interval month only, with a year selector (default current year). Quarter/year/total and the 1 March FY are not used. Backend confirmed month keys `YYYY-MM`.

Screen: `src/views/client/dashboard/index.jsx`. Placed below the existing charts `SimpleGrid` (after ~L386), full width, section heading "Invoice value per vessel".

Data: `GET /api/client/dashboard/vessel-invoices` (`date_from`, `date_to`, `interval`, optional `client_id` from `usePortalClient().selectedClient`). Refetch on period/interval/client change. New API function in `src/api/clientDashboard.js` and a normaliser in `src/utils` (+ test); no cost/profit/margin key is copied by the normaliser.

Layout:
1. `DashboardPeriodFilter` on top (card, wraps), `value={{ period, interval }}`, default `current` FY, interval `month`, `intervals` prop = Month, Quarter, Year, Total (flag F1). Resolved label ("FY 2026/27 ...") shows under the filter as the component already does. Quarters/years follow the FY starting 1 March; the backend buckets, the UI just shows `bucket.key` labels via the existing dashboard label helper. Note under the table: "Financial year starts on 1 March."
2. `DashboardPanel title="Invoice value per vessel"` (`Card` shell) containing:
   - Optional stacked bar chart (`DashboardChart type="bar" height={320}`, series per vessel, x = bucket), same pattern as `ClientTurnoverTab`, hidden when `interval = total` (table only) or when there are more than 12 vessels (top 12 + "Others" combined from rows; "No vessel" always in its own series). Currency axis "USD".
   - Table (`TableContainer`, `Table size="sm"`): first column "Vessel" (sticky left, `position="sticky" left={0}` with card background token), then one `isNumeric` column per bucket (header = bucket label), then "Total". Rows in response order, "No vessel" last (as sent). Final bold row "Total" from `totals` (per bucket and grand total). Cell values `formatDashboardMoney(value, "-")` in USD; header "Amounts in USD". Zero or missing bucket shows "-".
   - Row hint: `invoice_count` as `Tooltip` on the Total cell: "{n} invoice(s)".
   - `DashboardUndatedNote undated={data.undated} includeCost={false}`: "{count} invoice(s) without a date ({amount}) are not in the periods above." Hidden when 0.
3. Table headers use `secondaryGray.600`; borders `secondaryGray.300` / `whiteAlpha.200` in dark mode (same tokens as `ClientTurnoverTab`).

States:
- Loading: `DashboardPanel` loading (Spinner/skeleton); filter stays usable; stale data is not shown for a different client (key the data by client id).
- Empty (no rows): "No invoices in this period." with muted hint "Try another period." Undated note still shows if present.
- Error: error `Alert` + "Retry" button (`onRetry`) in the panel; the other dashboard cards are unaffected (separate request and separate error state).
- Custom range invalid: `DashboardPeriodFilter` shows its own validation; no request is sent until valid.
- Long vessel names: `TruncatedText` with tooltip, column `maxW="220px"`.
- Many buckets (month, 12+ columns): table scrolls horizontally inside `TableContainer`, Vessel column sticky. Total column sticky right is not needed.
- Narrow/mobile: filter fields stack full width (component already does this); chart height 240 under `md` and may be hidden under `sm` (table only); table scrolls horizontally; card padding `{ base: "16px", md: "20px" }`.

---

## Acceptance checks (UI)
1. TB3: menu item opens the modal, preset and type chips change the file list, Download sends only ticked `attachment_ids`; admin `StockMergePdfModal` use is unchanged.
2. TB4: row and header checkboxes, "Merge PDF (n)" disabled at 0, toast above 50; modal shows included/skipped/orders_without_pdf/not_available_ids counts, `file_count`, `page_count`; invoices and package are OFF by default and invoices are clearly labelled; download sends the flags.
3. TB5: vessel x period table with Total row and "No vessel" last, undated note, USD label, interval month/quarter/year/total, loading/empty/error+Retry; no cost/profit/margin string or field anywhere (grep check in QA).
4. Both modals and the card work at 360 px width and in dark mode.

## Open items for CP1/CP2
- F1 (add `intervals` prop) and F2 (new `ClientSoMergePdfModal`) need approval.
- Exact preview field names for `skipped.source` values (order/cipl/invoice/package/item) are inferred from the backend answer; confirm on staging before coding the source tags.
- TB3 `exclude_types` value format (document type ids or codes) must be confirmed against admin usage in `getStockListMergePdf`.
