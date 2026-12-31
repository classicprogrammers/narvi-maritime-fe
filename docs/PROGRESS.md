# Progress

The handoff file. The orchestrator rewrites it after every phase. After `/clear` or a crash, run `/resume`.
Keep it short: only open work. Full history up to 2026-12-30 is in `docs/PROGRESS_ARCHIVE.md`
(do not read it whole; search it for the feature number or topic you need).

## Current state (2026-12-31)
- No feature in progress. Work up to `73bc0bd` is committed; `staging`, `main`, `origin/staging` and `origin/main` all point to it.
- Archive entries saying "uncommitted", "not pushed" or "WAITING AT CP" predate that and are stale as to git state.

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
