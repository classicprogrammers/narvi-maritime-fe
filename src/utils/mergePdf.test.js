import {
  buildMergeRequestBody,
  validateMergeIds,
  normalizeMergePreview,
  pickAttachmentIds,
  readMergeEcho,
  mergeExcludeChipTypes,
  parseMergeHeaders,
  mergeDownloadMessage,
} from "./mergePdf";

describe("mergePdf utils", () => {
  test("request body keeps only what is set", () => {
    expect(buildMergeRequestBody({ ids: ["1", 2], preset: "cipl" })).toEqual({ ids: [1, 2], preset: "cipl" });
    expect(buildMergeRequestBody({ ids: [1], attachmentIds: [5, 6], excludeTypes: ["msds"], preview: true, download: true })).toEqual({
      ids: [1],
      exclude_types: ["msds"],
      attachment_ids: [5, 6],
      preview: true,
      download: true,
    });
  });

  test("validates the selection size", () => {
    expect(validateMergeIds([])).toMatch(/at least one/i);
    expect(validateMergeIds(Array.from({ length: 101 }, (_, i) => i))).toMatch(/100/);
    expect(validateMergeIds([1, 2])).toBeNull();
  });

  test("normalises the preview", () => {
    const res = normalizeMergePreview({
      file_count: 2,
      page_count: 5,
      included: [{ attachment_id: 1, filename: "a.pdf", document_type: "invoice", pages: 2 }],
      skipped: [{ filename: "b.jpg", reason: "not a PDF" }],
    });
    expect(res).toMatchObject({ fileCount: 2, pageCount: 5 });
    expect(res.skipped).toHaveLength(1);
    expect(normalizeMergePreview(null)).toEqual({ fileCount: 0, pageCount: 0, included: [], skipped: [], documentTypes: [] });
  });

  test("sends attachment ids only when some files are unticked", () => {
    const included = [{ attachment_id: 1 }, { attachment_id: 2 }];
    expect(pickAttachmentIds(included, new Set([1, 2]))).toBeNull();
    expect(pickAttachmentIds(included, new Set([2]))).toEqual([2]);
  });

  test("reads the preset and excluded types echoed by the preview", () => {
    expect(readMergeEcho({ preset: "cipl", exclude_types: ["msds"] })).toEqual({ preset: "cipl", excludeTypes: ["msds"] });
    expect(readMergeEcho(null)).toEqual({ preset: null, excludeTypes: [] });
  });

  test("exclude chips: preview types plus the ones already left out, no duplicates", () => {
    const included = [{ document_type: "invoice" }, { document_type: "invoice" }, { document_type: "cipl" }, {}];
    expect(mergeExcludeChipTypes(included, ["msds", "cipl"])).toEqual(["invoice", "cipl", "msds"]);
  });

  test("parses merge headers", () => {
    expect(
      parseMergeHeaders({ "x-merge-files": "4", "x-merge-skipped": "1", "x-merge-not-available": "3" })
    ).toEqual({ fileCount: 4, skippedCount: 1, itemsWithoutPdf: 0, notAvailable: 3 });
    expect(parseMergeHeaders(undefined)).toMatchObject({ fileCount: null, skippedCount: 0 });
  });

  test("exclude chips use preview document_types when present", () => {
    const types = [{ key: "cipl", label: "CIPL", count: 2 }, { key: "msds", label: "MSDS", count: 1 }];
    expect(mergeExcludeChipTypes([{ document_type: "other" }], [], types)).toEqual(["cipl", "msds"]);
    expect(normalizeMergePreview({ document_types: types }).documentTypes).toEqual(types);
  });

  test("download message", () => {
    expect(mergeDownloadMessage({})).toEqual({ text: "Merged PDF downloaded.", hasWarnings: false });
    expect(mergeDownloadMessage({ notAvailable: 2 }).text).toBe("Merged PDF downloaded. 2 not available.");
  });
});
