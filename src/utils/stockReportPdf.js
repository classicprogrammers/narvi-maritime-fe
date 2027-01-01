import { jsPDF } from "jspdf";
import { autoTableCjk as autoTable } from "utils/pdfCjkText"; // autoTable that can print Chinese/Japanese/Korean text
import narviLetterheadPrint from "../assets/letterHead/NarviLetterhead.jpeg";
import { createStockItemApi, getStockListApi, updateStockItemApi } from "../api/stock";
import { findSavedDimensions, mergeSavedDimensionVw, resolveStockCwTotals } from "./stockDimensionVw";
import {
  buildStockSoIdM2O,
  getShippingOrderDisplayLabel,
} from "./shippingOrderListState";
import { formatDateDMY, formatDateTimeDMYFull } from "utils/dateFormat";

async function loadLetterheadOnPdf(doc) {
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
            doc.addImage(img, "JPEG", 0, 0, pageWidth, pageHeight);
            resolve();
        };
        img.onerror = reject;
        img.src = narviLetterheadPrint;
    });
}

import { formatStockStatusLabel, normalizeStockStatusKey } from "../constants/stockStatus";
import { formatStockDestinationDisplay } from "./stockDestinationOptions";
import {
    getStockViaHub1Display,
    getStockViaHub2Display,
    toStockLocationDisplayValue,
} from "./stockLocationOptions";
import { getDimensionVolumeCbm, sumDimensionsVolumeCbm, resolveTotalWeightKg } from "./stockVolume";
import {
    applyStockReportAttachmentOnStatusChange,
    isStockReportAttachment,
} from "./stockReportAttachmentsUi";
import { formatStockValueDisplay } from "./stockValue";
import { formatStockT1Display, STOCK_WARNING_HEADING } from "../constants/stockT1";
import { withPdfEmojiCells } from "./stockPdfEmoji";
import { clearUploadedPendingAttachmentsFromRow } from "./stockUpdatePayload";

export function formatStatusForPdf(status) {
    const key = normalizeStockStatusKey(status);
    if (!key) return "-";
    if (key === "arrived") return "Arrived under Customs";
    return formatStockStatusLabel(key);
}

/** Transition text for the header "From:" line, e.g. "Pending to Stock". */
export function resolveStatusChangeTransitionLabel(row) {
    const fromLabel = formatStatusForPdf(row.statusChangeFrom);
    const toLabel = formatStatusForPdf(row.statusChangeTo ?? row.stockStatus);

    if (fromLabel !== "-" && toLabel !== "-") {
        return `${fromLabel} to ${toLabel}`;
    }
    if (toLabel !== "-") {
        return toLabel;
    }
    if (fromLabel !== "-") {
        return fromLabel;
    }
    return "-";
}

function ensureDocNumberPrefix(val, prefix) {
    if (val == null || val === "" || val === false) return "-";
    const str = String(val).trim();
    if (!str) return "-";
    const re = new RegExp(`^${prefix}[- ]?`, "i");
    return re.test(str) ? str : `${prefix}-${str.replace(/^[- ]+/i, "")}`;
}

function clean(value) {
    return value != null && value !== false && String(value).trim() !== "" ? String(value) : "-";
}

function isFilledPdfValue(value) {
    if (value == null || value === false) return false;
    const text = String(value).trim();
    return Boolean(text) && text !== "-";
}

function formatMultilinePdf(value) {
    if (value == null || value === false) return "-";
    if (Array.isArray(value)) {
        const parts = value.map((entry) => String(entry ?? "").trim()).filter(Boolean);
        return parts.length ? parts.join(", ") : "-";
    }
    const text = String(value).replace(/\r?\n/g, ", ").trim();
    return text || "-";
}

function formatYesNoPdf(value) {
    if (value === true || value === "true" || String(value).trim().toLowerCase() === "yes") return "Yes";
    if (value === false || value === "false" || String(value).trim().toLowerCase() === "no") return "No";
    return "-";
}

function toFixedOrDash(value, digits = 3) {
    return value != null && value !== false && value !== "" && !Number.isNaN(Number(value))
        ? Number(value).toFixed(digits)
        : "-";
}

function formatStockNumberDisplay(item) {
    if (item.stock_number != null && String(item.stock_number).trim() !== "") {
        return String(item.stock_number).trim();
    }
    const id = item.stock_item_id ?? item.stock_id;
    if (id == null || id === "") return "-";
    const s = String(id).trim();
    if (/^SL/i.test(s)) return s;
    const num = parseInt(s, 10);
    if (!Number.isNaN(num)) return `SL${String(num).padStart(5, "0")}`;
    return s;
}

/**
 * Map an admin stock list item (API row) to the normalized row used by buildStockReportPdfDocument.
 * @param {object} item
 * @param {object} helpers
 * @param {(val: unknown) => string} helpers.getDisplayName
 * @param {(soId: unknown) => string} helpers.getSoNumberName
 * @param {(soNumber: unknown) => string} helpers.getSoNumberNameFromNumber
 * @param {(val: unknown) => string} helpers.ensureSoPrefix
 * @param {(status: unknown) => string} [helpers.getStatusLabel]
 * @param {(dateString: unknown) => string} helpers.formatDate
 */
