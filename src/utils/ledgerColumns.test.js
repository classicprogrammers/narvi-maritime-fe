import {
  moveColumnsToEnd,
  placeColumnAfter,
  withRequiredColumns,
  COST_COLUMNS,
  INVOICE_COLUMNS,
  COST_TABLE_ENTRY_COLUMNS,
  INVOICE_TABLE_ENTRY_COLUMNS,
  COST_TABLE_EDIT_COLUMNS,
  INVOICE_TABLE_EDIT_COLUMNS,
  mergeServerColumns,
  arrangeCostColumns,
  toCostListColumns,
  toInvoiceListColumns,
} from "./ledgerColumns";
import { COST_SORT_KEYS, INVOICE_SORT_KEYS } from "./ledgerListQuery";
import { emptyCostForm } from "views/admin/ledger/cost/ledgerCostUtils";
import { emptyInvoiceForm } from "views/admin/ledger/invoice/ledgerInvoiceUtils";

const coveredKeys = (columns) =>
  new Set(columns.flatMap((c) => [c.key, ...(c.covers || [])]));

describe("edit table columns", () => {
  const editable = (cols) => cols.filter((c) => !c.derived).map((c) => c.key);
  const entryEditable = (cols, readOnly) => cols.filter((c) => !c.derived && !readOnly.includes(c.key)).map((c) => c.key);

  test("cost editable keys are the entry columns minus SO Number and Invoice Number", () => {
    expect(editable(COST_TABLE_EDIT_COLUMNS)).toEqual(entryEditable(COST_TABLE_ENTRY_COLUMNS, ["sale_order_id", "invoices"]));
  });

  test("invoice editable keys are the entry columns minus SO Number and Invoice Number plus Issued By", () => {
    expect(editable(INVOICE_TABLE_EDIT_COLUMNS)).toEqual([
      "issued_by_id",
      ...entryEditable(INVOICE_TABLE_ENTRY_COLUMNS, ["sale_order_id", "invoice_number"]),
    ]);
  });

  test("Issued By follows Invoice Number in the list and the edit table", () => {
    const listKeys = INVOICE_COLUMNS.map((c) => c.key);
    expect(listKeys[listKeys.indexOf("invoice_number") + 1]).toBe("issued_by");
    const editKeys = INVOICE_TABLE_EDIT_COLUMNS.map((c) => c.key);
    expect(editKeys[editKeys.indexOf("invoice_number") + 1]).toBe("issued_by_id");
    expect(INVOICE_TABLE_EDIT_COLUMNS.find((c) => c.key === "issued_by_id")).toMatchObject({ type: "issuer" });
  });

  test("Issued By is in Cost DB after Invoice Number (list) and as an issuer cell (tables)", () => {
    const listKeys = COST_COLUMNS.map((c) => c.key);
    expect(listKeys[listKeys.indexOf("invoice_number") + 1]).toBe("issued_by");
    expect(COST_COLUMNS.find((c) => c.key === "issued_by")).toMatchObject({ sortKey: "issued_by" });
    expect(COST_TABLE_EDIT_COLUMNS.find((c) => c.key === "issued_by_id")).toMatchObject({ type: "issuer" });
    expect(COST_TABLE_ENTRY_COLUMNS.find((c) => c.key === "issued_by_id")).toMatchObject({ type: "issuer" });
  });

  test("read-only columns are marked derived", () => {
    const derived = (cols) => cols.filter((c) => c.derived).map((c) => c.key);
    expect(derived(COST_TABLE_EDIT_COLUMNS)).toEqual(
      expect.arrayContaining(["sale_order_id", "invoices", "so_done_status", "client_case_invoice_ref", "client", "vessel_name", "usd_cost", "invoice_file"])
    );
    expect(derived(INVOICE_TABLE_EDIT_COLUMNS)).toEqual(
      expect.arrayContaining(["sale_order_id", "invoice_number", "so_done_status", "client_case_invoice_ref", "client", "vessel_name", "usd_amount", "invoice_balance", "payment_status"])
    );
    expect(COST_TABLE_EDIT_COLUMNS.find((c) => c.key === "sale_order_id")).toMatchObject({ type: "so" });
    expect(COST_TABLE_EDIT_COLUMNS.find((c) => c.key === "invoice_file")).toMatchObject({ type: "file" });
  });

  test("file column follows Invoice Number and keys are unique", () => {
    const keys = COST_TABLE_EDIT_COLUMNS.map((c) => c.key);
    expect(keys[keys.indexOf("invoices") + 1]).toBe("invoice_file");
    [COST_TABLE_EDIT_COLUMNS, INVOICE_TABLE_EDIT_COLUMNS].forEach((cols) => {
      const k = cols.map((c) => c.key);
      expect(new Set(k).size).toBe(k.length);
    });
  });
});

