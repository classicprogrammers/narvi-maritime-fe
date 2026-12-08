# 010-team-dashboard-pic: Singapore / Greece dashboard by Invoice date + SO PIC

Status: Spec (awaiting CP1)
Branch: `staging` (no feature branch, user confirmed). No commits by the architect. The working tree holds other
uncommitted work; leave it as is.
Source: message from Igor Narvi: "Master ledger > Dashboard > Singapore / Greece. FY numbers are to be based on Invoice
date + PIC (name) from the SO." Team Singapore = Martin, Bali, Alexandra. Team Greece = Tasos, Amanta, Igor.
User decision: change the EXISTING "Singapore / Greece" tab (`?tab=regions`). Do not add a new tab.

## Goal
On Master Ledger > Dashboards > Singapore / Greece:
- each sales invoice counts in the FY and month of its **Invoice date** (`date_sales_invoice`);
- it counts for **Team Singapore** or **Team Greece** according to the **PIC (Person in Charge) of its shipping
  order**, not the invoice issuer or anything else.

The screen must say which rule it uses, and it must show which sales are not counted for either team and why.

## Research findings (current state)
1. **Who computes the numbers: the backend.** `RegionSalesTab.jsx` (`src/views/admin/ledger/dashboards/tabs/RegionSalesTab.jsx`)
   sends only the selected FYs (`getDashboardRegionSales({ fys })` -> `GET /api/ledger/dashboard/region-sales?fy=2024&fy=2025...`,
   `src/api/ledgerDashboard.js:389-421`, config key `LEDGER_DASHBOARD_REGION_SALES` in `src/config/api.js:75`). The
   response already has the money per FY and month (`fys[].months[{key, singapore_usd, greece_usd, unassigned_usd,
   total_usd}]`, `fys[].totals`). The frontend only places these figures on a Mar..Feb axis (`fyMonthKeys`,
   `fillBuckets` with `futureAsNull`) and adds up the totals. It does not bucket records itself.
2. **Which date and grouping the backend uses today: not documented.** Spec 004 (`docs/specs/004-ledger-dashboards.md`)
   says "the backend owns the Singapore/Greece rule". BQ1 asked "which field decides issued by? invoice creator, SO
   salesperson/responsible user, or something else?" and BQ5 asked which date is used. Neither answer was recorded:
   the "Backend answers (confirmed)" section covers only the response shape. `docs/API_CONTRACT.md` has no
   region-sales section at all. PROGRESS 004 also notes "Ask backend which field (agent vs issuer)". The current rule
   is therefore **unknown to the frontend**. It may be the invoice `issued_by` from feature 008, which is a different
   person field from SO PIC.
3. **What the SO exposes for PIC.** The shipping order field is `pic_new`, a link to a Person in Charge record that
   comes back as `{id, name}` (`src/views/admin/shipping-order/shippingOrderUtils.js:36,46,80-81` reads
   `pic_new | pic_id | pic`, and turns it into `pic_new` id + `pic_name`). The PIC master list is
   `GET /api/person/incharge/list` (`src/api/pic.js:7`, screen `/admin/configurations/pic`). The SO list filters by
   `pic_new` (repeated ids) and by `pic=empty|not_empty` (`src/api/shippingOrders.js:181-195`,
   `src/utils/shippingOrderListState.js:163`).
4. **The team mapping already exists in the frontend.** `src/utils/shippingOrderListState.js:13-14`:
   `SHIPPING_ORDER_DEFAULT_ATH_PIC_NAMES = ["Amanta","Igor","Tasos"]` (Greece/Athens) and
   `SHIPPING_ORDER_DEFAULT_SIN_PIC_NAMES = ["Alexandra","Bali","Martin"]` (Singapore). These are matched against PIC
   records by name, case-insensitively, by exact full name (`resolvePicIdsByNames`, `:16-25`). This is the same team
   split Igor gives.
