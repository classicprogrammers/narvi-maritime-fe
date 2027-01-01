import { formatStockStatusLabel, normalizeStockStatusKey } from "../constants/stockStatus";

const isFilled = (value) => {
    if (value == null || value === false) return false;
    if (typeof value === "number") return true;
    return String(value).trim() !== "";
};

const hasRelation = (value) => isFilled(value);

const hasPositiveNumber = (value) => {
    if (!isFilled(value)) return false;
    const n = Number(value);
    return !Number.isNaN(n) && n > 0;
};

const hasPoOrReq = (row) => isFilled(row.poNumber) || isFilled(row.reqNo);

const hasDimensions = (row) => {
    if (hasPositiveNumber(row.volumeNoDim) || hasPositiveNumber(row.volumeCbm)) return true;
    if (hasPositiveNumber(row.lengthCm) && hasPositiveNumber(row.widthCm) && hasPositiveNumber(row.heightCm)) {
        return true;
    }
    if (isFilled(row.lwhText)) return true;
    return (Array.isArray(row.dimensions) ? row.dimensions : []).some(
        (dim) =>
            hasPositiveNumber(dim?.volume_cbm) ||
            hasPositiveNumber(dim?.volume_dim) ||
            (hasPositiveNumber(dim?.length_cm) && hasPositiveNumber(dim?.width_cm) && hasPositiveNumber(dim?.height_cm))
    );
};

const hasAttachments = (row) =>
    (Array.isArray(row.attachments) && row.attachments.length > 0) ||
    (Array.isArray(row.existingAttachments) && row.existingAttachments.length > 0);

const hasViaHub2OrApDestination = (row) =>
    hasRelation(row.narviStockViaHub2) || hasRelation(row.narviStockApDestination);

const hasWarehouseIdOrNa = (row) => isFilled(row.warehouseId);

/** Fields every status up to "stock" shares. */
const BASE = [
    ["Client", (r) => hasRelation(r.client)],
    ["Vessel", (r) => hasRelation(r.vessel)],
    ["PIC", (r) => hasRelation(r.pic)],
    ["Supplier", (r) => hasRelation(r.supplier)],
    ["REQ# or PO#", hasPoOrReq],
    ["Origin", (r) => isFilled(r.origin_text)],
    ["HUB 1", (r) => hasRelation(r.narviStockViaHub1)],
    ["Client Access", (r) => r.clientAccess === true || r.clientAccess === false],
];

const STOCK_FIELDS = [
    ...BASE,
    ["Warehouse ID (or N/A)", hasWarehouseIdOrNa],
    ["Date on Stock", (r) => isFilled(r.dateOnStock)],
    // Exception: sub-items of a combined shipment (one package, several POs) carry no PCS/Weight of their own;
    // the first line holds the totals, and a filled Warning explains the rest
    ["PCS — or fill in Warning ‼️⛔ (e.g. “part of combined shipment”)", (r) => hasPositiveNumber(r.item) || isFilled(r.warning)],
    ["Weight — or fill in Warning ‼️⛔ (e.g. “part of combined shipment”)", (r) => hasPositiveNumber(r.weightKgs) || isFilled(r.warning)],
    // Exception: dimensions that will never be available — allowed when Warning explains it
    [
        "Dimensions — or fill in Warning ‼️⛔ (e.g. “dimensions not available”)",
        (r) => hasDimensions(r) || isFilled(r.warning),
    ],
    // Exception: same for sub-items of a combined shipment; the value sits on the first line
    ["Value — or fill in Warning ‼️⛔", (r) => isFilled(r.value) || isFilled(r.warning)],
    ["Currency — or fill in Warning ‼️⛔", (r) => hasRelation(r.currency) || isFilled(r.warning)],
];

