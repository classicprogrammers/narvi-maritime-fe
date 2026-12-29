import { buildPayloadFromForm, isCostConfirmationNeeded, validateShippingOrderServiceBoat } from "./shippingOrderUtils";

const viaBoat = (paidBy, confirmed = "") => ({
  delivery_via_service_boat: true,
  service_boat_paid_by: paidBy,
  cost_confirmed_to_client: confirmed,
});

describe("service boat cost confirmation", () => {
  it("is not needed when paid by Others", () => {
    expect(isCostConfirmationNeeded("others")).toBe(false);
    expect(isCostConfirmationNeeded("Other")).toBe(false);
    expect(validateShippingOrderServiceBoat(viaBoat("others"))).toBeNull();
  });

  it("is still required when paid by Narvi", () => {
    expect(isCostConfirmationNeeded("narvi")).toBe(true);
    expect(validateShippingOrderServiceBoat(viaBoat("narvi"))).toMatch(/cost has been confirmed/);
    expect(validateShippingOrderServiceBoat(viaBoat("narvi", "yes"))).toBeNull();
  });

  it("still requires paid by to be selected", () => {
    expect(isCostConfirmationNeeded("")).toBe(true);
    expect(validateShippingOrderServiceBoat(viaBoat(""))).toMatch(/paid by/);
  });

  it("asks nothing when not delivered via service boat", () => {
    expect(validateShippingOrderServiceBoat({ delivery_via_service_boat: false })).toBeNull();
  });
});

describe("undoing service boat on update", () => {
  it("clears paid by and the confirmation when unticked", () => {
    const original = viaBoat("narvi", "yes");
    const payload = buildPayloadFromForm({ ...original, delivery_via_service_boat: false }, true, original);
    expect(payload).toMatchObject({
      delivery_via_service_boat: false,
      service_boat_paid_by: false,
      cost_confirmed_to_client: false,
    });
  });

  it("sends nothing when service boat is unchanged", () => {
    const original = viaBoat("others");
    const payload = buildPayloadFromForm({ ...original }, true, original);
    expect(payload).not.toHaveProperty("delivery_via_service_boat");
    expect(payload).not.toHaveProperty("service_boat_paid_by");
    expect(payload).not.toHaveProperty("cost_confirmed_to_client");
  });
});
