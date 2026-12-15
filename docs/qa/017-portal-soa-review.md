# 017 Portal SOA - Verifier review

Date: 2026-12-15. Scope: uncommitted diff (`git diff HEAD`) for src/config/api.js, src/layouts/client/index.js, docs/API_CONTRACT.md, docs/ARCHITECTURE.md, docs/DECISIONS.md, plus untracked src/api/clientSoa.js(+test), src/utils/clientSoa.js(+test), src/views/client/soa/index.jsx. Spec: docs/specs/017-portal-soa.md.

`npm run check`: PASS (lint:changed clean, all tests pass, build compiled).

## Verdict: FAIL

One blocker: the portal client id is never sent to `/api/client/soa`, so a login with several clients can see every client's invoices under the selected client's name.

## Findings (by severity)

### Blocker

1. src/utils/portalClientSelection.js:10-17 (not changed by this diff) - `PORTAL_API_PREFIXES` does not include `/api/client/soa`, so `attachPortalClientId` (line 99) skips this request and `client_id` is never sent. The page code, ARCHITECTURE.md and API_CONTRACT.md all assume the interceptor adds it ("the portal client is attached by the axios interceptor"). The spec says a login with several clients gets all of them when `client_id` is missing. So for a multi-client login, `src/views/client/soa/index.jsx:104` labels every row with the selected client's name (`buildClientSoaRows(..., { clientName })`), and the PDF/Excel print "Client: <selected>" and use `SOA-<selected>-...` as the filename while they hold other clients' invoices. Reloading when `selectedClientId` changes (index.jsx:97-100) does nothing, and the access-denied event in axios.js (`isPortalClientRequest`) never fires for this endpoint. Fix: add `"/api/client/soa"` to `PORTAL_API_PREFIXES` and add a test in the portalClientSelection test that `attachPortalClientId` adds `client_id` for `/api/client/soa`. Or pass `client_id: selectedClientId` explicitly from the page.

### Medium

2. src/views/client/soa/index.jsx:162-178, 103-106 - The downloads stay enabled while a reload is running, and `rows` take `clientName` from the current selection, not from the loaded report. After a client switch, until the new response arrives, the old client's invoices are shown and can be exported under the new client's name. Fix: disable PDF/Excel while `isLoading`, and clear `report` (or keep the client name with the report) when `selectedClientId` changes.

3. src/views/client/soa/index.jsx:90 - The error message reads only `response.data.message` and misses the JSON-RPC shape `response.data.result.message`. For a wrapped HTTP error the user sees axios's "Request failed with status code ..." instead of the backend message (AC8). Fix: use `getPortalApiErrorMessage(loadError, "Failed to load the statement of account.")` from utils/portalClientSelection, which handles both shapes.

4. Spec open question 1 (bank details), src/views/admin/ledger/soa/soaExport.js:51 via utils/soaReport.js:19-23 - The PDF and Excel always print `Account number : 0339059927(USD)`, even when the selected currency is EUR or another currency. The spec says this question "needs the backend or client answer before T4 ships". DECISIONS.md records that the defaults were kept, not that anyone answered. Fix: a human needs to confirm this at CP4. Until then, consider enabling downloads only for USD, or leaving out the account line for other currencies.

### Low

5. src/views/client/soa/index.jsx:83 - The page never sends the `currency` filter. Changing currency only filters locally, so AC2 ("changing a filter reloads") is only partly met. It also matters for truncation: the 5000-row cap applies across all currencies, so the selected currency's rows may be partly or completely cut off. Then the totals strip (backend totals) shows invoices while the table is short, or the page shows "No open invoices up to this date" at index.jsx:218 while the totals card shows a non-zero count. Fix: when `truncated`, reload with `currency` set, or hide the empty-state text and say the list was cut.

6. src/views/admin/ledger/soa/soaExport.js:57, utils/soaReport.js:6-16 - Spec T4 (an optional column list for the exports) was not done. The portal PDF/Excel still have the Client and Currency columns, which repeat the same value on every row and differ from the on-screen table. This is not on the list of intentional deviations. Fix: add the optional `columns` param as the spec says (staff behaviour unchanged), or record the deviation in the spec/DECISIONS.

