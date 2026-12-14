// "quotations" of a Shipping Order detail response (staff and portal; the portal never gets remarks).
// Returns [] when the backend sends none.
export const readQuotations = (rawOrder) => {
  const list = rawOrder?.quotations;
  if (!Array.isArray(list)) return [];
  return list.filter((q) => q && typeof q === "object");
};

// vessel_id may be an id or {id, name}; vessels = master data [{id, name}]
export const quotationVesselName = (quotation, vessels = []) => {
  const raw = quotation?.vessel_id;
  if (raw && typeof raw === "object") return raw.name || "";
  if (raw == null || raw === false || raw === "") return "";
  const match = (Array.isArray(vessels) ? vessels : []).find((v) => String(v.id) === String(raw));
  return match?.name || "";
};
