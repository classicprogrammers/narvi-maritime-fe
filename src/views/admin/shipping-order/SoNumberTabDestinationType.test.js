import React from "react";
import { MemoryRouter } from "react-router-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import SoNumberTab from "./SoNumberTab";
import { bulkUpdateShippingOrders, getShippingOrders } from "../../../api/shippingOrders";
import { SHIPPING_ORDER_LIST_STORAGE_KEY } from "../../../utils/shippingOrderListState";

jest.mock("../../../api/shippingOrders");
jest.mock("../../../hooks/useMasterData", () => {
  const data = { clients: [], vessels: [], countries: [], pics: [], destinations: [] };
  return { useMasterData: () => data };
});
jest.mock("../../../hooks/useLedgerAgentOptions", () => {
  const data = { options: [] };
  return { __esModule: true, default: () => data };
});
jest.mock("../../../components/forms/SearchableSelect", () => () => null);

// Jest cannot resolve Chakra's subpath exports, so Chakra is replaced by plain HTML here.
const mockToast = jest.fn();
jest.mock("@chakra-ui/react", () => {
  const h = require("react").createElement;
  const Plain = ({ children }) => h("div", null, children);
  const disclosure = { isOpen: false, onOpen: () => {}, onClose: () => {}, onToggle: () => {} };
  const parts = {
    Button: ({ children, onClick, isDisabled, isLoading }) =>
      h("button", { type: "button", onClick, disabled: Boolean(isDisabled || isLoading) }, children),
    Select: ({ children, value, onChange }) => h("select", { value, onChange }, children),
    Modal: ({ children, isOpen }) => (isOpen ? h("div", null, children) : null),
    useColorModeValue: (light) => light,
    useDisclosure: () => disclosure,
    useToast: () => mockToast,
  };
  return new Proxy(
    { __esModule: true },
    { get: (target, name) => (name in target ? target[name] : parts[name] || Plain) }
  );
});

jest.setTimeout(30000);

const page = (orders) => ({
  orders,
  total_count: orders.length,
  total_pages: 1,
  has_next: false,
  has_previous: false,
});

// page_size 1 is the "Client updates" counter, not the list
const lastListParams = () =>
  getShippingOrders.mock.calls.map(([params]) => params).filter((p) => p.page_size !== 1).pop();

const renderList = () =>
  render(
    <MemoryRouter>
      <SoNumberTab />
    </MemoryRouter>
  );

// The Destination Type select is the one offering "No type"
const typeSelect = () =>
  screen.getAllByRole("combobox").find((select) => within(select).queryByRole("option", { name: "No type" }));
const persisted = () => JSON.parse(sessionStorage.getItem(SHIPPING_ORDER_LIST_STORAGE_KEY));
const selectAllButton = () => screen.getByRole("button", { name: /Select all matching \(\d+\)/ });

beforeEach(() => {
  sessionStorage.clear();
  getShippingOrders.mockResolvedValue(page([{ id: 1, destination_type: "country" }]));
});

test("offers the four types and No type, and sends nothing by default", async () => {
  renderList();
  await waitFor(() => expect(getShippingOrders).toHaveBeenCalled());
  expect(within(typeSelect()).getAllByRole("option").map((o) => [o.value, o.textContent])).toEqual([
    ["", "All types"],
    ["port_country", "Port Name + Country"],
    ["city_country", "City + Country"],
    ["airport_country", "Airport + Country"],
    ["country", "Country"],
    ["empty", "No type"],
  ]);
  expect(lastListParams()).not.toHaveProperty("destination_type");
});

test("sends and persists the chosen type, and Clear Filters resets it", async () => {
  renderList();
  fireEvent.change(typeSelect(), { target: { value: "city_country" } });
  await waitFor(() => expect(lastListParams().destination_type).toBe("city_country"));
  expect(lastListParams().page).toBe(1);
  expect(persisted().searchDestinationTypeFilter).toBe("city_country");

  fireEvent.click(screen.getByRole("button", { name: /Clear Filters/i }));
  await waitFor(() => expect(lastListParams()).not.toHaveProperty("destination_type"));
  expect(typeSelect().value).toBe("");
  expect(persisted().searchDestinationTypeFilter).toBe("");
});

test("restores the saved type on the first request", async () => {
  sessionStorage.setItem(SHIPPING_ORDER_LIST_STORAGE_KEY, JSON.stringify({ searchDestinationTypeFilter: "empty" }));
  renderList();
  await waitFor(() => expect(getShippingOrders).toHaveBeenCalled());
  expect(typeSelect().value).toBe("empty");
  expect(getShippingOrders.mock.calls[0][0].destination_type).toBe("empty");
});

test("Select all matching ticks nothing and shows an error when another type comes back", async () => {
  getShippingOrders.mockResolvedValue(
    page([
      { id: 1, destination_type: "country" },
      { id: 2, destination_type: "port_country" },
    ])
  );
  renderList();
  fireEvent.change(typeSelect(), { target: { value: "country" } });
  await waitFor(() => expect(selectAllButton().disabled).toBe(false));
  fireEvent.click(selectAllButton());

  await waitFor(() =>
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "error",
        description: "This server does not filter by Destination Type yet. Nothing was selected.",
      })
    )
  );
  expect(screen.queryByRole("button", { name: /Set same value/ })).toBeNull();
  expect(bulkUpdateShippingOrders).not.toHaveBeenCalled();
});

test("a rejected Select all matching also drops the earlier selection", async () => {
  getShippingOrders.mockResolvedValue(
    page([
      { id: 1, destination_type: "country" },
      { id: 2, destination_type: "port_country" },
    ])
  );
  renderList();
  await waitFor(() => expect(selectAllButton().disabled).toBe(false));
  fireEvent.click(selectAllButton());
  expect(await screen.findByRole("button", { name: "Set same value (2)" })).toBeTruthy();

  fireEvent.change(typeSelect(), { target: { value: "country" } });
  await waitFor(() => expect(selectAllButton().disabled).toBe(false));
  fireEvent.click(selectAllButton());
  await waitFor(() => expect(screen.queryByRole("button", { name: /Set same value/ })).toBeNull());
});

test("Select all matching ticks the orders when they all have no type", async () => {
  getShippingOrders.mockResolvedValue(page([{ id: 1, destination_type: false }, { id: 2 }]));
  renderList();
  fireEvent.change(typeSelect(), { target: { value: "empty" } });
  await waitFor(() => expect(selectAllButton().disabled).toBe(false));
  fireEvent.click(selectAllButton());

  expect(await screen.findByRole("button", { name: "Set same value (2)" })).toBeTruthy();
});

test("shows the empty state for a type with no orders", async () => {
  getShippingOrders.mockResolvedValue(page([]));
  renderList();
  fireEvent.change(typeSelect(), { target: { value: "airport_country" } });
  expect(await screen.findByText("Try clearing search or filters to see more results.")).toBeTruthy();
});

test("shows the server message when the list request is rejected", async () => {
  getShippingOrders.mockRejectedValue({ response: { data: { message: "Invalid destination_type" } } });
  jest.spyOn(console, "error").mockImplementation(() => {});
  renderList();
  await waitFor(() =>
    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ description: "Invalid destination_type" }))
  );
  expect(screen.getByText("No shipping orders found")).toBeTruthy();
});
