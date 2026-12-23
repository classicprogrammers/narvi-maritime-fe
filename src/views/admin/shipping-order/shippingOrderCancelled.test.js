import { normalizeOrder } from "./shippingOrderUtils";

const raw = { id: 1, next_action: "2026-12-30", so_delivery_date: "2026-12-20" };

test("a cancelled order has no Next Action or SO Case Closed Date", () => {
  expect(normalizeOrder({ ...raw, done: "cancelled" })).toMatchObject({ next_action: "", so_delivery_date: "" });
});

test("other statuses keep both dates", () => {
  expect(normalizeOrder({ ...raw, done: "done" })).toMatchObject({
    next_action: "2026-12-30",
    so_delivery_date: "2026-12-20",
  });
});