7. src/api/clientSoa.test.js:70-73 - Only the top-level `{status:"error"}` failure is tested. The `result.status === "error"` branch (clientSoa.js:53) and the `result`-wrapped success payload (clientSoa.js:13) are not tested. Fix: add one test for each shape.

## Checked and fine
- Endpoint: `CLIENT_SOA` matches the confirmed spec contract, and the API_CONTRACT section matches. No invented endpoints.
- Theme tokens are used everywhere (`navy.*`, `secondaryGray.*`, `whiteAlpha.*`, Badge `colorScheme="red"`). No hardcoded colours in the new code.
- Reuse: `downloadSoaPdf`/`downloadSoaExcel`, `buildSoaTable` (via export), `formatSoaMoney`, `isIsoDate`, `soaFilenameBase` are reused, not copied. Shared files are not modified.
- Late responses: the request-id counter is applied to success, error and the loading flag (AC9).
- Truncation: a warning with count/total is shown, and downloads are disabled (intentional deviation).
- No cost, profit or margin fields are read, normalised or shown.
- Nav item and route come after Hub Locations, with icon `MdReceiptLong` (AC1).
- Utils are pure and tested. Normaliser coercion of false/null/strings is tested.

## Re-verify (fix loop 1)

Date: 2026-12-15. Scope: commit 1dfb4e0 on staging (`git show 1dfb4e0`). The six uncommitted ledger files in the working tree were ignored.

`npm run check`: PASS (lint:changed clean, 99/99 suites and 917 tests pass with 4 skipped, build compiled). The commit's source files also lint clean on their own.

### Verdict: PASS

### Earlier findings
1. Blocker (client_id not sent) - RESOLVED. src/utils/portalClientSelection.js:16 adds `"/api/client/soa"` to `PORTAL_API_PREFIXES`, so `attachPortalClientId` now adds `client_id` and `isPortalClientRequest` (the access-denied path in axios.js) covers the endpoint. The new test lines (portalClientSelection.test.js:31-32) cover the plain path and the `?date=` path. `selectClient` in PortalClientContext.jsx:148-149 writes sessionStorage before it sets state, so the reload in index.jsx:100-103 sends the new id.
2. Medium (stale rows exported under another client's name) - RESOLVED. index.jsx:84 clears `report` when each load starts, and PDF/Excel are disabled while `isLoading` (index.jsx:169, 178). With `report` null, `rows`, `total` and `currencies` are all empty (the utils default `undefined` to `[]`), so nothing can be exported during a reload.
3. Medium (wrapped error message) - RESOLVED. index.jsx:93 uses `getPortalApiErrorMessage`, which reads `data.message`, then `data.result.message`, then `error.message`. Errors thrown by `getClientSoa` for `status:"error"` bodies still show their message through `error.message`.

### Regression checks
- No loop. `loadReport` depends only on `[asOfDate]`, and the effect depends on `[loadReport, selectedClientId]`. `setReport(null)` and `setCurrency` do not change either dep.
- Flicker: the table and totals disappear and the spinner shows on each reload. This is intended and harmless. Late responses are still dropped by the request id.
- Currency after the report is cleared: `currency` keeps its old value while loading. The Select is disabled (no options), and `pickClientSoaCurrency` keeps it if the new report still has it, or else picks the first one. No stale totals are shown.
- When the selected client becomes null (access denied), the effect returns early. The in-flight request has already cleared `report` and shows the error.
- Nothing else changed beyond the earlier review scope: the only new source changes are the one-line prefix and its two test lines. Shared soaReport/soaExport/axios files are untouched.

### New findings
None.

Items left unfixed on purpose and not re-reported: bank details (old #4), currency param not sent (#5), export Client/Currency columns T4 (#6), wrapped-payload tests (#7), and blank states for an invalid date or no client. Old #4 (bank details) still needs a human answer at CP4.
