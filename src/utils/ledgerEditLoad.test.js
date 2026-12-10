import { loadLedgerRecordsByIds } from "./ledgerEditLoad";

const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
const okPage = async ({ ids }) => ({ data: ids.map((id) => ({ id })) });

describe("loadLedgerRecordsByIds", () => {
  it.each([
    [1, 1],
    [100, 1],
    [101, 2],
    [200, 2],
  ])("loads %i ids in %i request(s)", async (size, calls) => {
    const fetchPage = jest.fn(okPage);
    const { byId, failedIds } = await loadLedgerRecordsByIds({ ids: range(size), fetchPage });
    expect(fetchPage).toHaveBeenCalledTimes(calls);
    fetchPage.mock.calls.forEach(([params]) => {
      expect(params.ids.length).toBeLessThanOrEqual(100);
      expect(params.page_size).toBe(params.ids.length);
    });
    expect(Object.keys(byId)).toHaveLength(size);
    expect(failedIds).toEqual([]);
  });

  it("marks only the ids of a failed chunk", async () => {
    const fetchPage = jest.fn(async (params) => {
      if (params.ids[0] === 101) throw new Error("boom");
      return okPage(params);
    });
    const { byId, failedIds } = await loadLedgerRecordsByIds({ ids: range(250), fetchPage });
    expect(failedIds).toEqual(range(250).slice(100, 200));
    expect(Object.keys(byId)).toHaveLength(150);
  });

  it("leaves ids a chunk did not return out of both results", async () => {
    const fetchPage = async () => ({ data: [{ id: 1 }] });
    const { byId, failedIds } = await loadLedgerRecordsByIds({ ids: [1, 2], fetchPage });
    expect(Object.keys(byId)).toEqual(["1"]);
    expect(failedIds).toEqual([]);
  });

  it("never runs more than 3 requests at once", async () => {
    let active = 0;
    let peak = 0;
    const fetchPage = async (params) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active -= 1;
      return okPage(params);
    };
    await loadLedgerRecordsByIds({ ids: range(1000), fetchPage });
    expect(peak).toBe(3);
  });

  it("reports progress", async () => {
    const seen = [];
    await loadLedgerRecordsByIds({ ids: range(150), fetchPage: okPage, concurrency: 1, onProgress: (n) => seen.push(n) });
    expect(seen).toEqual([100, 150]);
  });

  it("handles no ids", async () => {
    const fetchPage = jest.fn();
    expect(await loadLedgerRecordsByIds({ ids: [], fetchPage })).toEqual({ byId: {}, failedIds: [] });
    expect(fetchPage).not.toHaveBeenCalled();
  });
});
