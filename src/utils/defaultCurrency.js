const isUsd = (value) => String(value || "").trim().toUpperCase() === "USD";

/** The USD entry of the currency master list, or null. */
export const findUsdCurrency = (currencies) =>
  (Array.isArray(currencies) ? currencies : []).find(
    (currency) => isUsd(currency?.name) || isUsd(currency?.code) || isUsd(currency?.symbol)
  ) || null;