export function mapAdminStockItemToPdfRow(item, helpers) {
    const {
        getDisplayName,
        getSoNumberName,
        getSoNumberNameFromNumber,
        ensureSoPrefix,
        getStatusLabel,
        formatDate,
    } = helpers;

    const statusRaw = item.stock_status;
    const stockStatusLabel = getStatusLabel ? getStatusLabel(statusRaw) : formatStatusForPdf(statusRaw);

    const soDisplay =
        item.so_id
            ? getSoNumberName(item.so_id)
            : item.stock_so_number
                ? getSoNumberNameFromNumber(item.stock_so_number)
                : ensureSoPrefix(item.so_number);

    const poNo =
        item.po_text != null && String(item.po_text).trim() !== ""
            ? String(item.po_text).replace(/\r?\n/g, ", ").trim()
            : "-";

    const firstEntryLocation = item.origin_text || "-";

    const destination = formatStockDestinationDisplay(item, "destination");

    const dims = Array.isArray(item.dimensions) ? item.dimensions : [];
    const pcsLines = dims.map((dim, lineIndex) => {
        const hasLwh =
            dim.length_cm != null &&
            dim.width_cm != null &&
            dim.height_cm != null &&
            String(dim.length_cm).trim() !== "" &&
            String(dim.width_cm).trim() !== "" &&
            String(dim.height_cm).trim() !== "";
        const lwh = hasLwh ? `${dim.length_cm} x ${dim.width_cm} x ${dim.height_cm}` : null;
        const pieceCbm = getDimensionVolumeCbm(dim);
        return {
            piece_name: `Piece ${lineIndex + 1}`,
            warehouse_ref: dim.warehouse_ref,
            lwh,
            length_cm: dim.length_cm,
            width_cm: dim.width_cm,
            height_cm: dim.height_cm,
            cbm: pieceCbm > 0 ? pieceCbm : (dim.volume_cbm ?? dim.volume_dim),
            vw: dim.cw_air_freight,
            weight: dim.weight_kg,
        };
    });

    const summedCbm = sumDimensionsVolumeCbm(dims);
    const backendTotalCbm =
        item.total_volume_cbm ?? item.volume_cbm ?? item.cbm_total ?? item.cbm;
    const totalVolumeCbmValue =
        summedCbm > 0 ? summedCbm : backendTotalCbm;

    const piecesCount =
        item.item ?? item.items ?? item.item_id ?? item.stock_items_quantity ?? (pcsLines.length ? pcsLines.length : "");

    const warehouseId =
        item.warehouse_text || item.warehouse_new || item.warehouse_id || item.stock_warehouse || item.warehouse || "-";

    const dateOnStock = clean(formatDate(item.date_on_stock));
    const firstEntryDate = clean(formatDate(item.first_entry_date || item.date_on_stock));

    return {
        vessel: clean(getDisplayName(item.vessel_id || item.vessel)),
        stockNumber: clean(formatStockNumberDisplay(item)),
        pic: clean(getDisplayName(item.pic_new || item.pic)),
        supplier: clean(getDisplayName(item.supplier_id || item.supplier)),
        reqNo: formatMultilinePdf(item.req_no ?? item.reqNo),
        poNo: clean(poNo),
        t1: formatStockT1Display(item.t_1 ?? item.t1),
        brandIssue: formatStockT1Display(item.brand_issue ?? item.brandIssue),
        warning: clean(item.warning),
        dgUnNumber: clean(item.dg_un ?? item.dg_un_number),
        boxes: clean(piecesCount),
        weight: clean(item.weight_kg ?? item.weight_kgs ?? item.weight),
        totalVolumeCbm: clean(totalVolumeCbmValue),
        totalCwAirFreight: clean(item.total_cw_air_freight ?? item.cw_air_freight_new),
        cwTotals: resolveStockCwTotals(dims, item),
        lwhText: formatMultilinePdf(item.lwh_text ?? item.lwhText),
        origin: clean(firstEntryLocation),
        location: clean(firstEntryLocation),
        firstEntryLocation: clean(firstEntryLocation),
        viaHub1: clean(getStockViaHub1Display(item)),
        viaHub2: clean(getStockViaHub2Display(item)),
        apDestination: clean(formatStockDestinationDisplay(item, "ap")),
        destination: clean(destination),
        stockStatus: clean(stockStatusLabel),
        soNumber: clean(soDisplay),
        currency: clean(getDisplayName(item.currency_id || item.currency)),
        value: formatStockValueDisplay(item.value),
        deliveryIrregularities: clean(item.delivery_irregularities),
        poRemarks: clean(item.po_remarks),
        extra: clean(item.extra ?? item.extra_2 ?? item.extra2),
        createDate: clean(item.create_date),
        writeDate: clean(item.write_date),
        dateOnStock,
        firstEntryDate,
        expReadyInStock: clean(formatDate(item.exp_ready_in_stock)),
        shippedDate: clean(formatDate(item.shipped_date)),
        deliveredDate: clean(formatDate(item.delivered_date)),
        daysOnStock: clean(item.days_on_stock),
        client: clean(getDisplayName(item.client_id || item.client)),
        clientAccess: formatYesNoPdf(item.client_access ?? item.clientAccess),
        locationHistory: Array.isArray(item.location_history) ? item.location_history : [],
        remarks: clean(item.remarks),
        internalRemark: clean(item.internal_remark ?? item.internalRemark),
        cancelText: clean(item.cancel_text ?? item.cancelText),
        siNumber: clean(ensureDocNumberPrefix(item.si_number, "SI")),
        siCombined: clean(ensureDocNumberPrefix(item.si_combined, "SIC")),
        diNumber: clean(ensureDocNumberPrefix(item.di_no, "DI")),
        shippingDoc: clean(item.shipping_doc),
        exportDoc: clean(item.export_doc),
        exportDoc2: clean(item.export_doc_2),
        pcsLines,
        pcsCount: piecesCount,
        warehouseId: clean(warehouseId),
        priority: clean(item.priority),
        vesselDestination: isFilledPdfValue(getDisplayName(item.vessel_destination))
            ? clean(getDisplayName(item.vessel_destination))
            : clean(item.vessel_destination_text),
        vesselEta: clean(formatDate(item.vessel_eta)),
    };
}

