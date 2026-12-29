// Singapore / Greece dashboard: client x month pivot with a Grand Total row and column.

const toCents = (value) => Math.round((Number(value) || 0) * 100);

// clientLists: one list per team ([{ client_id, client, months: [{ key, usd }] }]); the same client in two
// lists is added together. monthKeys: the columns. Rows are A to Z, as in the client's spreadsheet.
export const buildClientPivot = (clientLists, monthKeys) => {
  const byClient = new Map();
  (clientLists || []).forEach((rows) => {
    (rows || []).forEach((row) => {
      const id = String(row.client_id ?? `name:${row.client}`);
      const entry = byClient.get(id) || { id, client: row.client || "No client", cents: monthKeys.map(() => 0) };
      (row.months || []).forEach((month) => {
        const index = monthKeys.indexOf(month.key);
        if (index >= 0) entry.cents[index] += toCents(month.usd);
      });
      byClient.set(id, entry);
    });
  });

  const entries = [...byClient.values()].sort((a, b) => a.client.localeCompare(b.client));
  const sum = (values) => values.reduce((total, value) => total + value, 0);
  const monthCents = monthKeys.map((_, i) => sum(entries.map((entry) => entry.cents[i])));

  return {
    monthKeys,
    rows: entries.map((entry) => ({
      id: entry.id,
      client: entry.client,
      values: entry.cents.map((value) => value / 100),
      total: sum(entry.cents) / 100,
    })),
    monthTotals: monthCents.map((value) => value / 100),
    grandTotal: sum(monthCents) / 100,
  };
};
