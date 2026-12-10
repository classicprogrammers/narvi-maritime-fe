# 014 Stock multi-vessel select: browser QA

Date: 2026-12-10. Tester: QA agent.

## Result: all browser ACs UNVERIFIED (blocked by login)

Dev server started via preview_start "web" (port 3000). Opening `/admin/stock-list/stocks` redirected to
`/auth/sign-in` (banner: "This is the staging environment."). The built-in browser has no session, and no test
credentials were provided. Per instructions, no credentials were guessed and nothing was written to staging.

| AC | Status | Evidence |
|---|---|---|
| 1 Select across two vessels, label "5 selected (3 on this page)" | UNVERIFIED | Redirected to sign-in; no session |
| 2 View Selected lists 5, Alert, no pagination | UNVERIFIED | Same |
| 3 Show All, same page, no new list call | UNVERIFIED | Same |
| 4 Edit Selected opens edit page with 5 rows in pick order | UNVERIFIED | Same |
| 5 Back returns with selection and View Selected kept | UNVERIFIED | Same |
| 6 F5 clears selection, filters restore | UNVERIFIED | Same |
| 7 Logout then login clears selection | UNVERIFIED | Same (also needs a login) |
| 8 Copy / exports output all 5 rows | UNVERIFIED | Same (also exports/clipboard) |
| 9 Tab 1 own selection, totals | UNVERIFIED | Same |
| 10 StockDB Main separate selection | UNVERIFIED | Same |
| 11 Missing ids Alert | UNVERIFIED | Gate off, cannot be shown; needs gate on |
| 12 Status Alert, Remove these | UNVERIFIED | Same login block |
| 13 500 cap toast, Edit disabled above 100 | UNVERIFIED | Same login block |
| 14 Filter change ends View Selected, sort keeps it | UNVERIFIED | Same |
| 15 Unticking last item ends View Selected | UNVERIFIED | Same |
| 16 No `ids` param in requests while gate off | UNVERIFIED in browser | Not observed in network. Code-level coverage is in the existing code QA report and the unit tests |
| 17 Unit tests and `npm run check` | Not re-run here | See `docs/qa/014-stock-multi-vessel-select-qa.md` |

Console and network on the sign-in page: not inspected beyond confirming that the page rendered. No bugs found.

## To unblock
The user provides a staging test account in chat, or logs in once in the preview browser. Note: Edit Selected
only navigates to the edit page and needs no save. Saves must be avoided. Exports and copy are client-side.

## Browser walk with a logged-in session (orchestrator, Chrome, localhost:3001, staging backend, read-only: no saves)
- AC1 PASS: ticked BELORIENT + CORAL on the first list; badge "2 SELECTED". 
- AC1/AC5 PASS: chose vessel ACHI (44 items); badge "2 SELECTED (0 ON THIS PAGE)"; ticked 1 ACHI row -> "3 SELECTED (1 ON THIS PAGE)".
- AC2 PASS: View Selected listed BELORIENT, CORAL, ACHI together; banner "Viewing 3 selected items from all searches. Filters are not applied." and "may be out of date" line (gate off).
- AC4 PASS (open only): Edit Selected opened Bulk Edit Stock Items (3) with all 3 vessels. Nothing was saved.
- AC5 PASS: browser Back kept the 3 selected and View Selected still on.
- Show All PASS: back to the ACHI search, "3 SELECTED (1 ON THIS PAGE)", 40 of 44 rows, no wait for a reload.
- AC16 PASS: 0 of 41 API requests since page load carried `ids`.
- NOT walked: tab "Stocklist view for clients" (AC9), StockDB Main, Clear Selection, reload/logout clearing (AC6/AC7), filter change ending View Selected (AC14), Edit Selected limit 100 / selection cap 500, alerts for missing/on-instruction/archived items, gate-on behaviour.
