# Review: Vessel Turnover default view

Date: 2026-12-23. No spec. Scope: the uncommitted diff on `staging`. It was committed during this review as `14f2071` (not by the reviewer); the committed source is the same as the diff reviewed.

## Verdict: PASS

`npm run check`: lint, 116 test suites (1017 tests passed, 4 skipped) and build pass.
Not checked in a browser (sign-in needed).

## Requirement

| Requirement | Result | Evidence |
| --- | --- | --- |
| Opens on "By vessel" | Met | `VesselTurnoverTable.jsx:40`, initial view is `vessel` |
| "By destination" is the second choice | Met | `VesselTurnoverTable.jsx:85-86`; the new test covers order, default and switching |
| Staff dashboard and client portal | Met | `VesselTurnoverTab.jsx:64` and `VesselTurnoverCard.jsx:114` render this table and pass no view; no other callers |

No API, cost-visibility or calculation change. The portal still passes `includeCost={false}`.

## Findings

Blocking: none.

Low:

1. `src/views/client/dashboard/VesselTurnoverCard.jsx:46` - Changing the year or client sets `data` to null until the new response arrives, which unmounts the table. A portal user who picked "By destination" is then put back on "By vessel". The reset existed before this change (then to "By destination"). Found by reading the code. - Optional: hold the chosen view in the card and pass it to the table.
2. `docs/PROGRESS.md:261` - The heading still says "uncommitted", but the change is in `14f2071`. - Update the heading.
