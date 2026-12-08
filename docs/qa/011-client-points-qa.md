# QA 011 - uncommitted ledger / shipping-order agent work (branch staging)

Date: 2026-12-08. No credentials were provided, so all authenticated browser checks are UNVERIFIED. No writes were made.

## Automated
- `npm run test:ci`: PASS (82 suites, 720 passed, 4 skipped, 0 failed). Includes new tests: ledgerSoCosts, agentPaidPending, soAgent, shippingOrderAgent, ledgerBulkEdit, ledgerDashboard api.
- `npm run build`: PASS (build folder produced).
- No new test files were added by QA (new logic already covered by the developer tests above).

## Browser
- Dev server started via preview_start "web" (port 3000 busy, assigned http://localhost:3001). The page shows a "This is the staging environment" banner, so the backend is staging.
- Login page (/auth/sign-in) loads and renders. Console: only the React DevTools info message, no errors/warnings. Network: bundle, images and fonts all 200. Only failed calls were 2 ERR_CONNECTION_REFUSED on GET / made while the dev server was still starting (not an app issue).

## Results
| # | Item | Result | Evidence |
|---|------|--------|----------|
| 0 | Unit tests | PASS | test:ci green |
| 0 | Build | PASS | build succeeded |
| 0 | Login page loads, no console errors | PASS | screenshot, console |
| 1 | SO form Agent dropdown (agent/options), detail Agent, list Agent column after Vessel Name, Search by Agent (agent_id), Clear Filters | UNVERIFIED | Blocked by login; no credentials |
| 2 | SO detail "Booked cost (Master Ledger)" + USD total | UNVERIFIED | Blocked by login |
| 3 | Cost form SO agent prefill, orange warning + "Use SO agent", list "SO Agent" column + "Differs from cost agent" badge | UNVERIFIED | Blocked by login (pure logic covered by soAgent.test.js, passing) |
| 4 | Pending approval checkbox, blue/green badges, bulk edit field | UNVERIFIED | Blocked by login (logic covered by agentPaidPending.test.js, passing) |
| 5 | Dashboards tabs Agents/Destinations/Origins, no interval picker on last two, 404 "not available" fallback | UNVERIFIED | Blocked by login |

## Bugs found
None (nothing exercised beyond automated checks and the login page).

## Next step
Provide a test account in chat (or a local backend) and rerun the walkthrough for items 1-5, in read-only mode (no saves).
