import api from "./axios";
import { getStockListApi } from "./stock";

jest.mock("./axios", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));
jest.mock("../components/ApiModal", () => ({ showApiModal: jest.fn() }));

describe("stock list ids filter", () => {
  beforeEach(() => {
    api.get.mockResolvedValue({ data: { status: "success", stock_list: [{ id: 1 }], total_count: 1 } });
  });
  afterEach(() => jest.clearAllMocks());

  const sentParams = () => api.get.mock.calls[0][1].params;

  test("sends ids as a comma string, from an array or a string", async () => {
    await getStockListApi({ ids: [1, 2, 3], active: "all", page: 1, page_size: 3 });
    expect(sentParams()).toMatchObject({ ids: "1,2,3", active: "all", page: 1, page_size: 3 });
    await getStockListApi({ ids: "4, 5" });
    expect(api.get.mock.calls[1][1].params.ids).toBe("4,5");
  });

  test("leaves ids out when empty or invalid", async () => {
    await getStockListApi({ ids: [] });
    await getStockListApi({ ids: ["x", ""] });
    await getStockListApi({});
    api.get.mock.calls.forEach((call) => expect(call[1].params).not.toHaveProperty("ids"));
  });

  test("other params are unchanged", async () => {
    await getStockListApi({ page: 2, page_size: 25 });
    expect(sentParams()).toEqual({ page: 2, page_size: 25, sort_by: "id", sort_order: "desc" });
  });
});
