# QA: SO list Destination Type filter (2026-12-22)

Verdict: **automated checks pass, browser UNVERIFIED. Bug 1 (old ticks kept after a rejected Select all) FIXED after this run; bug 2 open until the backend deploy.**

No spec file. Criteria are those given in the QA request.

## Note on the commit

The change was uncommitted when QA started. It was committed during the run as `6f174c9` (not by QA), including the two new test files. One later test edit (lint fix) is uncommitted.

## Criteria

"Test" means Jest with mocked API and Chakra replaced by plain HTML. It does not check layout or a live backend.

| Criterion | Browser | Test | Evidence |
|---|---|---|---|
| Filter in advanced filters, four types plus "No type" | UNVERIFIED | PASS | Options and values asserted |
| Sent as `destination_type` on `GET /api/shipping/orders`, omitted when unset, page 1 | UNVERIFIED | PASS | API and component tests |
| Persisted with list state, restored on first request | UNVERIFIED | PASS | sessionStorage and first request asserted |
| Reset by Clear Filters | UNVERIFIED | PASS | Request, select and storage asserted |
| Select all matching: other types returned, tick nothing and show error | UNVERIFIED | PASS with no earlier selection; FAIL with one | Test covers the first case; bug 1 |
| Select all matching with "No type" ticks untyped orders | UNVERIFIED | PASS | "Set same value (2)" |
| Empty state | UNVERIFIED | PASS | Hint text asserted |
| Server error (400) message shown | UNVERIFIED | PASS | Toast message asserted (mocked response) |
| Loading state | UNVERIFIED | Not covered | |

## Bugs

1. **Medium** - `src/views/admin/shipping-order/SoNumberTab.jsx`, `handleSelectAllMatching`. When the type guard fails, the error says "Nothing was selected" but an earlier selection stays ticked, so "Set same value (N)" still applies to it. Found by code reading (the `catch` does not clear `selectedOrderIds`); also raised in `so-destination-type-filter-review.md`. Steps: Select all matching with no type filter, choose a type, Select all matching again on a backend without the filter. No test was added for this, as it would fail.
2. **Low** - until the backend is deployed, the list and Export Excel return all types while the filter shows as active. Only Select all matching checks.

Fixed by QA (test file only): ESLint `testing-library/no-node-access` in `SoNumberTabDestinationType.test.js`.

## Checks

- `npm run test:ci`: 115 suites passed, 1007 tests passed, 4 skipped.
- `npm run build`: passed.
- `npm run lint:changed`: passed on the uncommitted test edit. ESLint on both new test files: passed.
- Browser: `/admin/shipping-orders` redirects to `/auth/sign-in` (staging banner). No console errors on that page. No credentials entered or looked for; no writes.
- Dev server: one was already running on port 3000 before QA; it was used to load the page and left running. QA started none.

## Still to do in the browser (signed in, after the backend deploy)

Each type and "No type" returns only matching orders; combines with other filters and pagination; Clear Filters; reload keeps the choice; Select all matching; console and network.

## Tests added

- `src/views/admin/shipping-order/SoNumberTabDestinationType.test.js`
- `src/api/shippingOrdersDestinationType.test.js`