describe("ledgerColumns", () => {
  test("every sortKey is in the backend whitelist", () => {
    const costKeys = COST_COLUMNS.map((c) => c.sortKey).filter(Boolean);
    const invoiceKeys = INVOICE_COLUMNS.map((c) => c.sortKey).filter(Boolean);
    expect(costKeys.filter((k) => !COST_SORT_KEYS.includes(k))).toEqual([]);
    expect(invoiceKeys.filter((k) => !INVOICE_SORT_KEYS.includes(k))).toEqual([]);
  });

  test("cost list has a column for every form field", () => {
    const covered = coveredKeys(COST_COLUMNS);
    Object.keys(emptyCostForm()).forEach((key) => expect(covered.has(key)).toBe(true));
  });

  test("invoice list has a column for every form field", () => {
    const covered = coveredKeys(INVOICE_COLUMNS);
    Object.keys(emptyInvoiceForm()).forEach((key) => expect(covered.has(key)).toBe(true));
  });

  test("mergeServerColumns follows the server order and labels", () => {
    const merged = mergeServerColumns(
      [
        { key: "so_number", label: "SO" },
        { key: "agent_label", label: "Agent ID" },
        { key: "mystery", label: "Mystery" },
        { key: "agent_label", label: "dup" },
      ],
      COST_COLUMNS
    );
    expect(merged.map((c) => c.key)).toEqual(["so_number", "agent_label", "mystery"]);
    expect(merged[1]).toMatchObject({ label: "Agent ID", sortKey: "agent" });
    expect(merged[2]).toMatchObject({ type: "text", label: "Mystery" });
  });

  test("mergeServerColumns falls back to the local list", () => {
    expect(mergeServerColumns(undefined, COST_COLUMNS)).toBe(COST_COLUMNS);
    expect(mergeServerColumns([], COST_COLUMNS)).toBe(COST_COLUMNS);
  });

  test("column keys are unique", () => {
    [COST_COLUMNS, INVOICE_COLUMNS, COST_TABLE_ENTRY_COLUMNS, INVOICE_TABLE_ENTRY_COLUMNS].forEach((cols) => {
      const keys = cols.map((c) => c.key);
      expect(new Set(keys).size).toBe(keys.length);
    });
  });

  test("entry columns map to form fields", () => {
    const costKeys = Object.keys(emptyCostForm());
    COST_TABLE_ENTRY_COLUMNS.filter((c) => !c.derived).forEach((c) => expect(costKeys).toContain(c.key));
    const invKeys = Object.keys(emptyInvoiceForm());
    INVOICE_TABLE_ENTRY_COLUMNS.filter((c) => !c.derived).forEach((c) => expect(invKeys).toContain(c.key));
  });
});

describe("edit table headings match form-view labels", () => {
  const label = (cols, key) => cols.find((c) => c.key === key)?.label;

  test("cost headings", () => {
    expect(label(COST_TABLE_EDIT_COLUMNS, "currency_amount")).toBe("Currency Amount");
    expect(label(COST_TABLE_EDIT_COLUMNS, "roe_invoice_date")).toBe("Rate of Exchange on Invoice Date");
    expect(label(COST_TABLE_EDIT_COLUMNS, "gst_in_amount")).toBe("GST in Amount");
    expect(label(COST_TABLE_EDIT_COLUMNS, "date_agent_invoice")).toBe("Date Agent Invoice");
    expect(label(COST_TABLE_EDIT_COLUMNS, "date_due_agent")).toBe("Date Due Agent");
    expect(label(COST_TABLE_EDIT_COLUMNS, "date_agent_paid")).toBe("Date Agent Paid");
  });

  test("invoice headings", () => {
    expect(label(INVOICE_TABLE_EDIT_COLUMNS, "date_sales_invoice")).toBe("Date Sales Invoice");
    expect(label(INVOICE_TABLE_EDIT_COLUMNS, "currency_amount")).toBe("Currency Amount");
    expect(label(INVOICE_TABLE_EDIT_COLUMNS, "date_due")).toBe("Date Due");
    expect(label(INVOICE_TABLE_EDIT_COLUMNS, "date_paid")).toBe("Date Paid");
    expect(label(INVOICE_TABLE_EDIT_COLUMNS, "vessel_name")).toBe("Vessel Name");
  });
});

