import { buildClientPivot } from "./ledgerRegionClients";

const KEYS = ["2026-03", "2026-04"];
const row = (client_id, client, march, april) => ({
  client_id,
  client,
  months: [
    { key: "2026-03", usd: march },
    { key: "2026-04", usd: april },
  ],
});

test("sorts clients A to Z and totals rows and months", () => {
  const pivot = buildClientPivot([[row(2, "Zeta", 0.1, 0), row(1, "Alfa", 0.2, 5)]], KEYS);
  expect(pivot.rows.map((r) => [r.client, r.total])).toEqual([
    ["Alfa", 5.2],
    ["Zeta", 0.1],
  ]);
  expect(pivot.monthTotals).toEqual([0.3, 5]);
  expect(pivot.grandTotal).toBe(5.3);
});

test("adds the same client of two teams together", () => {
  const pivot = buildClientPivot([[row(1, "Alfa", 10, 0)], [row(1, "Alfa", 1, 2)]], KEYS);
  expect(pivot.rows).toEqual([{ id: "1", client: "Alfa", values: [11, 2], total: 13 }]);
});

test("handles no data, a client without id or name, and months outside the columns", () => {
  expect(buildClientPivot([], KEYS)).toEqual({ monthKeys: KEYS, rows: [], monthTotals: [0, 0], grandTotal: 0 });
  const pivot = buildClientPivot([[{ client_id: null, client: "", months: [{ key: "2025-01", usd: 9 }] }]], KEYS);
  expect(pivot.rows[0]).toMatchObject({ client: "No client", total: 0 });
});
