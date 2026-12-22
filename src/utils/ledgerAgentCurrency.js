const toId = (value) => {
  const raw = value && typeof value === "object" ? value.id : value;
  return raw === undefined || raw === null || raw === false ? "" : raw;
};

/**
 * Cost form patch for the currency of the picked agent, or null to leave the currency alone.
 * Only an empty currency, or one filled from an earlier agent, is replaced; a currency the
 * user picked (or a saved one) stays. `currency_auto_id` is form-only and never sent.
 */
export const agentCurrencyPatch = (form, agent) => {
  const current = toId(form?.currency_id);
  if (current !== "" && String(current) !== String(toId(form?.currency_auto_id))) return null;
  const next = toId(agent?.currency_id);
  if (current === "" && next === "") return null;
  return { currency_id: next, currency_code: "", currency_auto_id: next };
};