/**
 * Build a single-stock Stock Report PDF (letterhead + sections) matching the Narvi client template.
 * @param {object} row — shape produced by client stock normalization or mapAdminStockItemToPdfRow
 */
export async function buildStockReportPdfDocument(row) {
    const doc = new jsPDF({
        orientation: "portrait",
        unit: "pt",
        format: "a4",
        compress: true,
    });
    const contentLeft = 30;
    const contentTop = 150;

    try {
        await loadLetterheadOnPdf(doc);
    } catch (e) {
        console.error("Failed to load letterhead image for stock PDF:", e);
    }

    const vesselPart = row.vessel && row.vessel !== "-" ? row.vessel : "-";
    const clientPart = row.client && row.client !== "-" ? row.client : "-";
    const generatedAt = row.createDate && row.createDate !== "-" ? formatDateTimeDMYFull(row.createDate) : formatDateTimeDMYFull(new Date());
    const statusUpdatedAt = row.writeDate && row.writeDate !== "-" ? formatDateTimeDMYFull(row.writeDate) : generatedAt;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(`Stock report for the ${vesselPart}`, contentLeft, contentTop);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text(`Client Name: ${clientPart}`, contentLeft, contentTop + 18);

    doc.setFontSize(9);
    let headerY = contentTop + 36;
    doc.text(`Generated: ${generatedAt}`, contentLeft, headerY);
    headerY += 14;

    if (row.statusChangedBy && String(row.statusChangedBy).trim() && row.statusChangedBy !== "-") {
        doc.text(`Status updated by: ${clean(row.statusChangedBy)} (${statusUpdatedAt})`, contentLeft, headerY);
        headerY += 14;

        const transitionLabel = resolveStatusChangeTransitionLabel(row);
        if (transitionLabel !== "-") {
            doc.text(`From: ${transitionLabel}`, contentLeft, headerY);
            headerY += 14;
        }
    }

    const drawSectionHeader = (title, yPos) => {
        autoTable(doc, withPdfEmojiCells(doc, {
            startY: yPos,
            head: [[title]],
            body: [],
            theme: "plain",
            styles: { fontSize: 10, cellPadding: 5 },
            headStyles: { fillColor: [236, 238, 241], textColor: [33, 33, 33], fontStyle: "bold" },
            margin: { left: contentLeft, right: 24 },
        }));
        return (doc.lastAutoTable?.finalY || yPos) + 2;
    };

    const stockDetailsRows = [
        ["PO NO", clean(row.poNo), "Stock Number", clean(row.stockNumber)],
        ["Supplier", clean(row.supplier), "Status", clean(row.stockStatus)],
        ["Origin", clean(row.origin_text || row.origin || row.firstEntryLocation), "First Entry Date", clean(row.firstEntryDate)],
        ["Via HUB 1", clean(row.viaHub1), "Shipping docs", clean(row.shippingDoc)],
        ["Currency / Value", `${clean(row.currency)} ${clean(row.value)}`, "DG / UN Number", clean(row.dgUnNumber)],
        ["T-1", formatStockT1Display(row.t1), "BRAND ISSUE", formatStockT1Display(row.brandIssue)],
    ];

    let cursorY = drawSectionHeader("Stock Report details", headerY + 10);
    autoTable(doc, withPdfEmojiCells(doc, {
        startY: cursorY,
        body: stockDetailsRows,
        theme: "plain",
        styles: { fontSize: 9, cellPadding: { top: 4, right: 5, bottom: 4, left: 5 } },
        margin: { left: contentLeft, right: 24 },
        columnStyles: {
            0: { fontStyle: "bold", cellWidth: 115 },
            1: { cellWidth: 165 },
            2: { fontStyle: "bold", cellWidth: 115 },
            3: { cellWidth: 165 },
        },
    }));

    cursorY = (doc.lastAutoTable?.finalY || cursorY) + 10;
    cursorY = drawSectionHeader(STOCK_WARNING_HEADING, cursorY);
    autoTable(doc, {
        startY: cursorY,
        body: [[clean(row.warning)]],
        theme: "plain",
        styles: { fontSize: 9, cellPadding: 5 },
        margin: { left: contentLeft, right: 24 },
        columnStyles: {
            0: { cellWidth: 520 },
        },
    });

    cursorY = (doc.lastAutoTable?.finalY || cursorY) + 10;
    cursorY = drawSectionHeader("Remarks", cursorY);
    autoTable(doc, {
        startY: cursorY,
        body: [[clean(row.remarks)]],
        theme: "plain",
        styles: { fontSize: 9, cellPadding: 5 },
        margin: { left: contentLeft, right: 24 },
        columnStyles: {
            0: { cellWidth: 520 },
        },
    });

    cursorY = (doc.lastAutoTable?.finalY || cursorY) + 10;
    const pcsLines = Array.isArray(row.pcsLines) ? row.pcsLines : [];
    const pcsCountDisplay = clean(row.pcsCount || row.boxes || pcsLines.length || 0);
    const totalWeightDisplay = clean(row.weight);
    const totalCbmDisplay =
        toFixedOrDash(row.totalVolumeCbm, 3) !== "-"
            ? toFixedOrDash(row.totalVolumeCbm, 3)
            : clean(row.totalVolumeCbm);
    const pcsSectionTitle = `Pcs (${pcsCountDisplay}) — Actual weight: ${totalWeightDisplay} — Total volume (CBM): ${totalCbmDisplay}`;
    cursorY = drawSectionHeader(pcsSectionTitle, cursorY);

    const pcsRows = pcsLines.length
        ? pcsLines.flatMap((line, lineIndex) => {
            const idx = lineIndex + 1;
            const lwhStr = clean(
                line.lwh ||
                (line.length_cm != null && line.width_cm != null && line.height_cm != null
                    ? `${clean(line.length_cm)} x ${clean(line.width_cm)} x ${clean(line.height_cm)}`
                    : "-")
            );
            return [
                [`Piece ${idx}`, "", "L x W x H", lwhStr],
                ["CBM", clean(toFixedOrDash(line.cbm, 3)), "VW", clean(toFixedOrDash(line.vw, 2))],
                ["Actual weight", clean(toFixedOrDash(line.weight ?? line.weight_kg, 2)), "", ""],
            ];
        })
        : [
            ["L x W x H", "-", "CBM", clean(row.totalVolumeCbm)],
            ["VW", "-", "Actual weight", clean(row.weight)],
        ];

    autoTable(doc, {
        startY: cursorY,
        body: pcsRows,
        theme: "plain",
        styles: { fontSize: 9, cellPadding: 5 },
        margin: { left: contentLeft, right: 24, bottom: 24 },
        columnStyles: {
            0: { fontStyle: "bold", cellWidth: 110 },
            1: { cellWidth: 150 },
            2: { fontStyle: "bold", cellWidth: 110 },
            3: { cellWidth: 150 },
        },
    });

    cursorY = (doc.lastAutoTable?.finalY || cursorY) + 10;
    const cwTotals = row.cwTotals || {};
    const cwDisplay = (value) => clean(toFixedOrDash(value, 1));
    autoTable(doc, {
        startY: cursorY,
        // Heading and rows in one table so a page break cannot separate them.
        pageBreak: "avoid",
        head: [[{ content: "Total Summary", colSpan: 4 }]],
        headStyles: { fillColor: [236, 238, 241], textColor: [33, 33, 33], fontStyle: "bold", fontSize: 10 },
        body: [
            ["Total volume (CBM)", totalCbmDisplay, "Total CW Air Freight", cwDisplay(cwTotals.air)],
            ["Total CW Courier", cwDisplay(cwTotals.courier), "Total CW Road", cwDisplay(cwTotals.road)],
            ["Total CW LCL", cwDisplay(cwTotals.lcl), "Actual weight", totalWeightDisplay],
        ],
        theme: "plain",
        styles: { fontSize: 9, cellPadding: 5 },
        margin: { left: contentLeft, right: 24, bottom: 24 },
        columnStyles: {
            0: { fontStyle: "bold", cellWidth: 110 },
            1: { cellWidth: 150 },
            2: { fontStyle: "bold", cellWidth: 110 },
            3: { cellWidth: 150 },
        },
    });

    return doc;
}

