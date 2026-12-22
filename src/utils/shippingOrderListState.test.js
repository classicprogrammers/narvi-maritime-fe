import {
  CASE_CLOSED_SORT_ASC,
  CASE_CLOSED_SORT_DESC,
  nextCaseClosedSort,
  isOrderedByCaseClosedDate,
  buildShippingOrderListQueryParams,
  buildShippingOrderListSortParams,
} from "./shippingOrderListState";

describe("shippingOrderListState client updates", () => {
  test("the Client updates chip asks for orders with an unseen client change", () => {
    expect(buildShippingOrderListQueryParams({ activeFilters: { clientUpdates: true } })).toEqual({
      client_update_unseen: true,
    });
    expect(buildShippingOrderListQueryParams({ activeFilters: {} })).not.toHaveProperty(
      "client_update_unseen"
    );
  });

  test("the Edited by client chip returns every client-edited order, optionally since a date", () => {
    expect(buildShippingOrderListQueryParams({ activeFilters: { clientEdited: true } })).toEqual({
      client_updated: true,
    });
    expect(
      buildShippingOrderListQueryParams({
        activeFilters: { clientEdited: true },
        clientUpdatedSince: "2026-10-01",
      })
    ).toEqual({ client_updated: true, client_updated_since: "2026-10-01" });
    // ignored without the chip, and when the date is malformed
    expect(
      buildShippingOrderListQueryParams({ activeFilters: {}, clientUpdatedSince: "2026-10-01" })
    ).toEqual({});
    expect(
      buildShippingOrderListQueryParams({
        activeFilters: { clientEdited: true },
        clientUpdatedSince: "01/10/2026",
      })
    ).toEqual({ client_updated: true });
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

  test("detects a list the server did not sort, ignoring rows without a date", () => {
    const rows = (...dates) => dates.map((so_delivery_date) => ({ so_delivery_date }));
    expect(isOrderedByCaseClosedDate(rows("2026-01-01", false, "2026-02-01"), "asc")).toBe(true);
    expect(isOrderedByCaseClosedDate(rows("2026-02-01", "", "2026-01-01"), "desc")).toBe(true);
    expect(isOrderedByCaseClosedDate(rows("2026-02-01", "2026-01-01"), "asc")).toBe(false);
  });
});
