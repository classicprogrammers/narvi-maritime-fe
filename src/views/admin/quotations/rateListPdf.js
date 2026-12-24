import { jsPDF } from "jspdf";
import { autoTableCjk as autoTable, hasCjk, needsCanvasText, textCjk, wrapTextLines } from "utils/pdfCjkText"; // autoTable that can print Chinese/Japanese/Korean text
import narviLetterheadPrint from "../../../assets/letterHead/NarviLetterhead.jpeg";
import { chargeCategoryLabel } from "../../../utils/rateListForm";
import { formatDateTimeDMYFull } from "utils/dateFormat";

const CONTENT_LEFT = 30;
const CONTENT_TOP = 160;
const CONTENT_RIGHT = 24;
const PDF_TABLE_BORDER_COLOR = [51, 51, 51];
const PDF_TABLE_BORDER_WIDTH = 0.5;
const PDF_TABLE_HEAD_STYLES = {
  fillColor: [255, 255, 255],
  textColor: [0, 0, 0],
  fontStyle: "bold",
  lineColor: PDF_TABLE_BORDER_COLOR,
  lineWidth: PDF_TABLE_BORDER_WIDTH,
};
const PDF_TABLE_BODY_STYLES = {
  fillColor: [255, 255, 255],
  lineColor: PDF_TABLE_BORDER_COLOR,
  lineWidth: PDF_TABLE_BORDER_WIDTH,
};

/** Contractual notice printed in small type at the bottom of the Client Tariffs PDFs. */
export const GENERAL_TERMS_NOTICE =
  "All business conducted by Narvi Maritime Pte. Ltd. is on the basis that the GENERAL TERMS AND CONDITIONS OF NARVI MARITIME PTE. LTD. apply. A copy of the GENERAL TERMS AND CONDITIONS OF NARVI MARITIME PTE. LTD. can be found at https://narvimaritime.com and can be provided upon request.";

function displayPdfValue(value) {
  if (value === false || value == null || String(value).trim() === "") return "-";
  return String(value);
}

function formatRateTypeValue(value) {
  if (value === false || value == null || String(value).trim() === "") return "-";
  const key = String(value).trim();
  if (key === "general") return "General";
  if (key === "client_specific") return "Client Specific";
  return key;
}

function formatRateCostValue(item) {
  const rate = item?.rate_float;
  if (rate === false || rate == null || String(rate).trim() === "") return "-";
  return String(rate);
}

export function mapRateItemForPdf(item = {}) {
  return {
    rateType: formatRateTypeValue(item.rate_type),
    location: displayPdfValue(item.location_text || item.location),
    agent: displayPdfValue(item.agent_id?.name || item.agent_text || item.agent),
    client: displayPdfValue(item.client_id?.name || item.client_name || item.client),
    groupName: displayPdfValue(item.import_group),
    rateName: displayPdfValue(item.rate_name),
    chargeCategory: displayPdfValue(chargeCategoryLabel(item.charge_category, item.charge_category_label)),
    rateText: displayPdfValue(item.rate_text),
    rateCalculation: displayPdfValue(item.rate_calculation),
    rateCost: formatRateCostValue(item),
    rateFixed: displayPdfValue(item.fixed_sales_rate),
  };
}

export function sortRateRowsForPdf(rows = []) {
  return [...rows].sort((a, b) => {
    const location = String(a.location).localeCompare(String(b.location));
    if (location !== 0) return location;
    const agent = String(a.agent).localeCompare(String(b.agent));
    if (agent !== 0) return agent;
    return String(a.rateName).localeCompare(String(b.rateName));
  });
}

/**
 * Every PDF is described by one model: a title, optional scope line, one or more table
 * sections ({ title?, head, body }) and optional free-text footer blocks.
 */
export function buildPdfModel({
  title,
  scopeLabel = "",
  sections,
  footerBlocks = [],
  legalNote = "",
  filenameSuffix = "report",
  currencyLabel = "",
  tariffHeader = false,
}) {
  return {
    title,
    scopeLabel,
    sections,
    footerBlocks: footerBlocks.filter((block) => String(block || "").trim()),
    legalNote,
    filenameSuffix,
    currencyLabel,
    tariffHeader,
    generatedAt: formatDateTimeDMYFull(new Date()),
    rowCount: sections.reduce((total, section) => total + section.body.length, 0),
  };
}

export function buildRateListPdfModel({ items = [], scopeLabel = "" } = {}) {
  const rows = sortRateRowsForPdf(items.map(mapRateItemForPdf));
  return buildPdfModel({
    title: "Rate List Export",
    scopeLabel,
    sections: [
      {
        head: ["Rate Type", "Location", "Client", "Agent", "Rate Name", "Rate Text", "Rate Cost", "Sales"],
        body: rows.map((row) => [
          row.rateType,
          row.location,
          row.client,
          row.agent,
          row.rateName,
          row.rateText,
          row.rateCost,
          row.rateFixed,
        ]),
      },
    ],
    filenameSuffix: "cost-and-fixed",
  });
}

let letterheadCache = null;

/** Loads the letterhead once per session, retrying a failed image load so a PDF never goes out without it. */
export async function loadLetterheadDataUrl() {
  if (letterheadCache) return letterheadCache;
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop
      letterheadCache = await readLetterheadDataUrl();
      return letterheadCache;
    } catch (error) {
      lastError = error;
      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
  throw lastError;
}

