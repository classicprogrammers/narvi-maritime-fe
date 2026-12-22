// Portal SOA helpers: map normalised /api/client/soa invoices to the row shape of utils/soaReport.js
// so the staff PDF/Excel export and table builder are reused.

export const listClientSoaCurrencies = (totals = []) => {
  const seen = new Set();
  totals.forEach((row) => {
    if (row?.currency) seen.add(row.currency);
  });
  return Array.from(seen).sort((a, b) => a.localeCompare(b));
};

/** The wanted currency if it is still available, else the first one, else "". */
export const pickClientSoaCurrency = (currencies = [], wanted = "") =>
  currencies.includes(wanted) ? wanted : currencies[0] || "";

export const clientSoaTotalFor = (totals = [], currency = "") =>
  totals.find((row) => row.currency === currency) || null;

/** Rows of one currency, oldest first (the backend order is kept for equal dates). */
export const buildClientSoaRows = (invoices = [], { currency = "", clientName = "" } = {}) =>
  invoices
    .filter((row) => !currency || row.currency === currency)
    .map((row) => ({
      id: row.id,
      client: clientName,
      currency: row.currency,
      dateInvoice: row.invoiceDate,
      invoiceNumber: row.invoiceNumber,
      billingRef: row.billingRef,
      vesselName: row.vessel,
      dateDue: row.dueDate,
      amount: row.invoiceAmount,
      balance: row.balance,
      // A credit note is never overdue, whatever its due date says
      daysOverdue: row.isCreditNote ? 0 : row.daysOverdue,
      overdueBalance: !row.isCreditNote && row.daysOverdue > 0 ? row.balance : 0,
    }));
