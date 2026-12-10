import {
  STOCK_EDIT_MAX,
  STOCK_LIST_IDS_FILTER_ENABLED,
  addToSelection,
  chunkIds,
  classifySelectedItems,
  createEmptySelection,
  formatSelectionLabel,
  getStockRowKey,
  normalizeStockId,
  pickRequestedRows,
  refreshSnapshots,
  removeFromSelection,
  resolveSelectedItems,
  validateEditSelection,
} from './stockSelection';

const row = (id, extra = {}) => ({ id, ...extra });

describe('stockSelection gate', () => {
  it('keeps the proposed ids filter off', () => {
    expect(STOCK_LIST_IDS_FILTER_ENABLED).toBe(false);
  });
});

describe('normalizeStockId', () => {
  it('accepts positive integers only', () => {
    expect(normalizeStockId(5)).toBe(5);
    expect(normalizeStockId(' 12 ')).toBe(12);
    expect(normalizeStockId(0)).toBeNull();
    expect(normalizeStockId(-3)).toBeNull();
    expect(normalizeStockId('1.5')).toBeNull();
    expect(normalizeStockId('abc')).toBeNull();
    expect(normalizeStockId(null)).toBeNull();
    expect(normalizeStockId(true)).toBeNull();
  });
});

describe('addToSelection', () => {
  it('keeps pick order, dedupes and stores snapshots', () => {
    const first = addToSelection(createEmptySelection(), [row(3), row(1), row(3)]);
    expect(first.state.ids).toEqual([3, 1]);
    expect(first.added).toBe(2);
    const second = addToSelection(first.state, [row(2), row(1, { name: 'new' })]);
    expect(second.state.ids).toEqual([3, 1, 2]);
    expect(second.state.snapshots[1].name).toBe('new');
    expect(second.added).toBe(1);
  });

  it('caps at max and counts skipped', () => {
    const rows = Array.from({ length: 7 }, (_, i) => row(i + 1));
    const { state, added, skipped } = addToSelection(createEmptySelection(), rows, 5);
    expect(state.ids).toHaveLength(5);
    expect(added).toBe(5);
    expect(skipped).toBe(2);
  });

  it('ignores rows without a valid id and does not mutate the input', () => {
    const start = createEmptySelection();
    const { state, added, skipped } = addToSelection(start, [row('x'), {}, null]);
    expect(state.ids).toEqual([]);
    expect(added + skipped).toBe(0);
    expect(start.ids).toEqual([]);
  });
});

describe('removeFromSelection', () => {
  it('removes ids and snapshots', () => {
    const { state } = addToSelection(createEmptySelection(), [row(1), row(2)]);
    const next = removeFromSelection({ ...state, isViewingSelected: true }, [1]);
    expect(next.ids).toEqual([2]);
    expect(Object.keys(next.snapshots)).toEqual(['2']);
    expect(next.isViewingSelected).toBe(true);
  });

  it('ends View Selected when empty', () => {
    const { state } = addToSelection(createEmptySelection(), [row(1)]);
    const next = removeFromSelection({ ...state, isViewingSelected: true }, [1]);
    expect(next.ids).toEqual([]);
    expect(next.isViewingSelected).toBe(false);
  });
});

describe('refreshSnapshots', () => {
  it('updates only selected ids', () => {
    const { state } = addToSelection(createEmptySelection(), [row(1, { v: 'old' })]);
    const next = refreshSnapshots(state, [row(1, { v: 'new' }), row(9)]);
    expect(next.snapshots[1].v).toBe('new');
    expect(next.snapshots[9]).toBeUndefined();
  });

  it('returns the same object when nothing changed', () => {
    const { state } = addToSelection(createEmptySelection(), [row(1)]);
    expect(refreshSnapshots(state, [row(9)])).toBe(state);
    expect(refreshSnapshots(state, [state.snapshots[1]])).toBe(state);
    expect(refreshSnapshots(state, [])).toBe(state);
  });
});

describe('chunkIds', () => {
  const ids = (n) => Array.from({ length: n }, (_, i) => i + 1);
  it('splits by size and keeps order', () => {
    expect(chunkIds(ids(100), 100).map((c) => c.length)).toEqual([100]);
    expect(chunkIds(ids(101), 100).map((c) => c.length)).toEqual([100, 1]);
    expect(chunkIds(ids(250), 100).map((c) => c.length)).toEqual([100, 100, 50]);
    expect(chunkIds([1, 2, 3], 1)).toEqual([[1], [2], [3]]);
  });
  it('returns nothing for size 0 or empty input and drops invalid ids', () => {
    expect(chunkIds(ids(5), 0)).toEqual([]);
    expect(chunkIds([], 100)).toEqual([]);
    expect(chunkIds([1, 'x', null, 2], 10)).toEqual([[1, 2]]);
  });
});

describe('pickRequestedRows', () => {
  it('returns requested rows in pick order and lists missing ids', () => {
    const out = pickRequestedRows([row(2), row(1)], [1, 2, 3]);
    expect(out.rows.map((r) => r.id)).toEqual([1, 2]);
    expect(out.missingIds).toEqual([3]);
    expect(out.unexpected).toBe(false);
  });
  it('flags rows that were not requested', () => {
    const out = pickRequestedRows([row(1), row(7)], [1, 2]);
    expect(out.rows.map((r) => r.id)).toEqual([1]);
    expect(out.missingIds).toEqual([2]);
    expect(out.unexpected).toBe(true);
  });
  it('flags more rows than ids', () => {
    expect(pickRequestedRows([row(1), row(1)], [1]).unexpected).toBe(true);
  });
});

