import { applyPasteToValue, describeChar, findUnsupportedChars, normalizePdfText } from "./pdfSafeText";

jest.mock("jspdf", () => ({ jsPDF: jest.fn() }));
jest.mock("jspdf-autotable", () => ({ __esModule: true, default: jest.fn() }));

// code points instead of literals, so invisible characters are readable here
const ch = (...codes) => String.fromCharCode(...codes);
const NBSP = ch(0x00a0);
const NARROW_NBSP = ch(0x202f);
const THIN_SPACE = ch(0x2009);
const ZERO_WIDTH = ch(0x200b);
const BOM = ch(0xfeff);
const SOFT_HYPHEN = ch(0x00ad);
const BELL = ch(0x0007);
const LINE_SEP = ch(0x2028);
const NB_HYPHEN = ch(0x2011);
const MINUS = ch(0x2212);
const BLACK_CIRCLE = ch(0x25cf);
const ARROW = ch(0x2192);
const PRIME = ch(0x2032);
const CHECK = ch(0x2713);

describe("normalizePdfText", () => {
  test("keeps plain text and normal punctuation untouched", () => {
    const text = `MV TEST, AGENT: Smith & Co. ${ch(0x201c)}quoted${ch(0x201d)} ${ch(0x2013)} dash ${ch(0x2014)} ${ch(0x20ac)}5 ${ch(0x2026)}`;
    expect(normalizePdfText(text)).toBe(text);
  });

  test("turns odd spaces and tabs into a normal space", () => {
    expect(normalizePdfText(`a${NBSP}b${NARROW_NBSP}c${THIN_SPACE}d\te`)).toBe("a b c d e");
  });

  test("removes zero-width and control characters but keeps newlines", () => {
    expect(normalizePdfText(`a${ZERO_WIDTH}b${BOM}c${SOFT_HYPHEN}d${BELL}e\nf`)).toBe("abcde\nf");
  });

  test("normalizes line breaks", () => {
    expect(normalizePdfText(`a\r\nb\rc${LINE_SEP}d`)).toBe("a\nb\nc\nd");
  });

  test("maps hyphens, bullets, arrows and single prime quotes to plain text", () => {
    expect(normalizePdfText(`a${NB_HYPHEN}b ${MINUS} ${BLACK_CIRCLE} x ${ARROW} y ${PRIME}`)).toBe("a-b - - x -> y '");
  });

  test("handles null and undefined", () => {
    expect(normalizePdfText(null)).toBe("");
    expect(normalizePdfText(undefined)).toBe("");
  });
});

describe("findUnsupportedChars", () => {
  test("finds nothing for text the PDF can draw", () => {
    expect(findUnsupportedChars(`Caf${ch(0xe9)} ${ch(0x2013)} Z${ch(0xfc)}rich\n123 ${ch(0x5730, 0x5740)}`)).toEqual([]);
  });

  test("ignores characters that normalizePdfText fixes", () => {
    expect(findUnsupportedChars(`a${NBSP}b ${ARROW} c${ZERO_WIDTH}`)).toEqual([]);
  });

  test("lists symbols once, in order", () => {
    expect(findUnsupportedChars(`ok ${CHECK} done ${CHECK} ${ch(0x2605)}`)).toEqual([CHECK, ch(0x2605)]);
  });

  test("describes a character with its code point", () => {
    expect(describeChar(CHECK)).toBe(`${CHECK} (U+2713)`);
  });
});

describe("applyPasteToValue", () => {
  test("inserts cleaned text at the caret", () => {
    expect(applyPasteToValue("ab", 1, 1, `X${NBSP}Y`)).toEqual({ value: "aX Yb", caret: 4 });
  });

  test("replaces the selection", () => {
    expect(applyPasteToValue("abcd", 1, 3, "Z")).toEqual({ value: "aZd", caret: 2 });
  });

  test("appends when there is no selection info", () => {
    expect(applyPasteToValue("ab", undefined, undefined, "c")).toEqual({ value: "abc", caret: 3 });
  });
});