/** Strip characters unsafe in common filesystems; normalize whitespace; cap length. */
function sanitizePdfFilenameSegment(value, maxLen = 150) {
    if (value == null || value === false) return "";
    const s = String(value).trim();
    if (s === "" || s === "-") return "";
    const without = s
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "")
        .replace(/\s+/g, " ")
        .trim();
    if (!without) return "";
    return without.length > maxLen ? without.slice(0, maxLen) : without;
}

/**
 * Legacy names: `stock-report SL00055 + vessel-1779347492336.pdf` → `SL00055 + vessel.pdf`
 */
export function normalizeLegacyStockReportFilename(filename) {
    if (filename == null || filename === "") return filename;
    let n = String(filename).trim();
    n = n.replace(/^stock-report\s+/i, "");
    const tsMatch = n.match(/^(.+)-(\d{10,})\.pdf$/i);
    if (tsMatch) {
        n = `${tsMatch[1]}.pdf`;
    }
    return n;
}

/**
 * Filename for stock report PDFs on status change, e.g. `SL00055 + testingg.pdf`.
 */
export function getStockReportPdfFilename(row) {
    let numPart = sanitizePdfFilenameSegment(row.stockNumber);
    if (!numPart) numPart = "stock";
    const vesselPart = sanitizePdfFilenameSegment(row.vessel);
    if (vesselPart) {
        return `${numPart} + ${vesselPart}.pdf`;
    }
    return `${numPart}.pdf`;
}

/**
 * Helpers for PDF row mapping on create/edit pages (resolve IDs via master lists).
 */
