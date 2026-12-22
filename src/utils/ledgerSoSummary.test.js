import { isSaleOrderId, isSoClosed, pickSoLedgerRow } from "./ledgerSoSummary";

test("picks the SO Ledger row of the asked order only", () => {
  const rows = [{ id: 1, sale_order_id: [7, "SO-7"] }, { id: 2, sale_order_id: { id: 8 } }, { id: 3, sale_order_id: 9 }];
  expect(pickSoLedgerRow(rows, 8).id).toBe(2);
  expect(pickSoLedgerRow(rows, "7").id).toBe(1);
  expect(pickSoLedgerRow(rows, 10)).toBeNull();
  expect(pickSoLedgerRow(undefined, 7)).toBeNull();
});

test("only real numeric ids are sent and only done SOs are closed", () => {
  expect([7, "7"].every(isSaleOrderId)).toBe(true);
  expect([null, undefined, "", "SO-7", 0, false].some(isSaleOrderId)).toBe(false);
  expect(isSoClosed("done")).toBe(true);
  expect(isSoClosed("pending_pod")).toBe(false);
});
