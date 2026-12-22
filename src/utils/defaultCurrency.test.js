import { findUsdCurrency } from "./defaultCurrency";

test("finds USD in the currency list", () => {
  const list = [{ id: 1, name: "EUR" }, { id: 2, name: "usd" }];
  expect(findUsdCurrency(list).id).toBe(2);
  expect(findUsdCurrency([{ id: 1, name: "EUR" }])).toBeNull();
  expect(findUsdCurrency(undefined)).toBeNull();
});
