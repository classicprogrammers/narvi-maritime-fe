# QA: Vessel Turnover default view (uncommitted change on `staging`)

Date: 2026-12-23. No spec. Scope: `git diff HEAD` as it stood at the start of the run. The change was committed during the run as `14f2071` (not by QA).

## Criterion

Vessel Turnover (staff dashboard tab and client portal card) opens on "By vessel", with "By destination" as the second button.

| Check | Result | Evidence |
|---|---|---|
| Staff dashboard tab, in the browser | UNVERIFIED | The app redirects to `/auth/sign-in`; no credentials entered |
| Client portal card, in the browser | UNVERIFIED | Same |
| Component default and button order | PASS (unit test) | `VesselTurnoverTable.test.js`: first button "By vessel" with `aria-pressed=true`, second "By destination"; clicking it shows "SO Destination" (Chakra is mocked) |
| Both screens use that component | PASS (code search) | `VesselTurnoverTab.jsx` and `VesselTurnoverCard.jsx` render `VesselTurnoverTable`; neither passes a view prop |

## Automated

- `npm run test:ci`: 116 suites passed; 1017 tests passed, 4 skipped.
- `npm run build`: succeeded (bundle size warning only).

## Browser

- Dev server started with `preview_start "web"` on port 3001, because 3000 was taken by a server that was already running. Both showed the sign-in page.
- Console on the sign-in page: repeated `ws://localhost:3001/ws` connection failures. This looks like the dev server's reload socket (not confirmed). No requests matching `api`.
- The server on 3001 was stopped. The one on 3000 was not started by this run and was left running.
- Loading, empty and error states, and API calls on the two screens: not checked (sign-in).

## Bugs found

None.

## Left to check by a signed-in user

1. Staff dashboard, Vessel Turnover tab: opens on "By vessel"; "By destination" is second and switches the table.
2. Client portal dashboard, Vessel Turnover card: the same, with turnover only (no cost columns).