export function createStockPdfRowHelpers({
    clients = [],
    vessels = [],
    vendors = [],
    suppliers = [],
    pics = [],
    currencies = [],
    shippingOrders = [],
} = {}) {
    const supplierList = Array.isArray(vendors) && vendors.length ? vendors : suppliers || [];

    const getDisplayName = (val) => {
        if (val == null || val === false || val === "") return "-";
        if (typeof val === "object" && val !== null && val.name != null) return String(val.name);
        const id = String(val);
        const pick = (arr) => {
            if (!Array.isArray(arr)) return null;
            const x = arr.find((e) => String(e.id) === id);
            return x?.name != null ? String(x.name) : null;
        };
        return pick(clients) || pick(vessels) || pick(supplierList) || pick(pics) || pick(currencies) || id;
    };

    const ensureSoPrefix = (val) => {
        if (val == null || val === "" || val === false) return "-";
        const str = String(val).replace(/^SO[- ]?/i, "").trim();
        return str ? `SO-${str}` : "-";
    };

    const getSoNumberName = (soId) => {
        if (!soId) return "-";
        if (typeof soId === "object" && soId?.so_id != null) return `SO-${soId.so_id}`;
        if (typeof soId === "object" && soId?.name != null) return ensureSoPrefix(soId.name);
        if (typeof soId === "object" && soId?.id != null) return ensureSoPrefix(soId.id);
        const so = shippingOrders.find((s) => String(s.id) === String(soId));
        return so
            ? so.so_id != null
                ? `SO-${so.so_id}`
                : ensureSoPrefix(so.so_number || so.name || so.id)
            : ensureSoPrefix(soId);
    };

    const getSoNumberNameFromNumber = (soNumber) => {
        if (!soNumber) return "-";
        if (typeof soNumber === "object" && soNumber?.so_id != null) return `SO-${soNumber.so_id}`;
        if (typeof soNumber === "object" && soNumber?.name != null) return ensureSoPrefix(soNumber.name);
        if (typeof soNumber === "object" && soNumber?.id != null) return ensureSoPrefix(soNumber.id);
        const so = shippingOrders.find(
            (s) =>
                (s.so_id != null && String(s.so_id) === String(soNumber)) ||
                String(s.so_number || s.name || "") === String(soNumber) ||
                String(s.id) === String(soNumber)
        );
        return so
            ? so.so_id != null
                ? `SO-${so.so_id}`
                : ensureSoPrefix(so.so_number || so.name || soNumber)
            : ensureSoPrefix(soNumber);
    };

    const formatDate = (dateString) => (dateString ? formatDateDMY(dateString) : "-");

    const getStatusLabel = (status) => formatStatusForPdf(status);

    return {
        getDisplayName,
        getSoNumberName,
        getSoNumberNameFromNumber,
        ensureSoPrefix,
        getStatusLabel,
        formatDate,
    };
}

function totalVolumeFromDimensions(dimensions, fallback) {
    const sum = sumDimensionsVolumeCbm(dimensions);
    if (sum > 0) return sum;
    const f = parseFloat(fallback);
    return !Number.isNaN(f) && f > 0 ? f : fallback ?? "";
}

function pickFormRowValue(row, ...keys) {
    if (!row || typeof row !== "object") return undefined;
    for (const key of keys) {
        const value = row[key];
        if (value !== null && value !== undefined && value !== "" && value !== false) {
            return value;
        }
    }
    return undefined;
}

/** Ensure dimension rows carry computed CBM for PDF piece tables. */
export function normalizeDimensionsForPdf(dimensions = []) {
    if (!Array.isArray(dimensions)) return [];
    return dimensions.map((dim) => {
        const pieceCbm = getDimensionVolumeCbm(dim);
        return {
            ...dim,
            volume_cbm: pieceCbm > 0 ? pieceCbm : (dim.volume_cbm ?? dim.volume_dim ?? ""),
        };
    });
}

/**
 * Any stock form row (NewStockItem, StockForm, StockDBMainEdit) → API-like item for PDF mapping.
 * Reads all field name variants so status-change reports reflect the latest edited values.
 */
export function mapFormRowToAdminItemForPdf(row, helpers = {}) {
    if (!row || typeof row !== "object") return {};

    const dims = normalizeDimensionsForPdf(row.dimensions);
    const totalCbm = totalVolumeFromDimensions(dims, row.volumeCbm);
    const shippingOrders = helpers.shippingOrders || [];
    const soId = pickFormRowValue(row, "soId");
    const soM2O = buildStockSoIdM2O(soId, shippingOrders);
    const soDisplay = soM2O
        ? getShippingOrderDisplayLabel(
              shippingOrders.find((s) => String(s.id) === String(soId))
          )
        : "";

    const remarks = pickFormRowValue(row, "remarks");

    return {
        stock_item_id: pickFormRowValue(row, "stockItemId", "stockNumber"),
        stock_number: pickFormRowValue(row, "stockItemId", "stockNumber"),
        stock_id: row.stockId,
        stock_status: row.stockStatus,
        client_id: row.client,
        vessel_id: row.vessel,
        pic_new: row.pic,
        supplier_id: row.supplier,
        po_text: row.poNumber,
        req_no: pickFormRowValue(row, "reqNo", "req_no"),
        origin_text: row.origin_text,
        first_entry_location: row.origin_text,
        narvi_stock_via_hub1: toStockLocationDisplayValue(
            row.narviStockViaHub1,
            row.narviStockViaHub1Name
        ),
        narvi_stock_via_hub2: toStockLocationDisplayValue(
            row.narviStockViaHub2,
            row.narviStockViaHub2Name
        ),
        narvi_stock_ap_destination: toStockLocationDisplayValue(
            row.narviStockApDestination,
            row.narviStockApDestinationName
        ),
        narvi_stock_destination: toStockLocationDisplayValue(
            row.destinationId,
            row.destinationName
        ),
        warehouse_new: row.warehouseId,
        date_on_stock: pickFormRowValue(row, "dateOnStock"),
        first_entry_date: pickFormRowValue(row, "firstEntryDate", "dateOnStock"),
        exp_ready_in_stock: pickFormRowValue(row, "expReadyInStock", "exp_ready_in_stock"),
        shipped_date: pickFormRowValue(row, "shippedDate", "shipped_date"),
        delivered_date: pickFormRowValue(row, "deliveredDate", "delivered_date"),
        days_on_stock: pickFormRowValue(row, "daysOnStock", "days_on_stock"),
        create_date: pickFormRowValue(row, "slCreateDate", "slCreateDateTime", "create_date"),
        write_date: row.write_date,
        weight_kg: resolveTotalWeightKg(pickFormRowValue(row, "weightKgs", "weight_kg"), dims),
        volume_cbm: totalCbm,
        total_volume_cbm: totalCbm,
        total_cw_air_freight: pickFormRowValue(row, "cwAirfreight", "total_cw_air_freight", "cw_air_freight_new"),
        lwh_text: pickFormRowValue(row, "lwhText", "lwh_text"),
        item: pickFormRowValue(row, "item", "items"),
        items: pickFormRowValue(row, "items", "item"),
        stock_items_quantity: pickFormRowValue(row, "item", "items", "stock_items_quantity"),
        currency_id: row.currency,
        value: formatStockValueDisplay(row.value),
        t_1: pickFormRowValue(row, "t1", "t_1"),
        brand_issue: pickFormRowValue(row, "brandIssue", "brand_issue"),
        warning: pickFormRowValue(row, "warning"),
        dg_un: pickFormRowValue(row, "dgUn", "dg_un", "details"),
        extra: pickFormRowValue(row, "extra2", "extra", "extra_2"),
        so_id: soM2O,
        so_number: soDisplay || undefined,
        dimensions: dims,
        remarks,
        internal_remark: pickFormRowValue(row, "internalRemark", "internal_remark"),
        po_remarks: pickFormRowValue(row, "poRemarks", "po_remarks"),
        client_access: row.clientAccess,
        cancel_text: pickFormRowValue(row, "cancelText", "cancel_text"),
        si_number: row.siNumber,
        si_combined: row.siCombined,
        di_no: row.diNumber,
        shipping_doc: row.shippingDoc,
        export_doc: row.exportDoc,
        export_doc_2: row.exportDoc2,
        delivery_irregularities: row.deliveryIrregularities,
        priority: row.priority,
        vessel_destination: pickFormRowValue(row, "vesselDestination", "vessel_destination"),
        vessel_destination_text: pickFormRowValue(row, "vesselDestination", "vessel_destination_text"),
        vessel_eta: pickFormRowValue(row, "vesselEta", "vessel_eta"),
        location_history: Array.isArray(row.location_history) ? row.location_history : [],
    };
}

