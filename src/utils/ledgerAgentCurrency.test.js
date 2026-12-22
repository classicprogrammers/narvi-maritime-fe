import { agentCurrencyPatch } from "./ledgerAgentCurrency";

const eur = { id: 1, currency_id: 3 };

test("fills an empty currency from the agent", () => {
  expect(agentCurrencyPatch({ currency_id: "" }, eur)).toEqual({
    currency_id: 3,
    currency_code: "",
    currency_auto_id: 3,
  });
});

test("follows the agent while the currency was filled automatically", () => {
  const form = { currency_id: 3, currency_auto_id: 3 };
  expect(agentCurrencyPatch(form, { currency_id: { id: 7, name: "USD" } }).currency_id).toBe(7);
  expect(agentCurrencyPatch(form, { currency_id: false }).currency_id).toBe("");
});

test("keeps a currency the user picked or a saved one", () => {
  expect(agentCurrencyPatch({ currency_id: "9", currency_auto_id: "" }, eur)).toBeNull();
  expect(agentCurrencyPatch({ currency_id: 9, currency_auto_id: 3 }, eur)).toBeNull();
  expect(agentCurrencyPatch({ currency_id: "" }, { id: 2 })).toBeNull();
});
