import { addToSelection, createEmptySelection } from './stockSelection';
import {
  clearStockSelection,
  getStockSelectionScope,
  readStockSelection,
  writeStockSelection,
} from './stockSelectionStore';

const selectionOf = (ids) =>
  addToSelection(createEmptySelection(), ids.map((id) => ({ id }))).state;

describe('stockSelectionStore', () => {
  beforeEach(() => clearStockSelection());

  it('builds scopes per variant and tab', () => {
    expect(getStockSelectionScope('stocks', 0)).toBe('stocks:view');
    expect(getStockSelectionScope('main-db', 0)).toBe('main-db:view');
    expect(getStockSelectionScope('stocks', 1)).toBe('stocks:client');
  });

  it('reads an empty state when nothing is stored', () => {
    expect(readStockSelection('stocks:view')).toEqual({ ids: [], snapshots: {}, isViewingSelected: false });
  });

  it('round trips a state', () => {
    const state = { ...selectionOf([2, 1]), isViewingSelected: true };
    writeStockSelection('stocks:view', state);
    expect(readStockSelection('stocks:view')).toEqual(state);
  });

  it('keeps scopes apart and clears one or all', () => {
    writeStockSelection('stocks:view', selectionOf([1]));
    writeStockSelection('main-db:view', selectionOf([2]));
    clearStockSelection('stocks:view');
    expect(readStockSelection('stocks:view').ids).toEqual([]);
    expect(readStockSelection('main-db:view').ids).toEqual([2]);
    clearStockSelection();
    expect(readStockSelection('main-db:view').ids).toEqual([]);
  });

  it('returns a copy, so mutating it does not change the store', () => {
    writeStockSelection('stocks:view', selectionOf([1]));
    const copy = readStockSelection('stocks:view');
    copy.ids.push(99);
    copy.snapshots[99] = { id: 99 };
    expect(readStockSelection('stocks:view').ids).toEqual([1]);
    expect(readStockSelection('stocks:view').snapshots[99]).toBeUndefined();
  });

  it('writing an empty selection removes the scope', () => {
    writeStockSelection('stocks:view', selectionOf([1]));
    writeStockSelection('stocks:view', createEmptySelection());
    expect(readStockSelection('stocks:view').ids).toEqual([]);
  });
});
