import { useEffect, useRef, useState } from "react";
import stockListLocationsAPI from "../api/stockListLocations";
import { normalizeStockIdNameOptions } from "../utils/stockLocationOptions";

const PAGE_SIZE = 100;
const SEARCH_DEBOUNCE_MS = 400;

function useStockLocationSearch(enabled) {
  const [options, setOptions] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [query, setQuery] = useState("");
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!enabled) return undefined;
    const timeoutId = setTimeout(async () => {
      const requestId = ++requestIdRef.current;
      setIsLoading(true);
      try {
        const { items } = await stockListLocationsAPI.listLocations({
          search: query,
          page: 1,
          page_size: PAGE_SIZE,
        });
        if (requestId === requestIdRef.current) setOptions(normalizeStockIdNameOptions(items));
      } catch (e) {
        if (requestId === requestIdRef.current) console.error("Failed to load hub locations:", e);
      } finally {
        if (requestId === requestIdRef.current) setIsLoading(false);
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timeoutId);
  }, [enabled, query]);

  return { options, isLoading, setQuery };
}

/**
 * HUB 1 / HUB 2 / AP Destination options for ASSIGNING a location: every location from Configurations > Locations.
 * Do not use POST /api/stock/list/options here: it narrows to the stock list filters, so it is
 * only meant for the filter dropdowns.
 */
export default function useStockHubOptions({ enabled = true } = {}) {
  const hub1 = useStockLocationSearch(enabled);
  const hub2 = useStockLocationSearch(enabled);
  const apDestination = useStockLocationSearch(enabled);

  return {
    viaHub1Options: hub1.options,
    viaHub2Options: hub2.options,
    apDestinationOptions: apDestination.options,
    isLoadingHubs: hub1.isLoading || hub2.isLoading || apDestination.isLoading,
    setQViaHub1: hub1.setQuery,
    setQViaHub2: hub2.setQuery,
    setQApDestination: apDestination.setQuery,
  };
}
