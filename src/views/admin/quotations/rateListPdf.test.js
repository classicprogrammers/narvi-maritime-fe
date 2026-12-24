jest.mock("jspdf", () => ({ jsPDF: jest.fn() }));
jest.mock("utils/pdfCjkText", () => ({ autoTableCjk: jest.fn(), hasCjk: jest.fn(), needsCanvasText: jest.fn(), textCjk: jest.fn(), wrapTextLines: jest.fn() }));

import { buildPdfModel, GENERAL_TERMS_NOTICE } from "./rateListPdf";

describe("rateListPdf legal note", () => {
  const base = { title: "T", sections: [] };

  it("exports the notice text", () => {
    expect(GENERAL_TERMS_NOTICE).toContain("GENERAL TERMS AND CONDITIONS OF NARVI MARITIME PTE. LTD.");
    expect(GENERAL_TERMS_NOTICE).toContain("https://narvimaritime.com");
  });

  it("carries legalNote into the model when provided", () => {
    expect(buildPdfModel({ ...base, legalNote: GENERAL_TERMS_NOTICE }).legalNote).toBe(GENERAL_TERMS_NOTICE);
  });

  it("defaults legalNote to empty so other PDFs are unchanged", () => {
    expect(buildPdfModel(base).legalNote).toBe("");
  });
});
