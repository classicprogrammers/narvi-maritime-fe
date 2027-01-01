# Progress

The handoff file. The orchestrator rewrites it after every phase. After `/clear` or a crash, run `/resume`.
Keep it short: only open work. Full history up to 2026-12-30 is in `docs/PROGRESS_ARCHIVE.md`
(do not read it whole; search it for the feature number or topic you need).

## Current state (2026-12-31)
- No feature in progress. Work up to `73bc0bd` is committed; `staging`, `main`, `origin/staging` and `origin/main` all point to it.
- Archive entries saying "uncommitted", "not pushed" or "WAITING AT CP" predate that and are stale as to git state.

## Client sheet lines 61 + 62 (2027-01-01, browser-unverified)
- "Actual weight" replaces "Weight kgs" / "Weight" on stock screens, portal stock report and SL report; SL report has a "Total Summary" block (CBM, CW air/courier/road/LCL, weight). test:ci and build pass; lint counts unchanged (older errors).

## Client sheet line 66 item 5 (2027-01-01, browser-unverified)
- Selected totals popup also shows total value per currency. Not added to the clipboard text. Rest of line 66 (USD conversion) still needs discussion.

## Testing and release
- The user tests against a backend on a local IP, then updates the servers. Release timing is the user's call.

## Waiting on backend
- `ids` filter on GET /api/stock/list was ignored on 192.168.30.24:8017 (014 T10). Re-test when confirmed; frontend falls back to saved copies.

## Waiting on client
- SOA bank details / account numbers, export columns and overdue display (006, 017).
- "By Shipping Order" statistics view: which date to use (011).
- Margin % reported wrong: ask for an SO number and expected figures if it persists.
- Cost DB column view: Issued By, Client Case / Invoice Ref, Invoice Link were kept at the end, to confirm.
- Final-destination field on the portal (015 TB6).

## Not yet verified (may since have been resolved; check the archive)
- Many features were never checked in the browser (sign-in needed). Each archive section says which.
- 009 CI/PL Manual tab: verifier FAIL with a fix loop running was the last verdict recorded.
- 018 / 019: Biz Category values `others` / `innospec` to confirm with backend; no Biz Category filter on the invoice list.
- Review findings left open in `docs/qa/client-points-2026-12-22-review.md`.
- `npm run lint:changed` fails on older errors in StockForm, NewStockItem, Stocks, stockReportPdf, stockCreatePayload.

## Client sheet lines 52 + 55 (backend fixed, reported 2027-01-01; untested)

- Backend fixed DI sorting (52), CI/PL DI items and archived CI/PL re-sync (55), and the `ids` filter on stock list. Checked by code reading: no frontend change needed.
- Open: user to test; slow forms (line 68) not answered by backend; ask if archived CI/PLs that already lost items are restored.

## Lines 61/62/66.5: open review findings (2027-01-01)

- Fixed, uncommitted: remaining "Weight" labels (SO stock table, dimension popups) and SL PDF Total Summary page split.
- Open: actual weight not forced to 1 decimal; value saved as 0 may not count as missing; stock list headings/exports still say "KG"; CI/PL documents say "WEIGHT".
- Backend 2027-01-01: lost archived CI/PL items are not restored automatically (send list of forms for a one-off restore). Slow forms: send LIVE timings (endpoint, seconds).