/** @deprecated Use {@link mapFormRowToAdminItemForPdf} */
export function mapMainDbEditRowToAdminItem(row, helpers = {}) {
    return mapFormRowToAdminItemForPdf(row, helpers);
}

/** @deprecated Use {@link mapFormRowToAdminItemForPdf} */
export function mapStandardFormRowToAdminItem(row, helpers = {}) {
    return mapFormRowToAdminItemForPdf(row, helpers);
}

function pickFirstObject(...candidates) {
    for (const candidate of candidates) {
        if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
            return candidate;
        }
    }
    return null;
}

function pickLineFromResponseCollection(collection, lineIndex) {
    if (!Array.isArray(collection) || collection.length === 0) return null;
    return collection[lineIndex] ?? collection[0] ?? null;
}

/** Read stock id / stock number from create or update API responses. */
export function extractStockLineFromSaveResponse(response, lineIndex = 0) {
    const result = response?.result ?? response;
    if (!result || typeof result !== "object") return null;

    const line = pickFirstObject(
        pickLineFromResponseCollection(result.stock_list, lineIndex),
        pickLineFromResponseCollection(result.lines, lineIndex),
        pickLineFromResponseCollection(result.updated, lineIndex),
        pickLineFromResponseCollection(result.created, lineIndex),
        pickLineFromResponseCollection(result.records, lineIndex),
        pickLineFromResponseCollection(result.items, lineIndex),
        pickLineFromResponseCollection(result.data?.stock_list, lineIndex),
        pickLineFromResponseCollection(result.data?.lines, lineIndex),
        pickLineFromResponseCollection(result.data?.created, lineIndex),
        pickLineFromResponseCollection(result.data, lineIndex),
        lineIndex === 0 ? result.data : null,
        lineIndex === 0 ? result : null
    );

    const scalarIdCandidates = [
        line?.record_id,
        line?.recordId,
        line?.id,
        line?.stock_id,
        line?.stockId,
        result.record_id,
        result.recordId,
        result.id,
        result.stock_id,
        result.stockId,
        Array.isArray(result.created_ids) ? result.created_ids[lineIndex] ?? result.created_ids[0] : null,
        Array.isArray(result.ids) ? result.ids[lineIndex] ?? result.ids[0] : null,
        Array.isArray(result.stock_ids) ? result.stock_ids[lineIndex] ?? result.stock_ids[0] : null,
        Array.isArray(result.created) &&
        (typeof result.created[lineIndex] === "number" || typeof result.created[lineIndex] === "string")
            ? result.created[lineIndex]
            : null,
        Array.isArray(result.data?.created_ids)
            ? result.data.created_ids[lineIndex] ?? result.data.created_ids[0]
            : null,
        Array.isArray(result.data?.ids) ? result.data.ids[lineIndex] ?? result.data.ids[0] : null,
        result.data?.record_id,
        result.data?.recordId,
        result.data?.id,
        result.data?.stock_id,
        result.data?.stockId,
    ];

    let stockId = null;
    for (const candidate of scalarIdCandidates) {
        if (candidate == null || candidate === false || candidate === "") continue;
        const n = Number(candidate);
        if (Number.isFinite(n)) {
            stockId = n;
            break;
        }
        const text = String(candidate).trim();
        if (text) {
            stockId = text;
            break;
        }
    }

    const stockNumberRaw =
        line?.stock_number ??
        line?.stock_item_id ??
        line?.stockNumber ??
        line?.stockItemId ??
        result.stock_number ??
        result.stock_item_id ??
        null;
    const stockItemId =
        stockNumberRaw != null && stockNumberRaw !== false ? String(stockNumberRaw).trim() : "";

    if (stockId == null && !stockItemId) return null;

    return {
        stockId: stockId != null && stockId !== false ? stockId : null,
        stockItemId,
        stock_number: stockItemId,
    };
}

