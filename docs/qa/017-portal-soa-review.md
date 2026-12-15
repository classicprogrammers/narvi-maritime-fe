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