5. **Ledger invoice rows** (`GET /api/ledger/invoice`, `src/utils/ledgerColumns.js:68`) have `date_sales_invoice`. No
   SO PIC field is documented on invoice rows, and the frontend has no way to compute team totals itself. Spec 004
   (Out of scope) also forbids computing dashboard figures on the client from list endpoints.
6. **Closest patterns to copy**:
   - the unassigned note in `RegionSalesTab.jsx:161-165`;
   - the "undated" note handling (`normalizeUndated`, `src/api/ledgerDashboard.js:80-95`, used by the period tabs);
   - the tolerant normaliser style in `normalizeRegionSalesByMonth` (`src/api/ledgerDashboard.js:344-387`);
   - the API tests in `src/api/ledgerDashboard.test.js`;
   - the pure util + sibling test layout in `src/utils/ledgerDashboardData.js` / `.test.js`.

## Decision: where the rule and the team mapping live
- **The backend owns the rule and the membership.** It picks the invoice date, follows invoice -> SO -> PIC, matches
  the PIC to a team and returns the figures per team. This keeps the 004 decision ("backend computes") and means the
  figures cannot change with the browser. **The backend must confirm this before any frontend code ships.**
- **The frontend keeps the names only for display.** It shows a caption like "Team Singapore: Alexandra, Bali,
  Martin". The names come from the response when the backend sends them (proposed `teams[].pic_names`). Otherwise
  the frontend falls back to the existing constants in `src/utils/shippingOrderListState.js:13-14`. Importing these
  constants means no second copy and no change to that file. Moving them to `src/constants/` would be a drive-by
  refactor (CLAUDE.md), so this spec does not do it.
- The frontend does NOT send the team names or PIC ids to the backend. No such parameter exists in the contract, and
  this spec does not invent one.

## BACKEND REQUEST MESSAGE (ready to send; nothing below is confirmed)
> Hi, about `GET /api/ledger/dashboard/region-sales` (Master Ledger > Dashboards > Singapore / Greece). The client
> wants the rule to be:
> - **Date**: the sales invoice's Invoice date (`date_sales_invoice`) decides the FY (starts 01 March) and the month.
> - **Team**: the PIC (`pic_new`) of the invoice's shipping order decides the team. Singapore = Martin, Bali, Alexandra.
>   Greece = Tasos, Amanta, Igor.
> - **Amount**: unchanged, Actual Sale = invoice `usd_amount`, cancelled invoices excluded.
>
> Questions:
> - BR1. Which date and person field does the endpoint use **today** (BQ1/BQ5 from feature 004 were never answered)?
>   Is it the invoice `issued_by`, the record creator, or the SO PIC?
> - BR2. Can you switch it to Invoice date + SO PIC as above? Same path, same `fy` params, same response shape?
> - BR3. Where should team membership live: hard-coded names, a field/tag on the PIC record, or a setting? Please match
>   by PIC record (id), or by name case-insensitively. Tell us which, and how you handle duplicates or near-duplicates
>   ("Alexandra" vs "Alexandra K.").
> - BR4. Please echo the membership in the response so the screen can show it, for example
>   `teams: [{ key: "singapore", label: "Singapore", pic_names: ["Alexandra","Bali","Martin"] }, { key: "greece", ... }]`.
> - BR5. Please split the unassigned amount into its reasons, per FY (and per month if cheap), for example
>   `totals.unassigned_breakdown: { no_so_usd, no_pic_usd, other_pic_usd }` plus `other_pics: [{ pic_id, pic, usd }]`.
>   The reasons are: no SO linked, SO without a PIC, and a PIC outside both teams.
> - BR6. Invoices without an Invoice date: please return `undated: { count, usd }` like the other dashboards do. We
>   assume they are excluded from the months.
> - BR7. An invoice linked to an MSO (multi shipping order), or to several SOs whose PICs differ: which PIC applies?
> - BR8. The PIC is read as it is now, not as it was on the invoice date. Please confirm that is acceptable to you.
>   (We are asking the client too.)

## Acceptance criteria
Criteria marked (B) need the backend change. They can only be verified against a backend that has confirmed and
deployed BR2.