export function mergeSavedStockIdsIntoRow(row, savedPatch) {
    if (!row || !savedPatch) return row;
    const merged = {
        ...row,
        ...(savedPatch.stockId != null && savedPatch.stockId !== false
            ? { stockId: savedPatch.stockId }
            : {}),
        ...(savedPatch.stockItemId
            ? { stockItemId: savedPatch.stockItemId, stockNumber: savedPatch.stockItemId }
            : {}),
    };
    // Pending files were included in this save — clear them and fingerprint so later
    // Saves (and the pending status PDF) do not re-upload the same attachments.
    return clearUploadedPendingAttachmentsFromRow(merged);
}

function assertStockSaveSucceeded(response) {
    const result = response?.result ?? response;
    if (!result || typeof result !== "object") {
        throw new Error("Failed to save stock item before PDF");
    }
    if (result.status === "error") {
        throw new Error(result.message || "Failed to save stock item before PDF");
    }
    if (Number(result.error_count) > 0) {
        const errorMessages = Array.isArray(result.errors)
            ? result.errors
                  .map((err) => err.message || `${err.field}: ${err.message || "Unknown error"}`)
                  .join("; ")
            : result.message || "Failed to save stock item before PDF";
        throw new Error(errorMessages);
    }
    if (result.status && result.status !== "success") {
        throw new Error(result.message || "Failed to save stock item before PDF");
    }
}

/**
 * Save a single stock form row before generating its status report PDF.
 * Returns identifiers from the API so the PDF can include the assigned stock number.
 */
export function createSaveRowBeforeStockReportPdf({ getLinePayload, formRowsRef }) {
    return async function saveRowBeforeStockReportPdf(rowIndex, rowSnapshot) {
        const refRow = formRowsRef?.current?.[rowIndex];
        const row = refRow ? { ...rowSnapshot, ...refRow } : { ...rowSnapshot };
        const canUpdate =
            row.stockId != null && row.stockId !== false && String(row.stockId).trim() !== "";
        const alreadyHasStockItemId =
            row.stockItemId != null &&
            row.stockItemId !== false &&
            String(row.stockItemId).trim() !== "";

        // Already created earlier (e.g. status-report PDF) but missing record id — never create again
        if (!canUpdate && alreadyHasStockItemId) {
            throw new Error(
                "Stock item was already created but is missing its internal id. Refresh and edit the record instead of creating a duplicate."
            );
        }

        const linePayload = getLinePayload(row, { isUpdate: canUpdate, rowIndex });
        const payload = { lines: [linePayload] };

        const response = canUpdate
            ? await updateStockItemApi(row.stockId, payload)
            : await createStockItemApi(payload);

        assertStockSaveSucceeded(response);

        const saved = extractStockLineFromSaveResponse(response, 0);
        const hasSavedStockId =
            saved?.stockId != null && saved.stockId !== false && String(saved.stockId).trim() !== "";

        if (hasSavedStockId) return saved;

        if (canUpdate) {
            return {
                stockId: row.stockId,
                stockItemId:
                    (saved?.stockItemId && String(saved.stockItemId)) ||
                    (row.stockItemId ? String(row.stockItemId) : ""),
                stock_number:
                    (saved?.stockItemId && String(saved.stockItemId)) ||
                    (row.stockItemId ? String(row.stockItemId) : ""),
            };
        }

        throw new Error("Stock item saved but no stock id was returned by the API");
    };
}

export function cloneStockFormRow(row) {
    if (!row || typeof row !== "object") return row;
    if (typeof structuredClone === "function") {
        try {
            return structuredClone(row);
        } catch {
            /* fall through */
        }
    }
    return JSON.parse(JSON.stringify(row));
}

function commitStockFormRow(formRowsRef, setFormRows, rowIndex, row) {
    const prev = Array.isArray(formRowsRef?.current) ? formRowsRef.current : [];
    const next = prev.map((existing, index) => (index === rowIndex ? row : existing));
    if (formRowsRef) formRowsRef.current = next;
    setFormRows(next);
}

function rowWithoutUnsavedStockReport(row) {
    if (!row) return row;
    return {
        ...row,
        attachments: (row.attachments || []).filter(
            (file) => !(file?.datas && isStockReportAttachment(file))
        ),
    };
}

/**
 * Confirm flow: save the row first. Generate the stock report only after the API returns an id,
 * then attach that PDF with a follow-up update.
 */