const REQUIREMENTS = {
    pending: BASE,
    stock: STOCK_FIELDS,
    on_shipping: [
        ...BASE,
        ["Via HUB 2 or AP Destination", hasViaHub2OrApDestination],
        ["SO number", (r) => hasRelation(r.soId)],
        ["SI number or SI Combined number", (r) => isFilled(r.siNumber) || isFilled(r.siCombined)],
    ],
    on_delivery: [
        ...BASE,
        ["Destination", (r) => hasRelation(r.destinationId)],
        ["SO number", (r) => hasRelation(r.soId)],
        ["DI Number", (r) => isFilled(r.diNumber)],
    ],
    in_transit: [
        ...BASE,
        ["PCS", (r) => hasPositiveNumber(r.item)],
        ["Actual weight", (r) => hasPositiveNumber(r.weightKgs)],
        // Exception: a filled Origin means the supplier ships to HUB 1 (usually by courier) without dimensions
        ["Dimensions", (r) => isFilled(r.origin_text) || hasDimensions(r)],
        ["Via HUB 2 or AP Destination", hasViaHub2OrApDestination],
        [
            "Shipping docs or Export Doc 1 or Export Doc 2",
            (r) => isFilled(r.shippingDoc) || isFilled(r.exportDoc) || isFilled(r.exportDoc2) || hasAttachments(r),
        ],
    ],
    released: [["Delivered Date", (r) => isFilled(r.deliveredDate)]],
    shipped: [["Shipped Date", (r) => isFilled(r.shippedDate)]],
    delivered: [["Delivered Date", (r) => isFilled(r.deliveredDate)]],
    cancelled: [["Cancel Reason", (r) => isFilled(r.cancelText)]],
};

// The STOCK "backdoor": without CI PL / DN documents the status may still be set, but Warning must explain why.
const stockDocsMissing = (row) => !hasAttachments(row);

/**
 * Returns one issue per row whose status requirements are not met:
 * { rowNumber, status, statusLabel, missing: string[] }.
 * Rows with no status (or a status without requirements, e.g. arrived/irregular) are skipped.
 * With `requireStockReport`, a row moved to Stock in this session (`stockReportRequired`) must also
 * have its Stock Report (SL Report) generated (`stockReportLocked`).
 */
export function getMissingStatusIssues(rows, { requireStockReport = false } = {}) {
    const issues = [];
    (Array.isArray(rows) ? rows : []).forEach((row, index) => {
        const status = normalizeStockStatusKey(row?.stockStatus);
        const checks = REQUIREMENTS[status];
        if (!checks) return;
        // Requirements were knowingly waived for this status ("Save anyway" with a reason); Stock is never waived
        if (status !== "stock" && row.statusWaived === status) return;

        const missing = checks.filter(([, ok]) => !ok(row)).map(([label]) => label);
        if (status === "stock" && stockDocsMissing(row) && !isFilled(row.warning)) {
            missing.push("Upload docs (CI PL or at least a DN) — or fill in Warning ‼️⛔ to explain what is missing");
        }
        if (requireStockReport && status === "stock" && row.stockReportRequired && !row.stockReportLocked) {
            missing.push("SL Report — click “Generate Stock Report” and confirm the preview");
        }
        if (missing.length > 0) {
            issues.push({ rowNumber: index + 1, status, statusLabel: formatStockStatusLabel(status), missing });
        }
    });
    return issues;
}

const NOTE_NEW_LINE = String.fromCharCode(10);
export const STATUS_WAIVER_NOTE_PREFIX = "Status set without:";

/**
 * Builds the Warning text after a "set/save anyway" override. A row keeps ONE status-waiver note:
 * the previous one (exact text, or any line starting with the prefix) is replaced, while everything
 * else the user typed in Warning is kept on its own lines.
 */
export function mergeStatusWaiverNote(existingWarning, newNote, previousNote = "") {
    let text = String(existingWarning || "");
    if (previousNote && text.includes(previousNote)) {
        text = text.replace(previousNote, "");
    }
    const kept = text
        .split(NOTE_NEW_LINE)
        .filter((line) => !line.trim().startsWith(STATUS_WAIVER_NOTE_PREFIX))
        .join(NOTE_NEW_LINE)
        .trim();
    return kept ? [kept, newNote].join(NOTE_NEW_LINE) : newNote;
}
