# Review: FCO not selectable for HUB 1 (hub assignment dropdowns)

Scope: uncommitted diff on `staging` (2026-12-23) against HEAD 668d8ae. No spec or QA report exists for this side task; reviewed against the client requirement.

## Verdict: PASS (code review), with one live check needed before release

The live check is id compatibility, finding 1. Nothing was tested in a browser or against the backend in this review.

## Requirement check
- HUB 1/HUB 2 assignment uses the Configurations > Locations source: met in StockForm, NewStockItem, the Stocks inline row edit, and the stock report modal opened from both forms. The first 100 locations load; the rest are reached by typing (server search).
- Filter dropdowns unchanged: met. Stocks filters still use `useStockDestinationOptions(stockViewOptionFilters)` and its setters.
- Saved ids: payload code is unchanged and still sends the selected option's numeric id. Correct only if both endpoints share ids (finding 1).
- Labels: met. StockForm now stores the hub name with the id, so the label survives when the search resets. NewStockItem and Stocks already pin names.

## Checks run
- `npm run check`: FAILS at lint, so it stops before tests and build. ESLint totals match HEAD: NewStockItem 30, StockForm 121, Stocks 90. The two new hook files are clean.
- Unit tests, run separately: 117 suites passed; 1019 tests passed, 4 skipped.
- `npm run build`, run separately: completed.

## Findings
1. Medium, unverified risk: `src/hooks/useStockHubOptions.js:20` - hub ids now come from `GET /api/stock/list/locations`, previously from `narvi_stock_via_hub1/2_options` of `POST /api/stock/list/options`. Nothing in the repo proves they are the same records. If they differ, a wrong hub would be saved. Fix: before release, compare the id of one location in both responses, then save FCO as HUB 1, reload and confirm it shows FCO.
2. Low: `docs/API_CONTRACT.md` - `GET /api/stock/list/locations` (`search`, `page`, `page_size`) is not documented. It is not invented: `src/api/stockListLocations.js` and the Locations screen already use it. Fix: add it once finding 1 is confirmed.
3. Low, same behavior as before this change: `src/views/admin/stock-list/Stocks.jsx:1116` - hub search text lives in the page-level hook. If a user types a search with no match and cancels the edit, the next edit loads with that old query, and an empty hub field can open on "No options found" until they type. Fix (optional): reset the hub queries when `enabled` becomes false.
