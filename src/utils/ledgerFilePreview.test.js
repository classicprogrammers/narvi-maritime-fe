import { ledgerPreviewType, toLedgerFilePreview } from "./ledgerFilePreview";

describe("ledgerFilePreview", () => {
  beforeEach(() => {
    URL.createObjectURL = jest.fn(() => "blob:preview");
  });

  test("type comes from the file name", () => {
    expect(ledgerPreviewType("INV 1.PDF")).toBe("application/pdf");
    expect(ledgerPreviewType("scan.jpeg")).toBe("image/jpeg");
    expect(ledgerPreviewType("sheet.xlsx")).toBe("application/octet-stream");
    expect(ledgerPreviewType("page.html")).toBe("application/octet-stream");
    expect(ledgerPreviewType("")).toBe("application/octet-stream");
  });

  test("a PDF sent as octet-stream is previewed as PDF under the record's file name", () => {
    const response = { data: new Blob(["x"], { type: "application/octet-stream" }), filename: "server.bin" };
    const preview = toLedgerFilePreview(response, { filename: "a.pdf" });
    expect(preview).toMatchObject({
      fileUrl: "blob:preview",
      filename: "a.pdf",
      mimeType: "application/pdf",
      shouldRevoke: true,
    });
    expect(preview.blob.type).toBe("application/pdf");
  });

  test("throws when no file came back", () => {
    expect(() => toLedgerFilePreview({ data: null }, { filename: "a.pdf" })).toThrow("Could not load the file.");
  });
});
