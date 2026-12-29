import React, { useState } from "react";
import { MemoryRouter, Route } from "react-router-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ShippingOrderFormFields from "./ShippingOrderFormFields";
import ShippingOrderEditPage from "./ShippingOrderEditPage";
import ShippingOrderDetailPage from "./ShippingOrderDetailPage";
import ClientShippingOrders from "../../client/shipping-orders";
import { getShippingOrderById, getShippingOrderOptionsApi, updateShippingOrder } from "../../../api/shippingOrders";
import clientShippingOrdersApi from "../../../api/clientShippingOrders";

jest.mock("../../../api/shippingOrders");
jest.mock("../../../api/narviQuotation");
jest.mock("../../../api/clientShippingOrders");
jest.mock("../../../api/clientVessel");
jest.mock("../../../hooks/useMasterData", () => {
  const data = { clients: [], vessels: [], countries: [], pics: [], destinations: [] };
  return { useMasterData: () => data };
});
jest.mock("../../../hooks/useLedgerAgentOptions", () => {
  const data = { options: [] };
  return { __esModule: true, default: () => data };
});
jest.mock("../../../hooks/useClientVesselFilterOptions", () => ({
  useClientVesselFilterOptions: () => ({ vesselOptions: [], isLoadingVessels: false, onVesselSearchChange: () => {} }),
}));
jest.mock("hooks/useSaveWithDraft", () => {
  const api = { saveWithDraft: ({ call }) => call(), saveManualDraft: () => {} };
  return { useSaveWithDraft: () => api };
});
jest.mock("hooks/useResumeDraft", () => ({ useResumeDraft: () => ({ draft: null, draftId: null }) }));
jest.mock("hooks/useStockAttachmentsGallery", () => ({
  useStockAttachmentsGallery: () => ({ openGallery: () => {}, galleryModal: null }),
}));
jest.mock("views/client/PortalClientContext", () => {
  const data = { selectedClient: { id: 1, name: "Client" } };
  return { usePortalClient: () => data };
});
jest.mock("views/client/ClientPortalTableShell", () => ({
  __esModule: true,
  default: ({ children }) => children,
  getClientPortalTableSx: () => ({}),
  useClientPortalTableColors: () => ({}),
}));
jest.mock("views/client/shipping-orders/ClientOrderTwoWayPanels", () => ({
  ClientOrderChanges: () => null,
  ClientOrderEditForm: () => null,
  ClientOrderRemarks: () => null,
  ClientOrderSyncStatus: () => null,
}));
jest.mock("components/card/Card", () => ({ children }) => children);
jest.mock("components/drafts/SaveAsDraftButton", () => () => null);
jest.mock("components/forms/DateField", () => () => null);
jest.mock("../../../components/forms/SearchableSelect", () => () => null);
jest.mock("../../../components/forms/EditModeNotice", () => ({
  __esModule: true,
  default: () => null,
  useEditModeColors: () => ({}),
}));
jest.mock("../../../components/shipping-order/ShippingOrderStatusChangeModal", () => () => null);
jest.mock("../../../components/shipping-order/ShippingOrderAttachmentsField", () => () => null);
jest.mock("../../../components/shipping-order/ShippingOrderCiplFilesField", () => () => null);
jest.mock("../../../components/shipping-order/ShippingOrderStockList", () => () => null);
jest.mock("../../../components/shipping-order/ShippingOrderQuotations", () => () => null);
jest.mock("../../../components/shipping-order/ShippingOrderLedgerInvoices", () => () => null);
jest.mock("../../../components/shipping-order/ShippingOrderLedgerCosts", () => () => null);
jest.mock("../../../components/shipping-order/ShippingOrderSoNumbers", () => () => null);
jest.mock("../../../components/shipping-order/ShippingOrderRemarksPanels", () => ({
  ShippingOrderChangesPanel: () => null,
  ShippingOrderRemarksPanel: () => null,
  formatRemarkDateTime: () => "",
}));

