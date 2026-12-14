const hasValue = (value) => {
  const text = String(value ?? "").trim();
  return Boolean(text) && text !== "-";
};

/** Keep rows by SO number: text match and/or only rows that have an SO number. */
export const filterRowsBySoNumber = (rows, { soNumber = "", onlyWithSo = false } = {}) => {
  const query = String(soNumber || "").trim().toLowerCase();
  if (!query && !onlyWithSo) return rows;
  return rows.filter((row) => {
    if (!hasValue(row?.soNumber)) return false;
    return !query || String(row.soNumber).toLowerCase().includes(query);
  });
};

/** Stable A-Z sort by Via Hub 1; rows without a Via Hub 1 go last. */
export const sortRowsByViaHub1 = (rows) =>
  rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const av = hasValue(a.row?.viaHub1) ? String(a.row.viaHub1).trim() : "";
      const bv = hasValue(b.row?.viaHub1) ? String(b.row.viaHub1).trim() : "";
      if (!av && bv) return 1;
      if (av && !bv) return -1;
      return av.localeCompare(bv, undefined, { sensitivity: "base" }) || a.index - b.index;
    })
    .map(({ row }) => row);
