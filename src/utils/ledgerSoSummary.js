const soIdOf = (row) => {
  const value = row?.sale_order_id;
  const id = Array.isArray(value) ? value[0] : value && typeof value === "object" ? value.id : value;
  return id == null || id === false ? "" : String(id);
};

/** The SO Ledger row of one Shipping Order, or null. Rows of other orders are never used. */
export const pickSoLedgerRow = (rows, soId) => {
  if (soId == null || soId === "") return null;
  return (Array.isArray(rows) ? rows : []).find((row) => soIdOf(row) === String(soId)) || null;
};
