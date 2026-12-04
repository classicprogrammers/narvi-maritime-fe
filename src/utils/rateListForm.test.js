import {
  buildRateApiPayload,
  buildRateCreatePayload,
  buildRateUpdateLine,
  mapRateItemToFormRow,
} from "./rateListForm";

const apiRate = { id: 7, rate_type: "general", rate_name: "THC", currency_id: { id: 1 }, shipment_type: "export" };

describe("empty dates from the API", () => {
  test("a false date is an empty form value and is not sent on copy", () => {
    const rate = { ...apiRate, last_update: false };
    const row = mapRateItemToFormRow(rate);
    expect(row.last_update).toBe("");
    const payload = buildRateCreatePayload({ ...row, id: undefined });
    expect(payload).not.toHaveProperty("last_update");
  });

  test.each([false, "false", "False", "N/A", "   ", null, undefined])(
    "a form row holding %p never sends a date",
    (bad) => {
      const row = { ...mapRateItemToFormRow(apiRate), last_update: bad };
      const payload = buildRateCreatePayload(row);
      expect(payload).not.toHaveProperty("last_update");
    }
  );

  test("update payload clears an empty date with null, not false", () => {
    const row = { ...mapRateItemToFormRow(apiRate), id: 7, last_update: false };
    expect(buildRateApiPayload(row).last_update).toBeNull();
  });

  test("dates with a time part keep only the date", () => {
    const row = { ...mapRateItemToFormRow(apiRate), last_update: "2026-12-31 00:00:00" };
    expect(buildRateCreatePayload(row).last_update).toBe("2026-12-31");
  });

  test("real dates are kept in YYYY-MM-DD", () => {
    expect(mapRateItemToFormRow({ ...apiRate, last_update: "09-11-2026" }).last_update).toBe("2026-11-09");
    expect(mapRateItemToFormRow({ ...apiRate, last_update: "31/12/2026" }).last_update).toBe("2026-12-31");
  });

  test("Valid Until is no longer read or sent", () => {
    const row = mapRateItemToFormRow({ ...apiRate, valid_until: "2026-12-31" });
    expect(row).not.toHaveProperty("valid_until");
    expect(buildRateApiPayload({ ...row, id: 7 })).not.toHaveProperty("valid_until");
    expect(buildRateCreatePayload(row)).not.toHaveProperty("valid_until");
  });
});

describe("shipment type in rate payloads", () => {
  test("a copied rate keeps its shipment type", () => {
    const copy = { ...mapRateItemToFormRow(apiRate), id: undefined, rate_type: "client_specific", client_id: 3 };
    expect(buildRateCreatePayload(copy).shipment_type).toBe("export");
  });

  test("a rate without a type is sent as both", () => {
    const { shipment_type: _omit, ...legacy } = apiRate;
    expect(mapRateItemToFormRow(legacy).shipment_type).toBe("both");
    expect(buildRateCreatePayload(mapRateItemToFormRow(legacy)).shipment_type).toBe("both");
  });

  test("update line only carries the type when it changed", () => {
    const original = mapRateItemToFormRow(apiRate);
    expect(buildRateUpdateLine(original, original)).toBeNull();
    expect(buildRateUpdateLine({ ...original, shipment_type: "import_dob" }, original)).toEqual({
      id: 7,
      shipment_type: "import_dob",
    });
  });
});

describe("Group Sort Order", () => {
  test("an unset value from the API (false) is empty in the form", () => {
    expect(mapRateItemToFormRow({ ...apiRate, group_sort_order: false }).group_sort_order).toBe("");
    expect(mapRateItemToFormRow({ ...apiRate, group_sort_order: 3 }).group_sort_order).toBe(3);
  });

  test("a whole number of 1 or more is sent, anything else means not set", () => {
    const form = (value) => ({ ...mapRateItemToFormRow(apiRate), group_sort_order: value });
    expect(buildRateApiPayload(form("2")).group_sort_order).toBe(2);
    expect(buildRateApiPayload(form("")).group_sort_order).toBeNull();
    expect(buildRateApiPayload(form("0")).group_sort_order).toBeNull();
    expect(buildRateApiPayload(form("1.5")).group_sort_order).toBeNull();
    expect(buildRateApiPayload(form("abc")).group_sort_order).toBeNull();
  });

  test("create sends it only when set, update sends a change", () => {
    const original = mapRateItemToFormRow({ ...apiRate, group_sort_order: false });
    expect(buildRateCreatePayload(original)).not.toHaveProperty("group_sort_order");
    expect(buildRateCreatePayload({ ...original, group_sort_order: "4" }).group_sort_order).toBe(4);
    expect(buildRateUpdateLine({ ...original, group_sort_order: "4" }, original)).toEqual({
      id: 7,
      group_sort_order: 4,
    });
  });
});
