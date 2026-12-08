# QA 010: Singapore / Greece dashboard by Invoice date + SO PIC

Date: 2026-12-08. Scope: uncommitted changes in `src/utils/ledgerDashboardTeams.js(+test)`, `src/api/ledgerDashboard.js(+test)`, `RegionSalesTab.jsx`.

## Automated
| Check | Result |
|---|---|
| `npx eslint` on the 5 changed files | PASS (no output) |
| `npm run lint:changed` | PASS (5 files) |
| `npm run test:ci` | PASS: 83 suites, 736 passed, 4 skipped (before 3 tests added by QA; the 2 feature suites re-run: 45 passed) |
| `npm run build` | PASS (compiled; only the usual bundle-size notice). No pre-existing build failures seen this run. |

Pre-existing failures (StockForm/NewStockItem/Stocks.jsx): none appeared; ESLint is disabled in build and lint:changed only covers our files.

## Unit-test coverage vs spec notes
All spec test notes covered: teamMembers fallback / response names (trim, case-insensitive dedupe, sorted) / empty and unknown team; teamMemberLine; buildUnassignedNote (null, legacy text, breakdown order, other_pics sorted, cap 5 + "+N more"); buildUndatedNote (null, 0, plural, singular); API: teams absent, breakdown summed over 2 FYs, breakdown absent, undated absent, wrapped `result`, string numbers, old region-object shape.
Added by QA (in `ledgerDashboardTeams.test.js`): string amounts and other-PIC money without names; non-numeric undated count / non-numeric total.

## Acceptance criteria
| AC | Result | Evidence |
|---|---|---|
| AC1 tab key/URL/position unchanged | PASS (code) / UNVERIFIED (browser) | `dashboardRegistry.js` has no diff. |
| AC2 rule caption | PASS (code) / UNVERIFIED (browser) | `RULE_CAPTION` rendered above the blocks; also mentions Cancelled and Bunker excluded, per Backend answers. Text is longer than the spec wording by design. |
| AC3 team titles + member line | PASS (code, unit) / UNVERIFIED (browser) | Titles "Team Singapore"/"Team Greece" (Q5 default); `teamMemberLine(key, data?.teams)`. |
| AC4 numbers match Invoice DB (B) | UNVERIFIED | Needs login and real data. Backend side only. |
| AC5 FY boundary 28 Feb / 01 Mar (B) | UNVERIFIED | Same. |
| AC6 unassigned note | PASS (unit) / UNVERIFIED (browser) | Legacy text identical to before without breakdown. Note: spec example wording says "SO without PIC" and implementation uses "without shipping order" for no-SO part; fine. |
| AC7 undated note | PASS (unit) / UNVERIFIED (browser) | Nothing rendered when absent or 0. |
| AC8 absent new fields renders as today | PASS (unit) | API test: no `teams`/`undated` keys, `unassigned` = `{total_usd}`; util falls back to constants. No error path touched. |
| AC9 no new endpoints/params/deps | PASS | `git status`: `src/config/api.js`, `shippingOrderListState.js`, `dashboardRegistry.js` unchanged; no package changes. |
| AC10 lint + tests | PASS | See above. |

## Browser
Dev server started via preview_start "web" (port 3002; 3000 was busy). `/admin/ledger/dashboards?tab=regions` redirects to `/auth/sign-in` ("This is the staging environment"). No credentials provided, none guessed. Console/network of the dashboard not checkable. All browser ACs UNVERIFIED.

Re-run (later, same date): preview_start "web" succeeded (port 3002), but browser navigation to the dashboard URL was denied/failed by the pane policy check, and no test credentials exist. Browser ACs remain UNVERIFIED (blocked at sign-in; nothing guessed or faked).

## Bugs found
None in code review or automated checks. Minor observation: `RegionBlock` earlier `muted` variable for the bottom notes exists in the parent component (not in diff), so no scope issue; build and lint pass.

## To finish
With a test login on staging: open `?tab=regions`, check caption, both member lines, titles, FY checkboxes, console and network (single `region-sales` call with repeated `fy`), then T5 number check against Invoice DB for one month per team and Feb/Mar boundary.
