# Architecture

> Seeded from a quick repo scan. Items marked **TODO (Phase 0)** need a fuller mapping and human review at CP0.

## Stack
React 18 (CRA / react-scripts 5), Chakra UI v2, Redux Toolkit, react-router-dom v5, axios, react-table v7,
apexcharts, jspdf + jspdf-autotable (PDF), xlsx (Excel). JavaScript/JSX only.

## Folder map
| Path | Purpose |
|---|---|
| `src/index.js`, `src/routes.js` | Entry point and route/sidebar definitions |
| `src/layouts/{admin,auth,client}` | Shell layouts per portal context |
| `src/views/admin/<feature>/` | Screens: stock-list, forms/{ci-pl, ci-pl-form, delivery-*, shipping-*}, quotations, ledger, configurations, contacts, users, ... |
| `src/components/` | Shared UI: forms/ (searchable selects, date input, pickers), modals/ (Success/Failure), stock-list/, shipping-order/, navbar, sidebar, charts |
| `src/api/` | One module per backend resource, all built on `src/api/axios.js` |
| `src/config/api.js` | `API_CONFIG.BASE_URL` and `ENDPOINTS` map |
| `src/redux/` | `slices/` (user, stock, customer, vendor, shippingOrders), `actions/`, `store/`, `hooks/` |
| `src/utils/` | Pure helpers (stock payload builders, PDF report, auth storage, form error mapping). Tests beside them as `*.test.js` |
| `src/hooks/` | Data hooks (lookups, master data, entity selects, stock form remote selects, ...) |
| `src/constants/` | Stock status/sort/T1 constants, vessel type options |
| `src/theme/` | Chakra theme: foundations, components, additions, styles |

## Conventions observed
- Absolute imports from `src/` (`jsconfig.json` baseUrl), e.g. `import MainDashboard from "views/admin/default"`.
- Axios client: `REACT_APP_BACKEND_URL` / `REACT_APP_API_BASE_URL`, 60s timeout, array params serialized as repeated keys (no `[]`), auth/portal-client handling in interceptors.
- Auth is context-aware (`utils/authStorage`: admin/client contexts, login path per context); portal client selection is attached to requests (`utils/portalClientSelection`).
- Business logic is extracted to `src/utils` (e.g. `stockCreatePayload`, `stockUpdatePayload`, `stockStatusRequirements`) and consumed by large form components such as `views/admin/stock-list/StockForm.jsx`.
- Env: `.env` is gitignored; deploy via Vercel (`vercel-build`) and gh-pages scripts.

## Drafts (frontend only)
Spec: `docs/specs/001-drafts.md`. When a create/update call fails, the user's input is kept as a draft in the browser. No backend, no new endpoints.
- **State:** `src/redux/slices/draftsSlice.js` (`{ userId, items, hydrated }`), accessed via `src/redux/hooks/useDrafts.js`. Pure helpers: `src/utils/draftStorage.js`, `draftSanitize.js` (strips files, base64 `datas`, passwords), `drafts.js`.
- **Persistence:** localStorage key `drafts:<user_id>` = `{ version: 1, items }`. Logout clears Redux memory only, not localStorage.
- **Boot preservation:** `persistScopedAuthOnBoot` (`src/utils/authStorage.js`) clears localStorage on every load but keeps the auth keys and any key starting with `drafts:`.
- **Sync:** `src/hooks/useDraftsSync.js` (mounted once in `src/layouts/admin/index.js`) hydrates on user change, writes on change, and follows the `storage` event across tabs.
- **Capture:** `useSaveWithDraft()` returns `saveWithDraft` (wraps the existing API call: on throw or failure result it upserts a draft by `key`, then re-throws or returns the original result; on success it removes the draft) and `saveManualDraft` (Save as draft button; Stock, Shipping order, Rate list only). Validation that runs before the call must stay outside the wrapper.
- **Resume:** `useResumeDraft(moduleKeys, { ready })` reads `location.state.draftId` and returns the draft once the form's own data has loaded; pass the returned `draftId` as `sourceDraftId` so a later success deletes the draft. `useResumeModalDraft` does the same for list-page modals.
- **Registry:** `src/config/draftModules.js` maps each module key to `{ label, category, resumeTo(draft), apis, isFailure? }`. Retry runs `draft.requests` through `apis`. Categories: **A** full form (Resume restores the form), **C** modal on a list page (Resume reopens the modal prefilled), **D** inline/bulk/derived (Retry + Delete only, Resume disabled). Autosave screens (B) are out of scope.
- **Page:** `/admin/drafts` (sidebar item with count badge) lists drafts with Resume, Retry, Delete.
- **401:** the draft is written first (flushed synchronously), then the axios interceptor redirects to login. The flag `drafts:session_expired_notice` (`src/utils/sessionExpiredNotice.js`) uses the `drafts:` prefix so it survives the boot cleanup; the sign-in screen consumes it once and shows the "Session expired ... saved to Drafts" toast.
- **Adding a module:**
  1. Add an entry to `DRAFT_MODULES` in `src/config/draftModules.js` (label, category, `resumeTo` for A/C, `apis` imported from `src/api/*`, `isFailure` if the generic check is wrong).
  2. In the screen, wrap the existing call: `saveWithDraft({ module, mode, recordId, label, formState, requests: [{ api, args }], call })`. Use a stable `sessionKey` (`useRef`) for create flows.
  3. For A/C, read the draft with `useResumeDraft` / `useResumeModalDraft` after the screen's data is ready and overlay it on the form; pass `sourceDraftId`.
  4. Never put files or passwords in `formState`/`requests` (the sanitizer is a safety net, not a design tool). Extend `draftModules.test.js` coverage if needed.

