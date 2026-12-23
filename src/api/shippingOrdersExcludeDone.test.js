import api from "./axios";
import { getShippingOrders } from "./shippingOrders";

jest.mock("./axios", () => ({ __esModule: true, default: { get: jest.fn() } }));

test("sends exclude_done on the list request only when set", async () => {
  api.get.mockResolvedValue({ data: { status: "success", orders: [] } });

  await getShippingOrders({ exclude_done: "cancelled" });
  await getShippingOrders({});

  expect(api.get.mock.calls[0][1].params.exclude_done).toBe("cancelled");
  expect(api.get.mock.calls[1][1].params).not.toHaveProperty("exclude_done");
});