function readLetterheadDataUrl() {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas unavailable"));
        return;
      }
      ctx.drawImage(img, 0, 0);
      resolve(canvas.toDataURL("image/jpeg"));
    };
    img.onerror = reject;
    img.src = narviLetterheadPrint;
  });
}

export async function buildRateListPdf(model) {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const tableWidth = pageWidth - CONTENT_LEFT - CONTENT_RIGHT;
  // The tariff header is Title, company name, Generated, Currency, a blank line, then the tables.
  const tableStartY =
    CONTENT_TOP + 38 + (model.tariffHeader ? 12 + (model.currencyLabel ? 12 : 0) : 0);

  let letterheadDataUrl = null;
  // A page gets the letterhead once: drawing it again would paint over the text already on the page.
  const letterheadPages = new Set();
  const drawLetterhead = () => {
    if (!letterheadDataUrl) return;
    const pageNumber = doc.internal.getCurrentPageInfo().pageNumber;
    if (letterheadPages.has(pageNumber)) return;
    letterheadPages.add(pageNumber);
    doc.addImage(letterheadDataUrl, "JPEG", 0, 0, pageWidth, pageHeight);
  };

  try {
    letterheadDataUrl = await loadLetterheadDataUrl();
    drawLetterhead();
  } catch (error) {
    console.error("Failed to load letterhead for rate list PDF:", error);
    // A tariff sent to a client must carry the letterhead, so fail visibly instead of printing without it.
    throw new Error("Could not load the Narvi letterhead. Please try again.");
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(
    model.tariffHeader
      ? model.title
      : `${model.title} (${model.rowCount} record${model.rowCount === 1 ? "" : "s"})`,
    CONTENT_LEFT,
    CONTENT_TOP
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  let metaY = CONTENT_TOP + 14;
  if (model.scopeLabel) {
    doc.text(model.scopeLabel, CONTENT_LEFT, metaY);
    metaY += 12;
  }
  doc.text(`Generated: ${model.generatedAt}`, CONTENT_LEFT, metaY);
  if (model.currencyLabel) {
    metaY += 12;
    doc.text(model.currencyLabel, CONTENT_LEFT, metaY);
  }

  const tableOptions = {
    theme: "grid",
    styles: {
      fontSize: 7,
      cellPadding: 2,
      overflow: "linebreak",
      valign: "top",
      lineColor: PDF_TABLE_BORDER_COLOR,
      lineWidth: PDF_TABLE_BORDER_WIDTH,
    },
    headStyles: PDF_TABLE_HEAD_STYLES,
    bodyStyles: PDF_TABLE_BODY_STYLES,
    margin: { top: tableStartY, left: CONTENT_LEFT, right: CONTENT_RIGHT, bottom: 24 },
    tableWidth,
    pageBreak: "auto",
    rowPageBreak: "avoid",
    showHead: "everyPage",
    // Must run BEFORE the page's rows are drawn: the letterhead is a full-page image and
    // would otherwise paint over the table, leaving blank pages after the first.
    willDrawPage: (hookData) => {
      if (hookData.pageNumber > 1) drawLetterhead();
    },
  };

  let nextY = tableStartY;
  model.sections.forEach((section) => {
    if (section.title) {
      if (nextY > pageHeight - 80) {
        doc.addPage();
        drawLetterhead();
        nextY = tableStartY;
      }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text(section.title, CONTENT_LEFT, nextY);
      nextY += 8;
    }
    autoTable(doc, { ...tableOptions, startY: nextY, head: [section.head], body: section.body });
    nextY = doc.lastAutoTable.finalY + 16;
  });

  // Free-text blocks (consignee, remarks) go under the last table, wrapping to a new page if needed.
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  model.footerBlocks.forEach((block) => {
    const text = String(block);
    // Chinese / Japanese / Korean text (e.g. in the remarks) cannot be printed with the built-in font: wrap it
    // by hand (a CJK character is one em wide) and draw each line with textCjk.
    const cjk = needsCanvasText(text);
    const fontSize = doc.getFontSize();
    const measure = (value) =>
      Array.from(value).reduce((width, char) => width + (hasCjk(char) ? fontSize : doc.getTextWidth(char)), 0);
    const lines = cjk
      ? text.split(/\r?\n/).flatMap((line) => wrapTextLines(line, tableWidth, measure))
      : doc.splitTextToSize(text, tableWidth);
    const blockHeight = lines.length * 11 + 10;
    if (nextY + blockHeight > pageHeight - 40) {
      doc.addPage();
      drawLetterhead();
      nextY = tableStartY;
    }
    if (cjk) lines.forEach((line, index) => textCjk(doc, line, CONTENT_LEFT, nextY + index * 11));
    else doc.text(lines, CONTENT_LEFT, nextY);
    nextY += blockHeight;
  });

  // Small-print legal notice, last on the final page.
  if (model.legalNote) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    const noteLines = doc.splitTextToSize(String(model.legalNote), tableWidth);
    const noteHeight = noteLines.length * 9 + 4;
    if (nextY + noteHeight > pageHeight - 40) {
      doc.addPage();
      drawLetterhead();
      nextY = tableStartY;
    }
    doc.text(noteLines, CONTENT_LEFT, nextY);
  }

  return doc;
}

export function getRateListPdfFilename(model) {
  const dateTag = new Date().toISOString().slice(0, 10);
  const scopePart = model.scopeLabel
    ? `-${String(model.scopeLabel).replace(/[^w.-]+/g, "-").replace(/-+/g, "-")}`
    : "";
  return `rate-list-${model.filenameSuffix}${scopePart}-${dateTag}.pdf`;
}

