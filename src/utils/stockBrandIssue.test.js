import { stockListHasSearchFilters } from "./stockListFetchParams";
import { getStockListApi } from "api/stock";
import api from "api/axios";

jest.mock("api/axios", () => ({ get: jest.fn(), post: jest.fn() }));
// api/stock imports the API modal; Chakra does not resolve under Jest
jest.mock("components/ApiModal", () => () => null);

test("the Brand Issue filter counts as a search and is sent to the stock list", async () => {
  expect(stockListHasSearchFilters({ brand_issue: "X" })).toBe(true);
  api.get.mockResolvedValue({ data: { status: "success", stock_list: [] } });
  await getStockListApi({ brand_issue: "X" });
  expect(api.get.mock.calls[0][1].params.brand_issue).toBe("X");
});
