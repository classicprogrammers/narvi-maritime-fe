# Review 010: Singapore / Greece dashboard by Invoice date + SO PIC

Date: 2026-12-08 (final re-verification). Verifier, read-only.
Scope: the 010 files in commit `84a1b18` on `staging`: `src/utils/ledgerDashboardTeams.js(+test)`,
`src/api/ledgerDashboard.js(+test)`, `src/views/admin/ledger/dashboards/tabs/RegionSalesTab.jsx`, `docs/API_CONTRACT.md`
(region-sales section), `docs/DECISIONS.md`, `docs/specs/004-ledger-dashboards.md` (D5 line), `docs/qa/010-*`.
SOA, soaState, signIn and email-signature changes are out of scope (other work).

Note: the work is now committed (`84a1b18`), so the working tree is clean and `git diff staging...HEAD` is empty. The
commit itself was reviewed (`git show 84a1b18`).

## Verdict: PASS

- `npm run check`: exit 0. test:ci 84 suites, 744 passed, 4 skipped. Build "Compiled successfully".
- `lint:changed` reported "No changed source files vs staging" because the work is committed, so it linted nothing.
  `npx eslint` was run directly on the 5 feature source files: clean (exit 0).
- `src/config/api.js`, `dashboardRegistry.js`, `shippingOrderListState.js` and `package.json` are not in the commit.
  No new endpoints, params or dependencies.

## Acceptance criteria
| AC | Result | Notes |
|---|---|---|
| AC1 | PASS (code) | Registry unchanged; key `regions`. |
| AC2 | PASS (code) | `RULE_CAPTION` (`RegionSalesTab.jsx:15-16`), plus the Bunker sentence the backend answer asked for. |
| AC3 | PASS (code, unit) | Titles "Team Singapore"/"Team Greece"; member line from `teams[].pic_names`, constants as fallback. |
| AC4, AC5 | UNVERIFIED | Backend-side. Needs a login and data (T5). |
| AC6 | PASS (unit) | Confirmed BR5 fields read from each FY's `totals`, summed across FYs; legacy text kept without a breakdown. |
| AC7 | PASS (unit) | Flat `{count, usd}` read; null when absent or 0. |
| AC8 | PASS (unit) | New keys omitted when absent; `unassigned` stays `{total_usd}`. |
| AC9 | PASS | See above. |
| AC10 | PASS | See above (eslint run directly). |

## Findings (by severity)
1. `src/utils/ledgerDashboardTeams.js:348-349` - Low - When the response has a team entry with an empty `pic_names`,
   the member line falls back to the six frontend constants. In BR3/BR4 the backend owns membership by PIC id and asked
   the frontend to replace its constants. A team with no PIC tagged would then show names the backend did not use,
   while that money is in "unassigned". This also contradicts `docs/API_CONTRACT.md:21` ("falls back ... only when
   absent"). The spec's unit-test notes asked for this fallback, so this needs a decision, not a silent change. -
   Fix: fall back only when the team entry is missing from `teams` (empty list -> "Team X: no PIC assigned"), and update
   the "empty names" test. Otherwise, reword the API_CONTRACT line to match the code.
2. `docs/specs/004-ledger-dashboards.md:472` - Low (docs) - The spec 010 Files table asks for the cross-reference under
   both D5 and "Region sales (confirmed)". Only D5 (`:131`) has it. - Fix: add one line under "Region sales (confirmed)"
   pointing to 010 and the new fields in `docs/API_CONTRACT.md`.

## Open (not defects)
- Browser checks (AC1-AC3, AC6-AC7 rendering) and the AC4/AC5 number check still need a staging login.
- After commit, `npm run lint:changed` lints nothing. Future re-verifications of committed work should run `npx eslint`
  on the feature files.
