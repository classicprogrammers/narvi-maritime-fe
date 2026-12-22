import { pickSoLedgerRow } from "./ledgerSoSummary";

test("picks the SO Ledger row of the asked order only", () => {
  const rows = [{ id: 1, sale_order_id: [7, "SO-7"] }, { id: 2, sale_order_id: { id: 8 } }, { id: 3, sale_order_id: 9 }];
  expect(pickSoLedgerRow(rows, 8).id).toBe(2);
  expect(pickSoLedgerRow(rows, "7").id).toBe(1);
  expect(pickSoLedgerRow(rows, 10)).toBeNull();
  expect(pickSoLedgerRow(undefined, 7)).toBeNull();
});