## Tariff rate age (frontend only)
- **Logic:** `src/utils/tariffRateAge.js` (+ `.test.js`): `TARIFF_RATE_MAX_AGE_MONTHS = 12` (the only place the threshold lives), `getRateAgeStatus` (`ok` | `old` | `unknown`), `isRateOld`, `formatLastUpdate`. `false`/missing/invalid dates are `unknown`, never old.
- **Screens:** `agent-tariffs.jsx` and `client-tariffs.jsx` (`src/views/admin/quotations/`) keep `meta.oldestLastUpdate` (from `result.oldest_last_update`) and render `TariffStaleBanner` above the table when `meta.totalCount > 0`; it covers the whole filtered set, stays visible while paging and hides on error.
- **Column:** `TariffLastUpdated.jsx` exports the cell and `LAST_UPDATED_COLUMN`, added only to the screens' `SCREEN_COLUMNS`. `COLUMNS` still feeds the Excel/PDF exports, so exports do not get the column.
- **`TariffTable`:** columns may now define `renderCell(row)` (returns a React node, bypasses `displayTariffValue`); `render` columns are unchanged.

## Master Ledger lists: Fetch all, Select all, chunked edit (frontend only)
- Cost DB and Invoice DB lists (`views/admin/ledger/{cost,invoice}/index.jsx`) have a Fetch all switch (`components/ledger/LedgerFetchAllSwitch.jsx`, wraps `quotations/FetchAllSwitch`) and a "Select all N matching" button (`components/ledger/LedgerSelectAllButton.jsx`, logic in `hooks/useLedgerSelectAll.js`). Both need an active filter; limits `LEDGER_FETCH_ALL_MAX` / `LEDGER_SELECTION_MAX` = 2000; cancelled rows are skipped (`utils/ledgerSelection.js`).
- Bulk "Set same value" accepts up to 2000 ids and sends them in sequential chunks of 500 with progress (`utils/ledgerBulkChunks.js`: `runBulkInChunks`, `throwIfAllFailed`, `buildChunkedBulkRetryRequests`). Edit table/form cap is `LEDGER_EDIT_MAX_ROWS` = 200 (`utils/ledgerEditNav.js`); the edit tables load ids in chunks of 100, at most 3 at once (`utils/ledgerEditLoad.js`), and save one row at a time ("Saving x of y", `LedgerEntryTable` prop `saveProgress`).

## Stock list selection across searches (frontend only)
- **Logic:** `src/utils/stockSelection.js` (+ test): selection state `{ ids, snapshots, isViewingSelected }`, `addToSelection` (cap 500), `removeFromSelection`, `refreshSnapshots`, `resolveSelectedItems` (fetched > loaded > snapshot), `classifySelectedItems`, `chunkIds`, `getStockRowKey` (numeric `id`, else `stock_item_id:<x>`; prefixed keys are never sent as `ids`), `validateEditSelection` (Edit Selected max 100).
- **Store:** `src/utils/stockSelectionStore.js` keeps the selection in a module-level in-memory map, one scope per screen/tab (`stocks:view`, `main-db:view`, `stocks:client`). It survives navigation (edit item, Back) and is gone after a reload; `logoutUser` calls `clearStockSelection()`.
- **Loading by id:** `src/utils/stockSelectionLoad.js` `loadStockItemsByIds` (chunks of 100, 2 requests at a time, `active: "all"`, detects a backend that ignores `ids`). `getStockListApi` accepts an optional `ids` param. The `ids` filter is confirmed by the backend (API_CONTRACT "Stock list ids filter"), so `STOCK_LIST_IDS_FILTER_ENABLED` (in `stockSelection.js`) is `true`: View Selected and Edit Selected load fresh rows by `ids` and list selected ids the server did not return. The stored row copies are only a fallback when the load fails or the backend ignores `ids` (then the "may be out of date" warning shows); a failed load shows the backend message in the error Alert (`describeStockLoadErrors`).
- **Screen:** `views/admin/stock-list/Stocks.jsx` (Stock View/Edit, StockDB Main, "Stocklist view for clients") uses the resolved items for View Selected, Edit Selected, Copy, PDF/Excel export and Selected totals. Spec: `docs/specs/014-stock-multi-vessel-select.md`.

## Client portal SOA (frontend only)

`/Client/SOA` (`src/views/client/soa`, nav item after Hub Locations in `src/layouts/client/index.js`) shows the logged-in client's open invoices from `GET /api/client/soa` (`src/api/clientSoa.js`). The portal client is attached by the axios interceptor (only for paths listed in `PORTAL_API_PREFIXES` in `utils/portalClientSelection.js`, which includes `/api/client/soa`), so the page has no client picker and reloads when `selectedClientId` changes. `src/utils/clientSoa.js` maps rows to the staff SOA row shape so `utils/soaReport.js` and `views/admin/ledger/soa/soaExport.js` (PDF, Excel) are reused. Downloads are disabled when the response is `truncated`.

## Tooling gaps
- ESLint plugin is disabled in `start`/`build`; use `npm run lint:changed`.
- Few tests exist (`authStorage`, `portalClientSelection`, `portalClients`, `store`). See docs/TESTING.md.

## TODO (Phase 0)
- Routing/guard flow (`ProtectedRoute`, layouts) in detail
- Data flow per major feature (stock, CI/PL, shipping instructions, quotations, ledger)
- List of reusable components with when-to-use notes
