// Text pasted from email / Word / chat often holds characters the jsPDF standard fonts cannot draw
// (they come out as garbage in the PDF). normalizePdfText swaps the ones with a safe plain
// equivalent; findUnsupportedChars lists what is still left so the user can fix it.
// Chinese / Japanese / Korean, Turkish, Greek, Cyrillic etc. are fine: pdfCjkText.js draws them with the
// browser's fonts.
// Characters are written as code points (not literals) so invisible ones stay readable in source.
import { needsCanvasText } from "./pdfCjkText";

const ch = (...codes) => String.fromCharCode(...codes);

// Regex character class from code points / [from, to] ranges
const charClass = (...items) =>
  new RegExp(
    "[" +
      items
        .map((item) => (Array.isArray(item) ? item : [item]).map((code) => ch(92) + "u" + code.toString(16).padStart(4, "0")).join("-"))
        .join("") +
      "]",
    "g"
  );

// Windows-1252 characters above Latin-1 that jsPDF standard fonts do draw
const WIN_ANSI_EXTRA = new Set(
  [
    0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152,
    0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a,
    0x0153, 0x017e, 0x0178,
  ].map((code) => ch(code))
);

// NBSP, thin/em/en spaces, ideographic space, tab
const SPACE_RE = charClass(0x00a0, 0x1680, [0x2000, 0x200a], 0x202f, 0x205f, 0x3000, 0x0009);
// soft hyphen, zero-width and direction marks, word joiner, BOM
const INVISIBLE_RE = charClass(0x00ad, [0x200b, 0x200f], [0x202a, 0x202e], [0x2060, 0x2064], [0x2066, 0x2069], 0xfeff);
const LINE_SEPARATOR_RE = charClass(0x2028, 0x2029);
// other control characters (tab and newline are handled above / kept)
const CONTROL_RE = charClass([0x0000, 0x0008], [0x000b, 0x001f], [0x007f, 0x009f]);

const REPLACEMENTS = [
  [charClass([0x2010, 0x2012], 0x2212), "-"], // non-breaking hyphen, figure dash, minus
  [charClass(0x2015), ch(0x2014)], // horizontal bar -> em dash
  [charClass(0x201b, 0x2032), "'"],
  [charClass(0x201f, 0x2033), '"'],
  [charClass(0x2023, 0x2027, 0x2043, 0x2219, 0x22c5, 0x25aa, 0x25ab, 0x25cf, 0x25e6), "-"], // odd bullets
  [charClass(0x2192), "->"],
  [charClass(0x2190), "<-"],
  [charClass(0x2194), "<->"],
  [charClass(0x21d2), "=>"],
];

export const normalizePdfText = (value) => {
  let text = String(value ?? "");
  try {
    text = text.normalize("NFC");
  } catch (_err) {
    /* keep as is */
  }
  text = text
    .replace(/\r\n?/g, "\n")
    .replace(LINE_SEPARATOR_RE, "\n")
    .replace(SPACE_RE, " ")
    .replace(INVISIBLE_RE, "")
    .replace(CONTROL_RE, "");
  REPLACEMENTS.forEach(([pattern, replacement]) => {
    text = text.replace(pattern, replacement);
  });
  return text;
};

const isSupportedChar = (char) => {
  const code = char.codePointAt(0);
  if (char === "\n") return true;
  if (code >= 0x20 && code <= 0x7e) return true;
  if (code >= 0xa0 && code <= 0xff) return true;
  if (WIN_ANSI_EXTRA.has(char)) return true;
  return needsCanvasText(char);
};

// -> unique characters the PDF cannot draw, in order of first appearance
export const findUnsupportedChars = (value) => {
  const found = [];
  Array.from(normalizePdfText(value)).forEach((char) => {
    if (!isSupportedChar(char) && !found.includes(char)) found.push(char);
  });
  return found;
};

// "char (U+2192)" style label for the warning
export const describeChar = (char) => {
  const hex = char.codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
  return `${char} (U+${hex})`;
};

// Result of pasting `pasted` over value[start..end]: normalized text and the new caret position
export const applyPasteToValue = (value, start, end, pasted) => {
  const current = String(value ?? "");
  const from = Number.isFinite(start) ? start : current.length;
  const to = Number.isFinite(end) ? end : from;
  const insert = normalizePdfText(pasted);
  return {
    value: current.slice(0, from) + insert + current.slice(to),
    caret: from + insert.length,
  };
};
