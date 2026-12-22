import api from "./axios";
import { getShippingOrders } from "./shippingOrders";

jest.mock("./axios", () => ({ __esModule: true, default: { get: jest.fn() } }));

beforeEach(() => {
  api.get.mockResolvedValue({ data: { status: "success", orders: [] } });
});

test("sends destination_type on the list request only when set", async () => {
  await getShippingOrders({ destination_type: "empty" });
  await getShippingOrders({ destination_type: "" });

  expect(api.get.mock.calls[0][0]).toBe("/api/shipping/orders");
  expect(api.get.mock.calls[0][1].params.destination_type).toBe("empty");
  expect(api.get.mock.calls[1][1].params).not.toHaveProperty("destination_type");
});