export function createManualStockReportGenerator({
    formRowsRef,
    setFormRows,
    setStockReportPdfLoadingRowIndex,
    setStockReportPhase,
    stockReportPdfHelpers,
    statusChangeActorName,
    toast,
    shippingOrders = [],
    saveRowBeforePdf,
}) {
    return async function generateStockReportManually(rowIndex, options = {}) {
        setStockReportPdfLoadingRowIndex(rowIndex);
        let reportApplied = false;
        let rowBeforeReport = null;
        try {
            let latestRow = formRowsRef?.current?.[rowIndex];
            if (!latestRow) {
                throw new Error("Stock row is no longer available.");
            }

            const previousStatus = latestRow.stockStatusPreviousForPayload || "";
            const newStatus = latestRow.stockStatus || "";

            if (!saveRowBeforePdf) {
                throw new Error("Cannot generate a stock report before the stock item is saved.");
            }

            // Save field changes only. The report PDF is not part of this request.
            latestRow = rowWithoutUnsavedStockReport(latestRow);
            commitStockFormRow(formRowsRef, setFormRows, rowIndex, latestRow);

            setStockReportPhase?.("saving");
            const savedPatch = await saveRowBeforePdf(rowIndex, latestRow);
            const returnedId = savedPatch?.stockId;
            if (returnedId == null || returnedId === false || String(returnedId).trim() === "") {
                throw new Error(
                    "The API did not return a stock id. The stock report was not generated."
                );
            }

            latestRow = mergeSavedStockIdsIntoRow(
                formRowsRef?.current?.[rowIndex] || latestRow,
                savedPatch
            );
            if (savedPatch.stockItemId) {
                latestRow = {
                    ...latestRow,
                    stockItemId: savedPatch.stockItemId,
                    stockNumber: savedPatch.stockItemId,
                };
            }
            commitStockFormRow(formRowsRef, setFormRows, rowIndex, latestRow);

            setStockReportPhase?.("generating");
            const adminItem = mapFormRowToAdminItemForPdf(latestRow, { shippingOrders });
            adminItem.stock_id = returnedId;
            // VW is calculated on save; read it back so the report matches Dimensions details.
            if (Array.isArray(adminItem.dimensions) && adminItem.dimensions.length) {
                try {
                    const savedResponse = await getStockListApi({
                        stock_item_id: savedPatch.stockItemId || latestRow.stockItemId,
                        page: 1,
                        page_size: 10,
                    });
                    adminItem.dimensions = mergeSavedDimensionVw(
                        adminItem.dimensions,
                        findSavedDimensions(savedResponse, returnedId)
                    );
                } catch (vwError) {
                    console.warn("Could not refresh VW for stock report:", vwError);
                }
            }
            if (savedPatch.stockItemId) {
                adminItem.stock_number = savedPatch.stockItemId;
                adminItem.stock_item_id = savedPatch.stockItemId;
            }

            const att = await buildStockReportPdfAttachmentForItem(adminItem, stockReportPdfHelpers, {
                changedByName: statusChangeActorName || "Unknown user",
                previousStatus,
                newStatus,
            });

            rowBeforeReport = formRowsRef?.current?.[rowIndex] || latestRow;
            latestRow = applyStockReportAttachmentOnStatusChange(rowBeforeReport, att);
            reportApplied = true;
            commitStockFormRow(formRowsRef, setFormRows, rowIndex, latestRow);

            const stockId = returnedId;
            const reportFile = {
                filename: att.filename,
                name: att.filename,
                mimetype: att.mimetype || "application/pdf",
                datas: att.datas,
            };
            const reportUpdateLine = {
                stock_id: stockId,
                attachments: [reportFile],
            };
            if (latestRow.stockItemId) {
                reportUpdateLine.stock_item_id = latestRow.stockItemId;
            }
            const reportDeletes = (latestRow.attachmentsToDelete || []).filter(
                (id) => id != null && id !== false && String(id).trim() !== ""
            );
            if (reportDeletes.length) {
                reportUpdateLine.attachment_to_delete = reportDeletes;
            }

            const response = await updateStockItemApi(stockId, { lines: [reportUpdateLine] });
            assertStockSaveSucceeded(response);

            latestRow = clearUploadedPendingAttachmentsFromRow(formRowsRef?.current?.[rowIndex] || latestRow);
            commitStockFormRow(formRowsRef, setFormRows, rowIndex, latestRow);

            if (!options.skipToast) {
                toast({
                    title: "Stock report generated",
                    description: "The stock item was saved and the report was attached.",
                    status: "success",
                    duration: 4000,
                    isClosable: true,
                });
            }
            return true;
        } catch (err) {
            if (reportApplied && rowBeforeReport) {
                commitStockFormRow(formRowsRef, setFormRows, rowIndex, rowBeforeReport);
            }
            console.error("Stock report PDF:", err);
            if (!options.skipToast) {
                toast({
                    title: "Could not generate stock report",
                    description: err?.message || "Please try again.",
                    status: "error",
                    duration: 5000,
                    isClosable: true,
                });
            }
            return false;
        } finally {
            setStockReportPdfLoadingRowIndex(null);
            setStockReportPhase?.("");
        }
    };
}

/**
 * Build a stock report PDF as an attachment object `{ filename, mimetype, datas }` for API payloads.
 * @param {object} [meta] — optional audit for status-change PDFs
 * @param {string} [meta.changedByName] — display name of user who changed status
 * @param {string} [meta.previousStatus] — raw previous stock_status value
 * @param {string} [meta.newStatus] — raw new stock_status value
 */
export async function buildStockReportPdfAttachmentForItem(adminItem, helpers, meta = {}) {
    const itemForPdf = { ...adminItem };
    if (meta.changedByName) {
        const statusChangeTime = formatDateTimeDMYFull(new Date());
        itemForPdf.write_date = statusChangeTime;
    }
    const pdfRow = mapAdminStockItemToPdfRow(itemForPdf, helpers);
    if (meta.changedByName) {
        pdfRow.statusChangedBy = meta.changedByName;
        pdfRow.statusChangeFrom = meta.previousStatus ?? "";
        pdfRow.statusChangeTo = meta.newStatus ?? adminItem.stock_status ?? "";
        pdfRow.writeDate = itemForPdf.write_date;
    }
    const doc = await buildStockReportPdfDocument(pdfRow);
    const dataUri = doc.output("datauristring");
    const comma = dataUri.indexOf(",");
    const datas = comma >= 0 ? dataUri.slice(comma + 1) : dataUri;
    const filename = getStockReportPdfFilename(pdfRow);
    return {
        filename,
        name: filename,
        mimetype: "application/pdf",
        datas,
    };
}