// Jest cannot resolve Chakra's subpath exports, so Chakra is replaced by plain HTML here.
const mockToast = jest.fn();
jest.mock("@chakra-ui/react", () => {
  const h = require("react").createElement;
  const Plain = ({ children }) => h("div", null, children);
  const disclosure = { isOpen: false, onOpen: () => {}, onClose: () => {}, onToggle: () => {} };
  const parts = {
    Button: ({ children, onClick, isDisabled, isLoading }) =>
      h("button", { type: "button", onClick, disabled: Boolean(isDisabled || isLoading) }, children),
    IconButton: (props) => h("button", { type: "button", onClick: props.onClick, "aria-label": props["aria-label"] }),
    Checkbox: ({ children, isChecked, isDisabled, onChange }) =>
      h("label", null, h("input", { type: "checkbox", checked: Boolean(isChecked), disabled: isDisabled, onChange }), children),
    Select: ({ children, value, onChange }) => h("select", { value, onChange }, children),
    Modal: ({ children, isOpen }) => (isOpen ? h("div", null, children) : null),
    AlertDialog: () => null,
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

const CHECKBOX_LABEL = "Cost been confirmed to the client";

const order = (paidBy, extra = {}) => ({
  id: 5,
  so_id: "5",
  so_number: "SO-5",
  client_id: 1,
  vessel_id: 2,
  destination_type: "country",
  delivery_via_service_boat: true,
  service_boat_paid_by: paidBy,
  cost_confirmed_to_client: false,
  ...extra,
});

beforeEach(() => {
  mockToast.mockClear();
  getShippingOrderOptionsApi.mockResolvedValue({ destinations: [], locations: [] });
  require("../../../api/narviQuotation").getNarviQuotations.mockResolvedValue({ data: [] });
  updateShippingOrder.mockReset();
  updateShippingOrder.mockResolvedValue({ status: "success" });
});

const Form = ({ paidBy }) => {
  const [formData, setFormData] = useState(order(paidBy));
  return <ShippingOrderFormFields formData={formData} setFormData={setFormData} clients={[]} vessels={[]} countries={[]} pics={[]} quotations={[]} />;
};

const paidBySelect = () =>
  screen.getAllByRole("combobox").find((select) => within(select).queryByRole("option", { name: "Narvi" }));

describe("form checkbox", () => {
  const renderForm = (paidBy) =>
    render(
      <MemoryRouter>
        <Form paidBy={paidBy} />
      </MemoryRouter>
    );

  it("follows the paid by selection", () => {
    renderForm("");
    expect(screen.queryAllByLabelText(CHECKBOX_LABEL)).toHaveLength(1);
    fireEvent.change(paidBySelect(), { target: { value: "others" } });
    expect(screen.queryByLabelText(CHECKBOX_LABEL)).toBeNull();
    fireEvent.change(paidBySelect(), { target: { value: "narvi" } });
    expect(screen.queryAllByLabelText(CHECKBOX_LABEL)).toHaveLength(1);
  });
});

describe("edit page Save (API mocked)", () => {
  const save = async (paidBy) => {
    getShippingOrderById.mockResolvedValue({ order: order(paidBy) });
    render(
      <MemoryRouter initialEntries={["/so/5"]}>
        <Route path="/so/:id">
          <ShippingOrderEditPage />
        </Route>
      </MemoryRouter>
    );
    fireEvent.click(await screen.findByRole("button", { name: "Save Changes" }));
  };
  const warning = (description) => expect.objectContaining({ title: "Missing details", description });

  it("saves an Others order with no Missing details warning", async () => {
    await save("others");
    await waitFor(() => expect(updateShippingOrder).toHaveBeenCalled());
    expect(mockToast).not.toHaveBeenCalledWith(expect.objectContaining({ title: "Missing details" }));
  });

  it("blocks a Narvi order that is not ticked", async () => {
    await save("narvi");
    expect(mockToast).toHaveBeenCalledWith(warning("Tick that the cost has been confirmed to the client."));
    expect(updateShippingOrder).not.toHaveBeenCalled();
  });

  it("blocks an order with no paid by", async () => {
    await save("");
    expect(mockToast).toHaveBeenCalledWith(warning("Select whether the service boat / launch is paid by Others or Narvi."));
    expect(updateShippingOrder).not.toHaveBeenCalled();
  });
});

describe.each([
  ["others", false],
  ["narvi", true],
  ["", true],
])("read-only views, paid by '%s'", (paidBy, shown) => {
  it("admin detail page", async () => {
    getShippingOrderById.mockResolvedValue({ order: order(paidBy) });
    render(
      <MemoryRouter initialEntries={["/so/5"]}>
        <Route path="/so/:id">
          <ShippingOrderDetailPage />
        </Route>
      </MemoryRouter>
    );
    await screen.findByText("Service boat / launch paid by");
    expect(screen.queryAllByText("Cost confirmed to the client")).toHaveLength(shown ? 1 : 0);
  });

  it("client portal view", async () => {
    const raw = order(paidBy);
    clientShippingOrdersApi.getClientShippingOrders.mockResolvedValue({ orders: [raw], total_count: 1 });
    clientShippingOrdersApi.getClientShippingOrderById.mockResolvedValue({ order: raw });
    clientShippingOrdersApi.getClientShippingOrderStockApi.mockResolvedValue({ stock_list: [] });
    clientShippingOrdersApi.markClientShippingOrderSeenApi.mockResolvedValue({});
    require("../../../api/clientVessel").default.getClientVessels.mockResolvedValue({ vessels: [] });
    render(
      <MemoryRouter>
        <ClientShippingOrders />
      </MemoryRouter>
    );
    fireEvent.click(await screen.findByRole("button", { name: "View shipping order" }));
    await screen.findByText("Service boat / Launch paid by");
    expect(screen.queryAllByText(CHECKBOX_LABEL)).toHaveLength(shown ? 1 : 0);
  });
});
