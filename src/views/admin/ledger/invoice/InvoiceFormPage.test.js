import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route } from "react-router-dom";
import InvoiceFormPage from "./InvoiceFormPage";
import { getCached } from "utils/masterDataCache";

// Jest cannot resolve Chakra's subpath exports, so every Chakra component is a plain wrapper here.
jest.mock("@chakra-ui/react", () => {
  const Wrapper = ({ children }) => <div>{children}</div>;
  const hooks = {
    useColorModeValue: (light) => light,
    useToast: () => () => {},
    useDisclosure: () => ({ isOpen: false, onOpen: () => {}, onClose: () => {} }),
  };
  return new Proxy(
    { __esModule: true },
    { get: (target, name) => (name in target ? target[name] : hooks[name] || Wrapper) }
  );
});
jest.mock("api/axios", () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock("api/shippingOrders", () => ({ getShippingOrders: jest.fn(() => Promise.resolve({ orders: [] })) }));
jest.mock("utils/masterDataCache", () => ({ getCached: jest.fn(), MASTER_KEYS: { CURRENCIES: "currencies" } }));
jest.mock("hooks/useMasterData", () => {
  const refreshCurrencies = () => new Promise(() => {});
  return { useMasterData: () => ({ refreshCurrencies }) };
});
jest.mock("hooks/useLedgerIssuerOptions", () => {
  const issuers = { options: [], pin: () => {} };
  return () => issuers;
});
jest.mock("components/forms/SearchableSelect", () => ({ value, placeholder }) => (
  <div data-testid={placeholder}>{value}</div>
));

test("a new invoice starts in USD, also when the currencies are already cached", async () => {
  getCached.mockReturnValue([{ id: 3, name: "EUR" }, { id: 7, name: "USD" }]);
  render(
      <MemoryRouter initialEntries={["/admin/ledger/invoice/form"]}>
        <Route path="/admin/ledger/invoice/form">
          <InvoiceFormPage />
        </Route>
      </MemoryRouter>
  );
  const currency = await screen.findByTestId("Select currency...");
  expect(currency.textContent).toBe("7");
});
