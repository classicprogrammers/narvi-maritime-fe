import { buildChunkedBulkRetryRequests, runBulkInChunks, throwIfAllFailed } from "./ledgerBulkChunks";
import { COST_BULK_FIELDS, buildBulkUpdatePayload } from "./ledgerBulkEdit";

const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
const okResult = async ({ ids }) => ({ updated_count: ids.length, ids, updated_fields: ["date_paid"] });
let okCall;

// CRA resets jest.fn implementations between tests, so build it per test
beforeEach(() => {
  okCall = jest.fn(okResult);
});

describe("runBulkInChunks", () => {
  it("makes one call for 500 or fewer ids", async () => {
    const res = await runBulkInChunks({ ids: range(500), values: { a: 1 }, call: okCall });
    expect(okCall).toHaveBeenCalledTimes(1);
    expect(okCall).toHaveBeenCalledWith({ ids: range(500), values: { a: 1 } });
    expect(res).toEqual({ updated_count: 500, ids: range(500), updated_fields: ["date_paid"], failedIds: [] });
  });

  it("splits 1340 ids into 3 sequential calls with progress", async () => {
    let active = 0;
    let peak = 0;
    const call = jest.fn(async (payload) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 2));
      active -= 1;
      return okResult(payload);
    });
    const progress = [];
    const res = await runBulkInChunks({ ids: range(1340), values: {}, call, onProgress: (p) => progress.push(p) });
    expect(call.mock.calls.map(([p]) => p.ids.length)).toEqual([500, 500, 340]);
    expect(peak).toBe(1);
    expect(progress).toEqual([
      { done: 0, total: 1340 },
      { done: 500, total: 1340 },
      { done: 1000, total: 1340 },
      { done: 1340, total: 1340 },
    ]);
    expect(res.updated_count).toBe(1340);
    expect(res.failedIds).toEqual([]);
  });

  it("stops on the first thrown chunk and fails it plus all unsent ids", async () => {
    const call = jest.fn(async (payload) => {
      if (payload.ids[0] === 501) throw new Error("boom");
      return okResult(payload);
    });
    const progress = [];
    const res = await runBulkInChunks({ ids: range(1340), values: {}, call, onProgress: (p) => progress.push(p) });
    expect(call).toHaveBeenCalledTimes(2);
    expect(res.failedIds).toEqual(range(1340).slice(500));
    expect(res.updated_count).toBe(500);
    expect(res.ids).toEqual(range(500));
    expect(progress[progress.length - 1]).toEqual({ done: 500, total: 1340 });
  });

  it("fails every id when the first chunk throws", async () => {
    const call = jest.fn(async () => {
      throw new Error("boom");
    });
    const res = await runBulkInChunks({ ids: range(700), values: {}, call });
    expect(call).toHaveBeenCalledTimes(1);
    expect(res.failedIds).toEqual(range(700));
    expect(() => throwIfAllFailed(res, 700, new Error("boom"))).toThrow("boom");
  });

  it("treats ids the server did not confirm as failed", async () => {
    const call = async ({ ids }) => ({ updated_count: ids.length - 1, ids: ids.slice(1) });
    const res = await runBulkInChunks({ ids: [1, 2, 3], values: {}, call });
    expect(res.failedIds).toEqual([1]);
    expect(res.ids).toEqual([2, 3]);
    expect(res.updated_count).toBe(2);
  });

  it("handles no ids", async () => {
    const res = await runBulkInChunks({ ids: [], values: {}, call: okCall });
    expect(okCall).not.toHaveBeenCalled();
    expect(res.failedIds).toEqual([]);
  });
});

describe("throwIfAllFailed", () => {
  it("rethrows the call error when every id failed", () => {
    const err = new Error("boom");
    expect(() => throwIfAllFailed({ failedIds: [1, 2] }, 2, err)).toThrow(err);
  });

  it("returns the result when only some ids failed or no call threw", () => {
    const partial = { failedIds: [1] };
    expect(throwIfAllFailed(partial, 2, null)).toBe(partial);
    const unconfirmed = { failedIds: [1, 2] };
    expect(throwIfAllFailed(unconfirmed, 2, null)).toBe(unconfirmed);
  });
});

describe("throwIfAllFailed partial failure reason", () => {
  it("attaches message and status so the draft keeps the real reason", () => {
    const err = Object.assign(new Error("x"), { response: { status: 422 } });
    const out = throwIfAllFailed({ failedIds: [1], updated_count: 1 }, 2, err, "Bad value");
    expect(out).toEqual({ failedIds: [1], updated_count: 1, message: "Bad value", status: 422 });
  });
});

describe("buildChunkedBulkRetryRequests", () => {
  it("builds one request per chunk of at most 500 ids", () => {
    const payload = { ids: range(1340), values: { a: 1 } };
    const reqs = buildChunkedBulkRetryRequests("bulkUpdateLedgerCosts", payload, range(1200));
    expect(reqs.map((r) => r.args[0].ids.length)).toEqual([500, 500, 200]);
    expect(reqs[0].api).toBe("bulkUpdateLedgerCosts");
    expect(reqs[0].args[0].values).toEqual({ a: 1 });
  });

  it("falls back to the payload ids", () => {
    const reqs = buildChunkedBulkRetryRequests("x", { ids: range(501), values: {} });
    expect(reqs).toHaveLength(2);
  });
});

describe("agent paid date and pending approval in one bulk action", () => {
  it("sends both fields in every chunk and every retry request", async () => {
    const payload = buildBulkUpdatePayload(
      range(1100),
      { date_agent_paid: "2026-12-05", agent_paid_pending: "true" },
      COST_BULK_FIELDS
    );
    const expected = { date_agent_paid: "2026-12-05", agent_paid_pending: true };
    expect(payload.values).toEqual(expected);

    const call = jest.fn(okResult);
    await runBulkInChunks({ ids: payload.ids, values: payload.values, call });
    expect(call).toHaveBeenCalledTimes(3);
    call.mock.calls.forEach(([sent]) => expect(sent.values).toEqual(expected));

    const retries = buildChunkedBulkRetryRequests("bulkUpdateLedgerCosts", payload, range(1100));
    expect(retries).toHaveLength(3);
    retries.forEach((r) => expect(r.args[0].values).toEqual(expected));
  });
});
