# QA: Client Tariffs PDF - General Terms notice

Change: `GENERAL_TERMS_NOTICE` (7pt) printed last on the final page of Client Tariffs PDFs (Export, Import + DOB), after consignee/remarks. Agent Tariffs unchanged. No active spec; docs/TESTING.md checklist used.

## Automated
- `npm run test:ci`: PASS (77 suites, 683 passed, 4 skipped).
- `npm run build`: PASS.
- New test `src/views/admin/quotations/rateListPdf.test.js` (jspdf and pdfCjkText mocked): notice text/URL exported; `buildPdfModel` carries `legalNote`; defaults to `""` when omitted.

## Acceptance criteria
| Criterion | Result | Evidence |
|---|---|---|
| Client Tariffs Export PDF shows notice, last on final page, 7pt | UNVERIFIED (browser) | Code review: `client-tariffs.jsx` passes `legalNote`; `buildRateListPdf` draws it after footerBlocks at 7pt. Not seen rendered. |
| Client Tariffs Import + DOB PDF shows notice | UNVERIFIED (browser) | Same single code path (`legalNote` set in shared PDF builder call). |
| Notice goes on a new letterhead page if no room | UNVERIFIED | Code: `addPage` + `drawLetterhead` when `nextY + noteHeight > pageHeight - 40`. Not exercised. |
| Agent Tariffs PDFs unchanged | PASS (static + unit) | `agent-tariffs.jsx` not in diff and passes no `legalNote`; default `""` skips the block (unit test). Rendered PDF not compared. |
| Rate-list/other `buildPdfModel` callers unchanged | PASS (static + unit) | Same default `""`. |

## Browser walk
Not performed. The app needs login, `docs/TESTING.md` says to use an account the user provides in chat, and none was provided. I did not guess or fake credentials, and I did not start the dev server.

## Observations (no bugs confirmed)
- Risk to check manually: the notice text is drawn with plain `doc.text` and `wrapTextLines`/CJK helpers are not used. That is fine for this ASCII text.
- Check manually that `noteHeight` (9pt per line) leaves no overlap with the letterhead footer area on the last page.
- Manual steps once a login is available: open Client Tariffs, preview the PDF for Export and for Import + DOB, with and without remarks and consignee, and with a long table that fills the page. Then preview an Agent Tariffs PDF and confirm there is no notice.

## Bugs
None found.