- AC1. The tab key stays `regions` and the URL stays `?tab=regions`. The tab stays at the same position in
  `dashboardRegistry.js`, with the same FY multi-select and default FYs. The tab label changes only if the user
  answers Q5.
- AC2. Under the FY selector, or above the first chart, a muted caption reads: "Sales invoices by Invoice date, grouped
  by the PIC on the shipping order."
- AC3. Each chart panel title shows its team, and a muted member line sits under it: "Team Singapore: Alexandra, Bali,
  Martin" and "Team Greece: Amanta, Igor, Tasos". The names are sorted alphabetically. When the response has
  `teams[].pic_names`, those names are shown. Otherwise the frontend constants are shown. With fixtures, the util
  returns the response names when present and the constants when absent.
- AC4. (B) For one chosen month, the cell for Team Singapore equals the sum of `usd_amount` of the non-cancelled sales
  invoices whose Invoice date falls in that month and whose SO PIC is Martin, Bali or Alexandra. The same holds for
  Greece. Verify by hand against Invoice DB for at least one month with data. List the invoices with a date filter,
  then check each SO's PIC.
- AC5. (B) An invoice dated 28 Feb 2026 counts in FY 2025/26 Feb. An invoice dated 01 Mar 2026 counts in FY 2026/27
  Mar. (The frontend's `fyMonthKeys` already places them; the backend does the bucketing.)
- AC6. The unassigned note still shows when the unassigned total is above 0. When the backend sends a breakdown (BR5),
  the note lists only the parts above 0, for example "USD 1,200.00 not assigned to a team: USD 700.00 SO without PIC,
  USD 500.00 PIC outside both teams (Nikos USD 500.00)". The names come only from the response. Without a breakdown,
  the current one-line text stays.
- AC7. When the backend sends `undated` with a count above 0, a muted note reads "N invoices (USD x) without an Invoice
  date are not included". Nothing shows when `undated` is absent or 0.
- AC8. If the response lacks every new field (`teams`, breakdown, `undated`), the tab renders exactly as today, apart
  from the AC2/AC3 captions, with no error and no console error. Unit-tested on the normaliser.
- AC9. No new endpoints, params or dependencies. `src/config/api.js` is unchanged. The other dashboard tabs are
  unchanged.
- AC10. `npm run lint:changed` and `npm run test:ci` pass. `npm run check` fails only on the known old lint errors
  listed in PROGRESS (feature 011 note).

## Files
### Create
| Path | Purpose |
|---|---|
| `src/utils/ledgerDashboardTeams.js` | Pure helpers: `DASHBOARD_TEAMS` = `[{key:"singapore", label:"Singapore", fallbackPicNames: SHIPPING_ORDER_DEFAULT_SIN_PIC_NAMES}, {key:"greece", label:"Greece", fallbackPicNames: SHIPPING_ORDER_DEFAULT_ATH_PIC_NAMES}]` (imported, not copied); `teamMembers(teamKey, responseTeams)` -> sorted names (response first, else fallback, trimmed, de-duplicated case-insensitively); `teamMemberLine(teamKey, responseTeams)` -> "Team Singapore: Alexandra, Bali, Martin"; `buildUnassignedNote(unassigned, formatMoney)` -> string or null; `buildUndatedNote(undated, formatMoney)` -> string or null. |
| `src/utils/ledgerDashboardTeams.test.js` | See the unit-test notes below. |

### Modify
| Path | Change |
|---|---|
| `src/api/ledgerDashboard.js` | `getDashboardRegionSales`: also return `teams` (normalised `[{key,label,pic_names[]}]`, `[]` when absent), `unassigned: { total_usd, no_so_usd, no_pic_usd, other_pic_usd, other_pics[{pic_id,pic,usd}] }` (each part summed over the requested FYs, `null` when the backend sent no breakdown), and `undated` (via the existing `normalizeUndated`, `null` when absent). The existing fields and both legacy paths stay unchanged. Field names follow the backend answer to BR4-BR6, not this proposal. |
| `src/api/ledgerDashboard.test.js` | Add cases for the new fields: present, absent, wrapped in `result`, and numbers as strings. |
| `src/views/admin/ledger/dashboards/tabs/RegionSalesTab.jsx` | Add the rule caption (AC2), the member line per `RegionBlock` (AC3), the breakdown note (AC6) and the undated note (AC7), all through the new util. Titles follow the answer to Q5. Keep the component thin: no string building inline. |
| `src/views/admin/ledger/dashboards/dashboardRegistry.js` | Only if Q5 renames the tab label. The key stays `regions`. |
| `docs/specs/004-ledger-dashboards.md` | Under D5 and "Region sales (confirmed)", add one line: "Rule changed by 010: Invoice date + SO PIC; see docs/specs/010-team-dashboard-pic.md". Done in the docs task, not mid-coding. |
| `docs/API_CONTRACT.md` | Add a "Ledger dashboard: region-sales (Singapore / Greece)" section with the confirmed rule and fields. Done via `/update-docs` after the backend confirms. |

### Not modified
`src/utils/shippingOrderListState.js` (import only), `src/config/api.js`, SO screens, Invoice DB, other dashboard tabs.

## State & API changes
- No Redux or page-state changes. The sessionStorage shape (`narvi_ledger_dashboards_state`) is unchanged.
- Request unchanged: `GET /api/ledger/dashboard/region-sales?fy=<start year>` (repeated).
- Response: only the optional additions from BR4-BR6, and only once the backend confirms them. The rule change itself
  happens on the server and needs no frontend change to take effect.

## Unit-test notes (`src/utils/ledgerDashboardTeams.test.js`)
- `teamMembers("singapore", undefined)` -> `["Alexandra","Bali","Martin"]`. Greece -> `["Amanta","Igor","Tasos"]`.
- Response names win: `teamMembers("greece", [{key:"greece", pic_names:["igor ","Tasos","Amanta","Igor"]}])` ->
  trimmed and de-duplicated case-insensitively. The first spelling is kept and the list is sorted.
- Empty `pic_names` or an unknown team in the response falls back to the constants. An unknown team key -> `[]`.
- `teamMemberLine` text format, for each team.
- `buildUnassignedNote`:
  - total 0 or missing -> `null`;
  - total only -> the legacy text "USD x not assigned to Singapore or Greece", identical to today;
  - with a breakdown -> lists only the parts above 0, in the order no SO, no PIC, other PIC, with `other_pics` names
    in descending amount order (cap at 5, then "+N more").
- `buildUndatedNote`: `null` / count 0 -> `null`. Count 3 with USD -> "3 invoices (USD x) without an Invoice date are
  not included". Count 1 -> "1 invoice".
- API normaliser tests (in `ledgerDashboard.test.js`):
  - `teams` absent -> `[]`;
  - `unassigned` breakdown summed across 2 FYs;
  - breakdown absent -> parts `null`, `total_usd` as today;
  - `undated` absent -> `null`;
  - the old region-object shape still works.

## Edge cases
- **SO without PIC**: counted as unassigned, reason "SO without PIC" (BR5). Never put into a team by guessing.
- **PIC outside both teams** (other staff, former staff, a new hire): unassigned, reason "PIC outside both teams",
  named in the note when the backend sends `other_pics`.
- **Invoice without an SO**: unassigned, reason "no SO" (BR5). If the backend cannot tell this case apart, it is folded
  into the unassigned total.
- **Invoice without an Invoice date**: excluded from the months and reported via `undated` (BR6, AC7).
- **Name variants** ("Alexandra" vs "Alexandra K.", "Bali" typo, different case): the matching rule belongs to the
  backend (BR3). The frontend fallback constants are display only. A PIC record whose name does not exactly match
  shows up under "PIC outside both teams", which makes it visible rather than silently dropped.
- **PIC changed after invoicing**: the current SO PIC decides (BR8, Q4). Totals of past months can shift when someone
  changes a PIC.
- **MSO / multi-SO invoices**: the rule is unknown (BR7). Do not handle this in the frontend.
- **FY boundary / leap year**: unchanged frontend logic (`fyMonthKeys`, 004 T1 tests).
- **Future months in the current FY**: still gaps (`null`), unchanged.
- **Backend not yet switched**: the screen shows whatever rule the server uses. The AC2 caption would then be wrong.
  Mitigation: tasks T3-T4 (the caption) ship only after BR2 is confirmed live (see the gate in Tasks).

## Risks
- **R1. The current rule is unknown.** If it is already the SO PIC, the only change is the date (or nothing). If it is
  the invoice `issued_by` (feature 008), numbers will move noticeably once the rule changes, and the client should be
  told before they compare against old screenshots.
- **R2. Name-based membership is fragile.** Renaming a PIC record or adding a new team member moves money to
  "unassigned" without any error. A flag or field on the PIC record (BR3) is safer, but that is a backend decision.
- **R3. Two frontend copies of team intent.** The SO list ATH/SIN chips and this dashboard share the constants only
  because this spec imports them. If the backend owns membership and echoes it (BR4), the dashboard follows the
  backend, and the SO chips can still differ. Accepted for now; out of scope.
- **R4. Retroactive shifts.** With the current PIC (R8) used, history is not frozen.
- **R5. Browser verification needs a login and real data** (as for 004/011). AC4/AC5 cannot be checked by QA without
  them.

## Out of scope
- Any new endpoint or parameter, including sending team names or PIC ids from the frontend.
- A team/PIC filter or per-PIC breakdown chart. A per-PIC table could follow later if the backend returns per-PIC
  figures.
- Changing the SO list ATH/SIN preset chips or moving their constants.
- Other dashboard tabs (Turnover, Client Stats, etc.). They keep their own date rules.
- An editable team membership UI.
- Exports.

## Open questions for the user (each with a proposed default)
1. **Name matching**: match on the exact PIC name, case-insensitive (as the SO list ATH/SIN chips already do), or on
   the first name only ("Alexandra K." counts as Alexandra)? *Default:* exact PIC record name, case-insensitive. The
   backend should ideally match by PIC record, not free text.
2. **Spelling variants / duplicates**: are there several PIC records for the same person (old spellings, "Bali" vs
   another form)? If yes, which records belong to each team? *Default:* the user sends the list. Until then, only
   the six exact names count.
3. **SOs with no PIC, or a PIC outside both teams** (other staff, ex-staff): leave them out of both charts and show
   them as "not assigned", with the reason and the PIC name? *Default:* yes, show them in the unassigned note and
   never add them to a team.
4. **PIC changes over time**: is the current PIC on the SO fine, even if it changed after the invoice was issued?
   *Default:* yes, the current PIC.
5. **Naming**: keep the tab "Singapore / Greece" and the chart titles "To Singapore" / "To Greece", or rename them to
   "Team Singapore" / "Team Greece"? *Default:* tab label unchanged; chart titles "Team Singapore" / "Team Greece",
   with the member line under each.
6. **Invoices with no SO** or **no Invoice date**: excluded and reported in a note (AC6/AC7)? *Default:* yes.
7. **Sequencing**: send the backend message now, and build T1-T2 (utils + normaliser, unit-tested with fixtures)
   before the backend answers? *Default:* yes. T3-T4 (visible captions) wait until BR2 is confirmed live.

## Tasks
Each task ends with `npm run lint:changed` (on the touched files) and `npm run test:ci` passing. Commit only if the
user or the workflow step asks.

- **T0. Send the backend request message** (above). The orchestrator relays it; this is not a code task. Record the
  answers at the end of this spec under "Backend answers".
  *Verify:* answers to BR1-BR8 recorded. **Gate:** T3-T5 wait for BR2 to be confirmed. T1-T2 may start after CP2.
- **T1. Team util.** Create `src/utils/ledgerDashboardTeams.js` and its test, as described in Files and the unit-test
  notes. Import the two name constants from `utils/shippingOrderListState`.
  *Verify:* the new tests pass, and `shippingOrderListState.js` has no diff.
- **T2. API normaliser.** Extend `getDashboardRegionSales` in `src/api/ledgerDashboard.js` with `teams`, the
  `unassigned` breakdown and `undated`, using the field names from the backend answer (or the BR4-BR6 proposal if
  still unanswered, marked `// PROPOSED`). Add the cases to `ledgerDashboard.test.js`.
  *Verify:* all existing region-sales tests still pass unchanged, and the new tests pass.
- **T3. Captions in the tab.** In `RegionSalesTab.jsx`, add the rule caption (AC2) and a member line per block (AC3),
  and apply the Q5 titles. Also change the `dashboardRegistry.js` label if Q5 says so.
  *Verify:* by hand, with a login, on `?tab=regions`: caption, member lines and titles; the FY checkboxes behave as
  before.
- **T4. Unassigned and undated notes.** In `RegionSalesTab.jsx`, replace the inline unassigned text with
  `buildUnassignedNote` (AC6) and add `buildUndatedNote` (AC7).
  *Verify:* unit tests cover the text. By hand, the note matches the response; with no breakdown, the text is
  identical to today.
- **T5. Number check against Invoice DB** (QA, needs a login and the backend switched). Do AC4 for one month per team,
  plus AC5 around 28 Feb / 01 Mar if data exists.
  *Verify:* the figures match. Mismatches go back to the backend as a bug, not a frontend workaround.
- **T6. Docs.** Add the cross-reference line in 004, and the region-sales section in `docs/API_CONTRACT.md` via
  `/update-docs`. Update PROGRESS.
  *Verify:* the docs reflect the confirmed rule and fields only.

## Backend answers
Received (pasted by user): `GET /api/ledger/dashboard/region-sales` now follows the client's rule on staging after the upgrade. Same path, same `fy` params, same months and totals fields.
- BR2 CONFIRMED: invoice date decides FY and month; SO PIC decides team; amount = invoice USD amount; cancelled AND Bunker invoices excluded.
- BR8 CONFIRMED: PIC read as it is now, not as on the invoice date.
- BR1, BR3, BR4, BR5, BR6, BR7: NOT answered. `teams`, `unassigned_breakdown`, `other_pics`, `undated` stay `// PROPOSED`; screen must fall back (member lines from constants, legacy unassigned text, no undated note) when absent. Caption should mention that Bunker invoices are excluded.

### Backend answers, round 2 (pasted by user; live on staging after `narvi_ledger` upgrade + service restart)
- BR7: an invoice links to exactly one SO; counted once, in full, never split. PIC = that SO's PIC; for an MSO its own PIC (child orders ignored). SO without PIC -> unassigned.
- BR5 CONFIRMED as proposed: `unassigned_breakdown {no_so_usd, no_pic_usd, other_pic_usd}` on every month and on each FY `totals`; `other_pics [{pic_id, pic, usd}]` in each FY, highest first; `unassigned_usd` = sum of the three; `no_so_usd` normally 0. Unassigned = SO without PIC, PIC without team, or no SO.
- BR6 CONFIRMED: no-date invoices excluded from months; top-level `undated {count, usd}` (active, non-Bunker, no invoice date).
- BR3: matched by PIC record id; new "Ledger Team" field (Singapore/Greece) on each Person Incharge record; six names set once on upgrade by exact name (case/space-insensitive). "Alexandra K." stays unassigned (appears in other_pics) until a team is set. Renames keep team.
- BR4 CONFIRMED: `teams: [{key, label, pic_ids, pic_names}]`, names sorted alphabetically = what backend used. Backend asks frontend to REPLACE own constants with it.
- BR1: old rule used `issued_by_id` (fallback creator) -> user "Ledger Region"; never the SO PIC. Past numbers move to PIC split; monthly total sales unchanged.
