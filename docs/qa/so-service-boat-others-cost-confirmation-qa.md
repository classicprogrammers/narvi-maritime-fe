# QA: Service boat "Others" skips the client cost confirmation

Branch `staging`, uncommitted fix. No spec; criteria supplied with the request.

**Result: all three criteria pass in component tests. The browser walkthrough is BLOCKED, so nothing was verified against a real backend.**

## Criteria

| # | Criterion | Component tests (API mocked) | Browser |
|---|---|---|---|
| 1 | Paid by Others: checkbox hidden, Save gives no "Missing details" warning | PASS | Not verified |
| 2 | Paid by Narvi: checkbox shown and required. Paid by empty: paid by still required | PASS | Not verified |
| 3 | Admin detail page and client portal view hide the cost line for Others only | PASS | Not verified |

Evidence, in `src/views/admin/shipping-order/`:
- `shippingOrderServiceBoatUi.test.js` (added by QA):
  - Form: the checkbox hides when Others is selected and returns for Narvi.
  - Edit page "Save Changes": Others calls `updateShippingOrder` (mock) with no "Missing details" toast. Narvi unticked and empty paid by show the warning and do not call it.
  - Admin detail page and client portal view: the cost line is absent for Others, present for Narvi and empty.
- `shippingOrderServiceBoat.test.js` (came with the fix): validation helpers.

Chakra is replaced by plain HTML in the UI tests, so layout, styling and the required asterisk are not checked. Create SO Save was not run as a component test; it calls the same validator before building the payload.

## Gates
- `npm run test:ci`: 124 suites passed; 1060 tests passed, 4 skipped.
- `npm run lint:changed`: clean after the last test edit (the two service boat files were rerun afterwards: 14 passed).
- `npm run build`: compiled successfully (run before the UI test file was added).

## Browser
- Dev server started on :3000; only the sign-in page was loaded. It shows the staging banner.
- No test account is documented in `docs/TESTING.md` or was supplied, so no login was attempted and nothing was saved.
- No console errors on the sign-in page; no requests matching "api".
- The backend host was not confirmed: the command to show redacted `.env` values was denied and no other route to the file was tried. An earlier search of `.env*` for `REACT_APP_BACKEND_URL` printed nothing.
- The server was stopped; port 3000 is free.
- `docs/TESTING.md` core flow checklist (login, stock, CI/PL, shipping instruction) was not run.

## Observations (not fixed)
1. **Hidden confirmation is still sent (low).** Tick the box with Narvi, then switch to Others: `cost_confirmed_to_client` stays `"yes"` in the form and `buildPayloadFromForm` sends it, although the form and detail views no longer show it. Switching back to Narvi shows it still ticked. Decide whether Others should send `false`.
2. **Backend behaviour unknown.** `docs/API_CONTRACT.md` has no service boat fields. Whether the backend accepts Others without a confirmation is unverified.

## To check by hand (signed in, on a test order)
1. Edit an order, tick service boat, choose Others: no checkbox; Save succeeds with no warning, and the value persists after reload.
2. Choose Narvi, leave unticked, Save: warning. Clear paid by, Save: paid-by warning.
3. Open an Others order in admin detail and in the client portal: no cost line. Repeat with a Narvi order: line shown.
4. Repeat step 1 on Create SO.
