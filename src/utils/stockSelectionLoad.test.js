import { describeStockLoadErrors, loadStockItemsByIds } from './stockSelectionLoad';

const idsOf = (n, start = 1) => Array.from({ length: n }, (_, i) => start + i);
const okPage = (params) => ({ stock_list: params.ids.map((id) => ({ id })) });

describe('loadStockItemsByIds', () => {
  it('loads in chunks of 100 with the expected params', async () => {
    const fetchPage = jest.fn(async (params) => okPage(params));
    const out = await loadStockItemsByIds({ ids: idsOf(250), fetchPage, sortBy: 'id' });
    expect(fetchPage).toHaveBeenCalledTimes(3);
    expect(fetchPage.mock.calls[0][0]).toEqual({
      ids: idsOf(100),
      active: 'all',
      sort_by: 'id',
      page: 1,
      page_size: 100,
    });
    expect(fetchPage.mock.calls[2][0].page_size).toBe(50);
    expect(out.rows.map((r) => r.id)).toEqual(idsOf(250));
    expect(out.missingIds).toEqual([]);
    expect(out.unsupported).toBe(false);
    expect(out.errors).toEqual([]);
  });

  it('omits sort_by when not given', async () => {
    const fetchPage = jest.fn(async (params) => okPage(params));
    await loadStockItemsByIds({ ids: [1], fetchPage });
    expect(fetchPage.mock.calls[0][0]).not.toHaveProperty('sort_by');
  });

  it('keeps at most 2 requests in flight', async () => {
    let active = 0;
    let peak = 0;
    const fetchPage = async (params) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      return okPage(params);
    };
    await loadStockItemsByIds({ ids: idsOf(500), fetchPage });
    expect(peak).toBe(2);
  });

  it('reports a failing chunk in errors and lists its ids as missing', async () => {
    const fetchPage = jest.fn(async (params) => {
      if (params.ids[0] === 101) throw new Error('boom');
      return okPage(params);
    });
    const out = await loadStockItemsByIds({ ids: idsOf(150), fetchPage });
    expect(out.errors).toHaveLength(1);
    expect(out.missingIds).toEqual(idsOf(50, 101));
    expect(out.rows).toHaveLength(100);
  });

  it('lists ids the server did not return as missing', async () => {
    const fetchPage = async () => ({ stock_list: [{ id: 1 }] });
    const out = await loadStockItemsByIds({ ids: [1, 2], fetchPage });
    expect(out.missingIds).toEqual([2]);
    expect(out.unsupported).toBe(false);
  });

  it('marks the result unsupported when the filter was ignored', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchPage = async () => ({ stock_list: [{ id: 1 }, { id: 8 }, { id: 9 }] });
    const out = await loadStockItemsByIds({ ids: [1, 2], fetchPage });
    expect(out.unsupported).toBe(true);
    expect(out.rows.map((r) => r.id)).toEqual([1]);
    expect(out.missingIds).toEqual([2]);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('does nothing for no ids', async () => {
    const fetchPage = jest.fn();
    const out = await loadStockItemsByIds({ ids: [], fetchPage });
    expect(fetchPage).not.toHaveBeenCalled();
    expect(out).toEqual({ rows: [], missingIds: [], unsupported: false, errors: [] });
  });
});

describe('describeStockLoadErrors', () => {
  it('shows the backend message of a 400', () => {
    const msg = describeStockLoadErrors([new Error('ids must be a comma separated list of numbers.')]);
    expect(msg).toBe('Could not load the latest rows. ids must be a comma separated list of numbers. Showing saved copies of the selected items.');
  });

  it('falls back to a generic message', () => {
    expect(describeStockLoadErrors([])).toBe('Could not load the latest rows. Showing saved copies of the selected items.');
  });
});
