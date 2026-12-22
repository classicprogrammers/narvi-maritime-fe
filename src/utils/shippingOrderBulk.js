/** Does the order fit the list's Destination Type filter? ("empty" = no type) */
export const matchesDestinationType = (order, filter) => {
  if (!filter) return true;
  const type = order?.destination_type || "";
  return filter === "empty" ? !type : type === filter;
};

/**
 * `values` for the shipping order bulk update. The three destination fields always go together
 * so no record is left with a mix of old and new. Returns { values } or { error }.
 */
export const buildBulkDestinationValues = (draft, countries = []) => {
  const type = draft?.destination_type || "";
  if (!type) return { error: "Select a destination type." };
  const countryId = Number(draft?.country_id) || null;
  if (!countryId) return { error: "Select a country." };
  const countryName = String(countries.find((c) => Number(c.id) === countryId)?.name || "").trim();
  let destination = type === "country" ? "" : String(draft?.destination || "").trim();
  if (type !== "country" && !destination) return { error: "Enter the destination." };
  // The country is never repeated in the destination text (same rule as the order form)
  if (destination.toLowerCase() === countryName.toLowerCase()) destination = "";
  return { values: { destination_type: type, destination: destination || null, country_id: countryId } };
};
