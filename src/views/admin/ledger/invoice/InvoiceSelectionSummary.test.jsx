import React from "react";
import { render, screen } from "@testing-library/react";
import InvoiceSelectionSummary from "./InvoiceSelectionSummary";
import { getLedgerInvoiceSummary } from "api/ledgerInvoice";

// Jest cannot resolve Chakra here, so its parts are swapped for plain elements
jest.mock("@chakra-ui/react", () => {
  const React = require("react");
  const tag = (name) => ({ children }) => React.createElement(name, null, children);
  return {
    Box: tag("div"), Flex: tag("div"), Spinner: tag("span"), Text: tag("p"), TableContainer: tag("div"),
    Table: tag("table"), Thead: tag("thead"), Tbody: tag("tbody"), Tfoot: tag("tfoot"),
    Tr: tag("tr"), Th: tag("th"), Td: tag("td"),
  };
});
jest.mock("api/ledgerInvoice", () => ({ getLedgerInvoiceSummary: jest.fn() }));

const summary = (bank) => ({
  count: 2,
  by_currency: [{ currency: "AED", count: 2, usd_amount: 10, usd_balance: 4, bank_change_usd: bank }],
  total_usd_amount: 10,
  total_usd_balance: 4,
  total_bank_change_usd: bank,
});

const show = () =>
  render(
    <InvoiceSelectionSummary ids={[]} filters={{ client_id: 5 }} hasFilters borderColor="gray.200" />
  );

describe("InvoiceSelectionSummary bank charges", () => {
  test("shows the column with line and total values when there are bank charges", async () => {
    getLedgerInvoiceSummary.mockResolvedValue(summary(12.5));
    show();
    expect(await screen.findByText("Bank Charges USD")).toBeTruthy();
    expect(screen.getAllByText(/^12\.50?$/)).toHaveLength(2);
  });

  test("hides the column when there are none", async () => {
    getLedgerInvoiceSummary.mockResolvedValue(summary(0));
    show();
    expect(await screen.findByText("USD balance")).toBeTruthy();
    expect(screen.queryByText("Bank Charges USD")).toBeNull();
  });
});