describe('resolveSelectedItems', () => {
  it('prefers fetched, then loaded, then snapshot, in pick order', () => {
    const { items, missingIds } = resolveSelectedItems([3, 1, 2, 4], {
      fetched: [row(1, { s: 'fetched' })],
      loaded: [row(1, { s: 'loaded' }), row(2, { s: 'loaded' })],
      snapshots: { 1: row(1, { s: 'snap' }), 2: row(2, { s: 'snap' }), 3: row(3, { s: 'snap' }) },
    });
    expect(items.map((r) => `${r.id}:${r.s}`)).toEqual(['3:snap', '1:fetched', '2:loaded']);
    expect(missingIds).toEqual([4]);
  });
  it('dedupes ids', () => {
    expect(resolveSelectedItems([1, 1], { snapshots: { 1: row(1) } }).items).toHaveLength(1);
  });
});

describe('classifySelectedItems', () => {
  it('groups instruction and archived statuses incl. legacy spellings', () => {
    const items = [
      row(1, { stock_status: 'on_shipping' }),
      row(2, { stock_status: 'On Delivery Instr' }),
      row(3, { stock_status: 'on_a_shipping_instr' }),
      row(4, { stock_status: 'released' }),
      row(5, { stock_status: 'blank' }),
      row(6, { stock_status: 'cancelled' }),
      row(7, { stock_status: 'stock' }),
    ];
    const { onInstruction, archived } = classifySelectedItems(items);
    expect(onInstruction.map((r) => r.id)).toEqual([1, 2, 3]);
    expect(archived.map((r) => r.id)).toEqual([4, 5, 6]);
  });
});

describe('labels and limits', () => {
  it('formats the selection label', () => {
    expect(formatSelectionLabel(5, 3)).toBe('5 selected (3 on this page)');
    expect(formatSelectionLabel(5, 5)).toBe('5 selected');
  });
  it('validates the edit limit', () => {
    expect(validateEditSelection(STOCK_EDIT_MAX)).toBeNull();
    expect(validateEditSelection(STOCK_EDIT_MAX + 1)).toMatch(/up to 100 items/);
  });
});

describe('stockSelection extra cases (QA)', () => {
  it('addToSelection accepts numeric-string ids and normalizes them', () => {
    const { state } = addToSelection(createEmptySelection(), [row('7'), row(7)]);
    expect(state.ids).toEqual([7]);
  });

  it('addToSelection with max already reached skips new rows but still refreshes existing ones', () => {
    const { state } = addToSelection(createEmptySelection(), [row(1, { v: 'a' })], 1);
    const out = addToSelection(state, [row(1, { v: 'b' }), row(2)], 1);
    expect(out.state.ids).toEqual([1]);
    expect(out.state.snapshots[1].v).toBe('b');
    expect(out.skipped).toBe(1);
    expect(out.added).toBe(0);
  });

  it('removeFromSelection accepts string ids and ignores invalid ones', () => {
    const { state } = addToSelection(createEmptySelection(), [row(1), row(2)]);
    expect(removeFromSelection(state, ['1', 'x', null]).ids).toEqual([2]);
  });

  it('classifySelectedItems falls back to the status field', () => {
    const { archived } = classifySelectedItems([{ id: 1, status: 'delivered' }]);
    expect(archived).toHaveLength(1);
  });

  it('formatSelectionLabel hides the page part when onPage exceeds total', () => {
    expect(formatSelectionLabel(2, 3)).toBe('2 selected');
  });

  it('resolveSelectedItems skips invalid ids', () => {
    expect(resolveSelectedItems(['x', null, 1], { snapshots: { 1: row(1) } }).items).toHaveLength(1);
  });

  // Spec 014 edge case: rows without a numeric id (tab 1 keys by stock_item_id) can still be ticked and use snapshots.
  it('getStockRowKey prefers the numeric id and falls back to stock_item_id', () => {
    expect(getStockRowKey({ id: 4, stock_item_id: 'A1' })).toBe(4);
    expect(getStockRowKey({ stock_item_id: 'A1' })).toBe('stock_item_id:A1');
    expect(getStockRowKey({ stock_item_id: 9 })).toBe('stock_item_id:9');
    expect(getStockRowKey({ stock_item_id: ' ' })).toBeNull();
    expect(getStockRowKey({})).toBeNull();
  });

  it('addToSelection keeps rows that only have stock_item_id, dedupes, removes and resolves them', () => {
    const a = { stock_item_id: 'A1', name: 'a' };
    const { state } = addToSelection(createEmptySelection(), [a, row(2), { ...a, name: 'a2' }]);
    expect(state.ids).toEqual(['stock_item_id:A1', 2]);
    expect(state.snapshots['stock_item_id:A1'].name).toBe('a2');
    expect(resolveSelectedItems(state.ids, { snapshots: state.snapshots }).items).toHaveLength(2);
    const next = removeFromSelection(state, ['stock_item_id:A1']);
    expect(next.ids).toEqual([2]);
    expect(Object.keys(next.snapshots)).toEqual(['2']);
  });

  it('never sends stock_item_id keys in ids', () => {
    const ids = ['stock_item_id:9', 1, 'stock_item_id:A1', 2];
    expect(chunkIds(ids, 10)).toEqual([[1, 2]]);
    expect(pickRequestedRows([row(1)], ids).missingIds).toEqual([2]);
  });
});
