// Excel export of the Cost DB / Invoice DB lists: every record matching the list filters, or the ticked ones.
import * as XLSX from "xlsx";
import { isLedgerCancelled, ledgerViewValue } from "utils/ledgerDisplay";

// Page size used only when page_size "all" cannot return everything (more than 5,000 matches)
const PAGE_SIZE = 500;
const MAX_CELL_LENGTH = 32767;
const DAY_MS = 86400000;

// fetchList: getLedgerCosts / getLedgerInvoices. params: the list filters and sort.
// ids (optional): keep only these records. Throws rather than returning an incomplete list.
export const fetchLedgerExportRows = async (fetchList, params, ids = []) => {
  const first = await fetchList({ ...params, page: 1, page_size: "all" });
  let rows = Array.isArray(first?.data) ? first.data : [];
  const total = Number(first?.total_count) || rows.length;

  if (first?.truncated || rows.length < total) {
    const byId = new Map();
    let fetched = total;
    for (let page = 1; byId.size < fetched; page += 1) {
      // Pages are requested one after another so the server is not flooded
      // eslint-disable-next-line no-await-in-loop
      const result = await fetchList({ ...params, page, page_size: PAGE_SIZE });
      const list = Array.isArray(result?.data) ? result.data : [];
      const sizeBefore = byId.size;
      list.forEach((row) => byId.set(row.id, row));
      fetched = Number(result?.total_count) || fetched;
      if (byId.size === sizeBefore) break;
    }
    if (byId.size < fetched) {
      throw new Error(`Only ${byId.size} of ${fetched} records could be loaded. Narrow the filters and export again.`);
    }
    rows = [...byId.values()];
  }

  if (!ids.length) return rows;
  const wanted = new Set(ids.map(String));
  const picked = rows.filter((row) => wanted.has(String(row.id)));
  if (picked.length < wanted.size) {
    throw new Error("Some selected records are no longer in this list. Clear the selection and export again.");
  }
  return picked;
};

// Excel day number, so dates sort and filter as dates without time zone shifts
const excelDate = (iso) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  return (Date.UTC(+match[1], +match[2] - 1, +match[3]) - Date.UTC(1899, 11, 30)) / DAY_MS;
};

const toNumber = (value) => {
  if (value == null || value === false || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

// Short column set the client asked for, in their order, to locate invoices quickly
const exportColumns = (dateKey, dateLabel, dueKey, dueLabel) => [
  { key: "so_number", label: "SO", type: "text" },
  { key: "invoice_number", label: "Invoice Number", type: "text" },
  { key: "currency_code", label: "Currency", type: "text" },
  { key: "currency_amount", label: "Currency Amount", type: "number" },
  { key: dateKey, label: dateLabel, type: "date" },
  { key: dueKey, label: dueLabel, type: "date" },
  { key: "vessel_name", label: "Vessel Name", type: "text" },
];

export const INVOICE_EXPORT_COLUMNS = exportColumns("date_sales_invoice", "Date Sales Invoice", "date_due", "Date Due");
export const COST_EXPORT_COLUMNS = exportColumns("date_agent_invoice", "Date Agent Invoice", "date_due_agent", "Date Due Agent");

// One cell as { v, z? }. overrides: { [column.key]: (row) => value } for screen specific labels
const exportCell = (column, row, overrides) => {
  if (overrides[column.key]) return { v: overrides[column.key](row) ?? "" };
  if (column.type === "number" || column.type === "roe") {
    const number = toNumber(row[column.key]);
    if (number == null) return { v: "" };
    return { v: number, z: column.type === "roe" ? "0.000000" : "#,##0.00" };
  }
  if (column.type === "date" || column.type === "due") {
    const serial = excelDate(ledgerViewValue({ key: column.key, type: "date" }, row));
    return serial == null ? { v: "" } : { v: serial, z: "dd/mm/yyyy" };
  }
  const text = ledgerViewValue(column, row);
  return { v: (text === "-" ? "" : text).slice(0, MAX_CELL_LENGTH) };
};

// Worksheet with a header row, filter arrows and typed cells. Adds "Record State" when cancelled rows are included.
export const buildLedgerSheet = (columns, rows, overrides = {}) => {
  const all = rows.some(isLedgerCancelled)
    ? [...columns, { key: "record_state", label: "Record State", type: "text" }]
    : columns;
  const labels = {
    record_state: (row) => (isLedgerCancelled(row) ? "Cancelled" : "Active"),
    ...overrides,
  };
  const cells = rows.map((row) => all.map((column) => exportCell(column, row, labels)));
  const sheet = XLSX.utils.aoa_to_sheet([
    all.map((column) => column.label),
    ...cells.map((line) => line.map((cell) => cell.v)),
  ]);
  cells.forEach((line, r) => {
    line.forEach((cell, c) => {
      if (cell.z) sheet[XLSX.utils.encode_cell({ r: r + 1, c })].z = cell.z;
    });
  });
  sheet["!autofilter"] = {
    ref: XLSX.utils.encode_range({ s: { c: 0, r: 0 }, e: { c: all.length - 1, r: Math.max(rows.length, 1) } }),
  };
  sheet["!cols"] = all.map((column) => ({ wch: column.type === "longtext" ? 40 : Math.max(column.label.length + 2, 16) }));
  return sheet;
};

export const downloadLedgerExcel = ({ columns, rows, overrides, sheetName, fileName }) => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, buildLedgerSheet(columns, rows, overrides), sheetName);
  XLSX.writeFile(workbook, `${fileName}.xlsx`);
};
