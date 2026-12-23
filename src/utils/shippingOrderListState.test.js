import {
  SHIPPING_ORDER_STATUS_FILTER_OPTIONS,
  CASE_CLOSED_SORT_ASC,
  CASE_CLOSED_SORT_DESC,
  nextCaseClosedSort,
  buildShippingOrderListQueryParams,
  buildShippingOrderListSortParams,
} from "./shippingOrderListState";

describe("shippingOrderListState client updates", () => {
  test("the Client updates chip asks for orders with an unseen client change", () => {
    expect(buildShippingOrderListQueryParams({ activeFilters: { clientUpdates: true } })).toEqual({
      client_update_unseen: true,
      exclude_done: "cancelled",
    });
    expect(buildShippingOrderListQueryParams({ activeFilters: {} })).not.toHaveProperty(
      "client_update_unseen"
    );
  });

  test("the Edited by client chip returns every client-edited order, optionally since a date", () => {
    expect(buildShippingOrderListQueryParams({ activeFilters: { clientEdited: true } })).toEqual({
      client_updated: true,
      exclude_done: "cancelled",
    });
    expect(
      buildShippingOrderListQueryParams({
        activeFilters: { clientEdited: true },
        clientUpdatedSince: "2026-10-01",
      })
    ).toEqual({ client_updated: true, client_updated_since: "2026-10-01", exclude_done: "cancelled" });
    // ignored without the chip, and when the date is malformed
    expect(
      buildShippingOrderListQueryParams({ activeFilters: {}, clientUpdatedSince: "2026-10-01" })
    ).toEqual({ exclude_done: "cancelled" });
    expect(
      buildShippingOrderListQueryParams({
        activeFilters: { clientEdited: true },
        clientUpdatedSince: "01/10/2026",
      })
    ).toEqual({ client_updated: true, exclude_done: "cancelled" });
  });

  test("sorts by the client's last update, newest first", () => {
    expect(buildShippingOrderListSortParams("client_updated_at")).toEqual({
      sort_by: "client_updated_at",
      sort_order: "desc",
    });
    expect(buildShippingOrderListSortParams("so_number")).toEqual({
      sort_by: "so_number",
      sort_order: "desc",
    });
  });
});

describe("shippingOrderListState pending POD", () => {
  test("the Pending POD chip asks only for pending_pod orders", () => {
    expect(buildShippingOrderListQueryParams({ activeFilters: { pendingPod: true } })).toEqual({
      done: "pending_pod",
      exclude_done: "cancelled",
    });
  });

  test("Ready for Invoice chips no longer include pending_pod", () => {
    expect(
      buildShippingOrderListQueryParams({ activeFilters: { readyForInvoiceClient: true } }).done
    ).toEqual(["ready_for_invoice"]);
  });
});

describe("SO Case Closed Date sort", () => {
  test("the header cycles oldest first, newest first, then back to SO #", () => {
    expect(nextCaseClosedSort("so_number")).toBe(CASE_CLOSED_SORT_ASC);
    expect(nextCaseClosedSort(CASE_CLOSED_SORT_ASC)).toBe(CASE_CLOSED_SORT_DESC);
    expect(nextCaseClosedSort(CASE_CLOSED_SORT_DESC)).toBe("so_number");
  });

  test("sends so_delivery_date with the chosen direction", () => {
    expect(buildShippingOrderListSortParams(CASE_CLOSED_SORT_ASC)).toEqual({ sort_by: "so_delivery_date", sort_order: "asc" });
    expect(buildShippingOrderListSortParams(CASE_CLOSED_SORT_DESC)).toEqual({ sort_by: "so_delivery_date", sort_order: "desc" });
  });
});

describe("Pending Billing Ref / PO# status", () => {
  test("is offered in the status filter and sent as done", () => {
    expect(SHIPPING_ORDER_STATUS_FILTER_OPTIONS).toContainEqual({ value: "pending_billing_ref", label: "Pending Billing Ref / PO#" });
    expect(buildShippingOrderListQueryParams({ searchStatusFilter: "pending_billing_ref" })).toEqual({ done: "pending_billing_ref", exclude_done: "cancelled" });
  });
});

describe("cancelled Shipping Orders", () => {
  test("are excluded by default", () => {
    expect(buildShippingOrderListQueryParams().exclude_done).toBe("cancelled");
  });

  test("are requested when the Cancelled status is picked", () => {
    expect(buildShippingOrderListQueryParams({ searchStatusFilter: "cancelled" })).toEqual({ done: "cancelled" });
  });
});
