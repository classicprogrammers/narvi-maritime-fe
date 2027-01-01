export const isEmptyStockValue = (value) =>
    value == null || value === false || value === "";

export const parseStockValue = (value) => {
    if (isEmptyStockValue(value)) return null;
    const num = Number(String(value).replace(/,/g, "").trim());
    return Number.isFinite(num) ? num : null;
};

export const roundStockValue = (value) => {
    const num = parseStockValue(value);
    if (num == null) return null;
    return Math.round(num * 100) / 100;
};

/** Table / read-only display: 123 -> "123.00", empty -> "-" */
export const formatStockValueDisplay = (value) => {
    const num = roundStockValue(value);
    if (num == null) return "-";
    return num.toFixed(2);
};

/** Form input display after blur / load: 123 -> "123.00", empty -> "" */
export const normalizeStockValueForForm = (value) => {
    const num = roundStockValue(value);
    if (num == null) return "";
    return num.toFixed(2);
};

/** API payload: always a number rounded to 2 decimal places */
export const normalizeStockValueForSave = (value) => {
    const num = roundStockValue(value);
    return num == null ? 0 : num;
};

/**
 * Total value of stock items, one line per currency (amounts in different currencies are never
 * added together). missingCount = items without a value, which are in no total.
 */
export const sumStockValuesByCurrency = (items = []) => {
    const totals = new Map();
    let missingCount = 0;
    (Array.isArray(items) ? items : []).forEach((item) => {
        const value = parseStockValue(item?.value);
        if (value == null) {
            missingCount += 1;
            return;
        }
        const raw = item.currency_id || item.currency;
        const currency = String((typeof raw === "object" && raw ? raw.name : raw) || "No currency");
        totals.set(currency, (totals.get(currency) || 0) + value);
    });
    const rows = Array.from(totals, ([currency, total]) => ({ currency, total: roundStockValue(total) }))
        .sort((a, b) => a.currency.localeCompare(b.currency));
    return { rows, missingCount };
};