describe("arrangeCostColumns", () => {
  const keys = (cols) => cols.map((c) => c.key);

  test("uses the client's order and drops SO Agent", () => {
    const arranged = arrangeCostColumns(COST_COLUMNS);
    expect(keys(arranged).slice(0, 4)).toEqual(["so_number", "invoice_number", "currency_code", "currency_amount"]);
    const paid = keys(arranged).indexOf("date_agent_paid");
    expect(keys(arranged).slice(paid + 1, paid + 5)).toEqual(["internal_remarks", "agent_label", "client", "vessel_name"]);
    expect(keys(arranged)).not.toContain("so_agent");
    expect(keys(arranged).indexOf("invoice_file")).toBeGreaterThan(keys(arranged).indexOf("so_create_date"));
    expect(keys(arranged).indexOf("so_done_status")).toBeLessThan(keys(arranged).indexOf("biz_category"));
  });

  test("drops a second SO Created column and keeps unlisted server columns after the listed ones", () => {
    const arranged = arrangeCostColumns([
      { key: "extra", label: "Extra" },
      { key: "so_created", label: "SO Created" },
      { key: "other", label: "SO Created" },
      { key: "usd_cost", label: "USD Cost" },
      { key: "so_number", label: "SO" },
    ]);
    expect(keys(arranged)).toEqual(["so_number", "usd_cost", "extra"]);
  });
});

describe("toCostListColumns", () => {
  const list = toCostListColumns(arrangeCostColumns(COST_COLUMNS));

  test("shows the client's columns, order and headings without ROE", () => {
    expect(list.slice(0, 18).map((c) => c.label)).toEqual([
      "SO", "Invoice Nos", "CUR", "Amount", "GST", "USD Cost", "Date Agent Inv", "Date Due Agent",
      "Date Paid Agent", "Internal Remarks", "Agent", "Client", "Vessel Name", "Destination", "SO Status",
      "Biz Category", "SO Create Date", "Invoice File",
    ]);
    expect(list.map((c) => c.key)).not.toContain("roe_invoice_date");
  });

  test("puts the server's Destination Type column right after Destination", () => {
    const columns = arrangeCostColumns([
      { key: "so_done_status" },
      { key: "dest_type", label: "Destination Type" },
      { key: "destination" },
    ]);
    expect(columns.map((c) => c.key)).toEqual(["destination", "dest_type", "so_done_status"]);
  });

  test("keeps ROE and the full headings for the record view", () => {
    const full = arrangeCostColumns(COST_COLUMNS);
    expect(full.find((c) => c.key === "roe_invoice_date")).toBeDefined();
    expect(full.find((c) => c.key === "currency_code").label).toBe("Currency");
  });
});

describe("toInvoiceListColumns", () => {
  test("keeps the order, shortens headings and leaves ROE out", () => {
    const list = toInvoiceListColumns(INVOICE_COLUMNS);
    expect(list.map((c) => c.key)).toEqual(INVOICE_COLUMNS.map((c) => c.key).filter((k) => k !== "roe"));
    expect(list.find((c) => c.key === "currency_code").label).toBe("CUR");
    expect(list.find((c) => c.key === "gst_out_amount").label).toBe("GST");
  });
});

describe("withRequiredColumns", () => {
  const local = [{ key: "a" }, { key: "b" }, { key: "c" }];

  test("adds a column the server left out after its local neighbour", () => {
    const merged = withRequiredColumns([{ key: "a" }, { key: "x" }], local, ["c"]);
    expect(merged.map((col) => col.key)).toEqual(["a", "c", "x"]);
  });

  test("leaves a column the server sent where it is", () => {
    const server = [{ key: "c", label: "Server label" }, { key: "a" }];
    expect(withRequiredColumns(server, local, ["c"])).toEqual(server);
  });
});

describe("placeColumnAfter", () => {
  const keys = (columns) => columns.map((col) => col.key);

  test("moves the column straight after the anchor", () => {
    const columns = [{ key: "bank" }, { key: "status" }, { key: "remarks" }];
    expect(keys(placeColumnAfter(columns, "bank", ["status"]))).toEqual(["status", "bank", "remarks"]);
  });

  test("uses whichever anchor the list has", () => {
    const columns = [{ key: "bank" }, { key: "status_label" }, { key: "remarks" }];
    expect(keys(placeColumnAfter(columns, "bank", ["status", "status_label"]))).toEqual([
      "status_label",
      "bank",
      "remarks",
    ]);
  });

  test("leaves the list alone when a column is missing", () => {
    const columns = [{ key: "status" }, { key: "remarks" }];
    expect(placeColumnAfter(columns, "bank", ["status"])).toBe(columns);
    expect(placeColumnAfter(columns, "remarks", ["bank"])).toBe(columns);
  });
});

describe("moveColumnsToEnd", () => {
  test("puts the named columns last in the given order and skips missing ones", () => {
    const columns = [{ key: "issued_by" }, { key: "a" }, { key: "files" }, { key: "b" }];
    expect(moveColumnsToEnd(columns, ["files", "issued_by", "none"]).map((col) => col.key)).toEqual([
      "a",
      "b",
      "files",
      "issued_by",
    ]);
  });
});
