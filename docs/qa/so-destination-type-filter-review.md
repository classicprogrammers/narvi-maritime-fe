# Review: SO list Destination Type filter

Verdict: **FAIL** (two small fixes; the filter itself works as intended)

Reviewed: the uncommitted diff on `staging`, which was committed during the review as `6f174c9` with two extra test files. Both were included. No spec or QA report exists; checked against the stated intent and docs/API_CONTRACT.md.

## Findings

1. **Medium** - `src/views/admin/shipping-order/SoNumberTab.jsx:1093` - When the type guard rejects the result, the toast says "Nothing was selected", but the earlier selection is kept (the catch block does not touch `selectedOrderIds`, and changing a filter does not clear it). Example on a backend without the filter: Select all matching with no type filter, choose "Port Name + Country", Select all matching again. The error shows, yet every order is still ticked and "Set same value (N)" would update them all. The guard adds no wrong ticks, and the bulk modal lists each record's current type, but the message is false just before a bulk overwrite that cannot be undone there. - Clear the selection when the guard fails, and add a test that starts with ticked orders.
2. **Medium** - `src/views/admin/shipping-order/SoNumberTabDestinationType.test.js:62` - ESLint error `testing-library/no-node-access` (`.closest("select")`). `lint:changed` failed on this file before the commit, so `npm run check` would have failed too. It passes now only because the script compares with local `staging`, which contains the commit. - Find the select without `.closest`, for example by giving the mocked `Select` a findable role or label.
3. **Low** - `src/views/admin/shipping-order/SoNumberTab.jsx:1156` - Until the backend is deployed, the list and Export Excel return all types while the filter shows as active. Only Select all matching checks for this. - Release after the backend deploy, or accept it for the interim.
4. **Low** - `docs/PROGRESS.md:243-244` - Line 243 still says the backend param is not confirmed and to ask before building; line 244 says the filter is built and uncommitted. Both are out of date. - Update the two lines.

## Intent check

| Point | Result |
|---|---|
| Sends `destination_type` with contract values, only when set | Met |
| Four types plus "No type" (`empty`), single select | Met |
| Combined with other filters; page resets to 1 | Met in the request; server behaviour not testable yet |
| Persisted with list state, restored on the first request | Met |
| Cleared by Clear Filters; counted in the badge and the empty-state text | Met |
| Select all matching never ticks another type | Met: all pages are checked before anything is ticked (see finding 1 for older ticks) |
| 400 error message shown to the user | Met |
| Ledger untouched, no scope creep, no hardcoded colors | Met |

## Checks run

- `npm run check` on the original uncommitted diff: passed (113 suites, 999 tests, build).
- On `6f174c9`: `test:ci` passed (115 suites, 1007 tests). ESLint on the commit's source files: 1 error (finding 2). Build not re-run; the commit added only test files after the first check.
- Not checked: browser, and the live backend filter (not deployed).

## Re-review of the fixes (`git diff HEAD` on top of `6f174c9`)

Verdict: **PASS**. This replaces the FAIL above.

- Finding 1: fixed. The guard clears the selection before it throws, so the "Nothing was selected" message is now true. The new test starts with two ticked orders and checks that "Set same value" disappears. Other failures (network, 400) still keep the earlier selection, and their message does not claim otherwise.
- Finding 2: fixed. ESLint run directly on the changed source files: 0 errors.
- Finding 3: covered by the "Release only after that deploy" note in PROGRESS.md. The interim behaviour itself is unchanged.
- Finding 4: fixed.

Remaining, not blocking:

- **Low** - `docs/qa/so-destination-type-filter-qa.md:3` - The verdict, the Select all matching row and bug 1 still describe the fixed bug as open. - Mark it as fixed.
- **Low** - `docs/PROGRESS.md:242` - The heading says "uncommitted", which will be wrong once this is committed. - Drop the word.

Checks: `test:ci` passed (115 suites, 1008 tests). The build was reported as passing by the coordinator and was not re-run here. Browser and live backend filter still not checked.
