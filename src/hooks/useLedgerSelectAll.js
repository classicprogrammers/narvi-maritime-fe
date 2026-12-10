import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@chakra-ui/react";
import { LEDGER_SELECTION_MAX, mergeSelection, selectableIds } from "utils/ledgerSelection";

// "Select all N matching" for the ledger lists (spec 015).
// loadedRecords: rows in the list now. useLoaded: true when they are already all matching rows (Fetch all on).
// fetchAllRecords(): async, one request with fields=id, the list filters and page_size "all", resolves to the api result ({ data, total_count, truncated }).
// isCancelled(record): cancelled rows are never selected. selectedIds / setSelectedIds: the list's selection.
// Returns { selectAll, isSelectingAll }.
export default function useLedgerSelectAll({
  loadedRecords,
  useLoaded,
  totalCount,
  fetchAllRecords,
  isCancelled,
  selectedIds,
  setSelectedIds,
  max = LEDGER_SELECTION_MAX,
}) {
  const toast = useToast();
  const [isSelectingAll, setIsSelectingAll] = useState(false);
  // Counts requests; it also moves on when fetchAllRecords changes (filters or sort changed), so a late result is ignored
  const requestRef = useRef(0);
  useEffect(() => {
    requestRef.current += 1;
  }, [fetchAllRecords]);

  const warnTooMany = useCallback(
    (count) =>
      toast({
        title: `${Number(count).toLocaleString()} records match. Select all works up to ${max.toLocaleString()}. Narrow the filters.`,
        status: "warning",
        duration: 6000,
        isClosable: true,
      }),
    [toast, max]
  );

  const selectAll = useCallback(async () => {
    // Fetch-all list: totalCount is exact. Otherwise it may include cancelled rows, so the id response (state=active) decides.
    if (useLoaded && Number(totalCount) > max) {
      warnTooMany(totalCount);
      return;
    }
    if (!useLoaded && Number(totalCount) === 0) return;
    let source = loadedRecords;
    if (!useLoaded) {
      const token = ++requestRef.current;
      setIsSelectingAll(true);
      try {
        const result = await fetchAllRecords();
        if (token !== requestRef.current) return;
        if (result?.truncated || Number(result?.total_count) > max) {
          warnTooMany(result.total_count);
          return;
        }
        source = Array.isArray(result?.data) ? result.data : [];
      } catch (error) {
        if (token !== requestRef.current) return;
        toast({
          title: "Error",
          description: error?.response?.data?.message || error?.message || "Failed to load the matching records.",
          status: "error",
          duration: 5000,
          isClosable: true,
        });
        return;
      } finally {
        setIsSelectingAll(false);
      }
    }
    const ids = selectableIds(source, isCancelled);
    const merged = mergeSelection(selectedIds, ids, max);
    if (merged.rejected > 0) {
      warnTooMany(ids.length);
      return;
    }
    setSelectedIds(merged.ids);
  }, [
    totalCount,
    max,
    warnTooMany,
    loadedRecords,
    useLoaded,
    fetchAllRecords,
    toast,
    isCancelled,
    selectedIds,
    setSelectedIds,
  ]);

  return { selectAll, isSelectingAll };
}
