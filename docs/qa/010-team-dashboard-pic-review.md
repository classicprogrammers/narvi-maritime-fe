# Review 010: Singapore / Greece dashboard by Invoice date + SO PIC

Date: 2026-12-08 (re-verification after the developer pass that aligned the code with the confirmed backend shapes,
spec "Backend answers" rounds 1 and 2). Verifier, read-only. Scope: uncommitted `src/utils/ledgerDashboardTeams.js(+test)`,
region-sales additions in `src/api/ledgerDashboard.js(+test)`, `src/views/admin/ledger/dashboards/tabs/RegionSalesTab.jsx`.
(`git diff staging...HEAD` is empty: the work is uncommitted on `staging`, so the working-tree diff was reviewed.)

## Verdict: PASS

`npm run check` exit 0: lint:changed clean (6 files), test:ci 83 suites / 741 passed / 4 skipped, build "Compiled
successfully". No `// PROPOSED` markers remain in `src/`. No blocking issues.

## Normaliser vs confirmed shapes
| Confirmed field | Code | Result |
|---|---|---|
| `teams: [{key, label, pic_ids, pic_names}]` (BR4) | `normalizeRegionExtras` (`ledgerDashboard.js:371`) keeps all four; `label` falls back to `key`; null ids and non-string names dropped | OK, tested |
| `totals.unassigned_breakdown {no_so_usd, no_pic_usd, other_pic_usd}` on each FY (BR5) | `readBreakdown` (`:340`) per FY, `sumBreakdowns` (`:353`) sums over the requested FYs | OK, tested (2 FYs) |
| `other_pics [{pic_id, pic, usd}]` per FY, highest first (BR5) | read from the FY entry (also `totals.other_pics` / inside the breakdown); merged by `pic_id` (else name) and re-sorted by amount desc | OK, tested (Nikos 1+5 merged, sorted above Alexandra K. 3) |
| top-level `undated {count, usd}` (BR6) | `normalizeUndated` + flat `usd` read at `:384-385` | OK, tested (`{count:3, usd:120}`, string numbers) |
| month-level `unassigned_breakdown` | ignored (only FY totals are used) | OK, the note only needs FY sums |

Member lines: `teamMemberLine(key, data?.teams)` uses the response `pic_names` (trimmed, de-duplicated, sorted); the
`shippingOrderListState.js` constants are used only when `teams` or that team's names are absent. Tested in
`ledgerDashboardTeams.test.js` ("uses the response teams (confirmed shape) over the constants").

## Earlier findings
1. (was Low) Nested `undated {sale, cost}` would count cost records as invoices. RESOLVED / moot: BR6 confirms the flat
   `{count, usd}` shape, which is handled and tested.
2. (was Low) Partial-FY breakdown would not add up to the total. RESOLVED / moot: BR5 confirms the breakdown on every FY
   `totals` and `unassigned_usd` = sum of the three parts, so the summed parts match `total_usd`.

## Acceptance criteria
| AC | Result | Notes |
|---|---|---|
| AC1 | PASS (code) | `dashboardRegistry.js` unchanged; key `regions`. |
| AC2 | PASS (code) | `RULE_CAPTION`, includes "Cancelled and Bunker invoices are not included." per Backend answers. |
| AC3 | PASS (code, unit) | "Team Singapore"/"Team Greece" titles; member line from response teams, constants as fallback. |
| AC4, AC5 | UNVERIFIED | Backend-side; needs login and data (T5). |
| AC6 | PASS (unit) | Breakdown note with confirmed fields; legacy text kept when no breakdown. |
| AC7 | PASS (unit) | Flat undated shape; null when absent or count 0. |
| AC8 | PASS (unit) | Absent fields omitted; legacy rendering kept. |
| AC9 | PASS | `src/config/api.js`, `package.json`, other tabs unchanged; no new params. |
| AC10 | PASS | `npm run check` green. |

## Findings (by severity)
1. `src/views/auth/signIn/index.jsx:204-214` - Low (scope) - The working tree has an unrelated sign-in change (locks
   `html`/`body` overflow). It is not in spec 010 or PROGRESS, and `lint:changed` picks it up with the 010 files. -
   Stage and commit only the 010 files for this feature. Track the sign-in change separately. (Also, its cleanup resets
   `body.style.overflow` to `""` instead of the previous value.)

## Open (not defects)
- T6 docs not done yet: `docs/API_CONTRACT.md` has no region-sales section, and the 004 cross-reference is missing. Do this
  via `/update-docs` now that the fields are confirmed.
- Browser checks and AC4/AC5 number check still need a staging login.
