# Review: Client Tariffs PDF General Terms notice

Scope: `src/views/admin/quotations/rateListPdf.js`, `src/views/admin/quotations/client-tariffs.jsx`, and the new untracked `src/views/admin/quotations/rateListPdf.test.js`. Unrelated uncommitted christmas/auth work in the tree was not reviewed.

## Verdict: FAIL

The feature code is correct. `npm run check` fails because the new test suite cannot load.

## Findings (by severity)

1. `src/views/admin/quotations/rateListPdf.test.js:1` - **Blocker.** The suite fails to run with `ReferenceError: TextEncoder is not defined`. It imports `rateListPdf.js`, which loads the real `jspdf` (through `fast-png`/`iobuffer`), and jsdom has no `TextEncoder`. Result: `npm run check` reports 1 failed suite out of 77, so the build step never runs. Suggested fix: follow the pattern in `src/utils/pdfCjkText.test.js:1-2` and add `jest.mock("jspdf", () => ({ jsPDF: jest.fn() }));` and `jest.mock("jspdf-autotable", () => ({ __esModule: true, default: jest.fn() }));` at the top of the test file.

No other issues confirmed.

## Checks performed

- **Acceptance: Client Export and Import + DOB PDFs.** Both PDFs come from the one `handleExportPdf(shipmentType)` path. That path now passes `legalNote: GENERAL_TERMS_NOTICE` (`client-tariffs.jsx:450`), so both PDFs get the notice. Met.
- **Acceptance: last item on the final page.** The notice is drawn after the `footerBlocks` loop (`rateListPdf.js:290-302`), below the consignee and remarks. Nothing is drawn after it. Met.
- **Page breaks.** The notice uses the same overflow rule as the footer blocks (`nextY + height > pageHeight - 40`, then `addPage` + `drawLetterhead` + reset to `tableStartY`). `splitTextToSize` wraps it at `tableWidth`. The reserved height (`lines * 9 + 4`) is slightly more than jsPDF's 7pt line spacing (about 8.05pt), so the notice cannot run past the bottom margin. `drawLetterhead` skips pages that already have the letterhead. OK.
- **Model field.** `legalNote` defaults to `""` in `buildPdfModel` and is passed through unchanged. `usePdfPreview` passes the same model object to both preview and download, so the downloaded file matches the preview.
- **Other callers unaffected.** `typeTariffPdf.js:40` (Agent Tariffs) and `buildRateListPdfModel` (Rate List, `rate-list.jsx:985`) do not pass `legalNote`. It stays `""` and the `if (model.legalNote)` branch is skipped, so their output is unchanged.
- **Hard rules.** The diff is minimal (one exported constant, one optional parameter, one render block, one call-site prop). No new dependencies (`package.json` unchanged). No API calls added. No theme colors involved (this is jsPDF drawing). The notice text lives in a named constant.
- **Lint/build.** `eslint` on both changed files passes. `npm run build` passes when run on its own. `npm run test:ci`: 76/77 suites pass; the one failure is the finding above.
