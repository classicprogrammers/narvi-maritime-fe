import React from "react";
import { render, screen } from "@testing-library/react";
import ShippingOrderSoNumbers from "./ShippingOrderSoNumbers";
import { getLedgerSos } from "api/ledgerSo";

jest.mock("api/ledgerSo", () => ({ getLedgerSos: jest.fn() }));
jest.mock("views/admin/ledger/so/ledgerSoUtils", () => ({
  extractApiMessage: () => "error",
  formatCostNumber: (v) => `n${v}`,
  formatProfitPercent: (v) => `${v}%`,
}));
// Chakra subpath exports do not resolve under Jest
jest.mock("@chakra-ui/react", () => {
  const react = require("react");
  const Plain = ({ children }) => react.createElement("div", null, children);
  return new Proxy({}, { get: (_t, name) => (name === "__esModule" ? false : Plain) });
});

const row = { sale_order_id: 7, actual_sale: 100, actual_cost: 60, actual_profit: 40, actual_profit_percentage: 40 };
const shown = () => document.body.textContent;

beforeEach(() => getLedgerSos.mockReset().mockResolvedValue({ data: [row] }));

test.each(["Done", "Pending POD"])("shows cost, profit and margin at any stage (%s)", async (statusLabel) => {
  render(<ShippingOrderSoNumbers soId={7} statusLabel={statusLabel} />);
  await screen.findByText("n60");
  expect(shown()).toContain("n100");
  expect(shown()).toContain("n40");
  expect(shown()).toContain("40%");
});

test("a non-numeric id is never sent", () => {
  render(<ShippingOrderSoNumbers soId="SO-7" />);
  expect(getLedgerSos).not.toHaveBeenCalled();
});
