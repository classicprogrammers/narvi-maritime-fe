const soIdOf = (row) => {
  const value = row?.sale_order_id;
  const id = Array.isArray(value) ? value[0] : value && typeof value === "object" ? value.id : value;
  return id == null || id === false ? "" : String(id);
};

/** GET /api/ledger/so ignores a non-numeric sale_order_id and returns every order, so only send numbers. */
export const isSaleOrderId = (value) => /^[1-9]\d*$/.test(String(value ?? ""));

/** Client rule: cost, profit and margin apply to closed SOs only (the endpoint returns them for any SO). */
export const isSoClosed = (done) => done === "done";

/** The SO Ledger row of one Shipping Order, or null. Rows of other orders are never used. */
export const pickSoLedgerRow = (rows, soId) => {
  if (soId == null || soId === "") return null;
  return (Array.isArray(rows) ? rows : []).find((row) => soIdOf(row) === String(soId)) || null;
};
