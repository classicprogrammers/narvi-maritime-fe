import React, { useCallback, useMemo, useState } from "react";
import { Box, Flex, FormControl, FormLabel, Select, Text, useColorModeValue } from "@chakra-ui/react";
import Card from "components/card/Card";
import DashboardPanel from "components/ledger/dashboards/DashboardPanel";
import DashboardStatTiles from "components/ledger/dashboards/DashboardStatTiles";
import DashboardUndatedNote from "components/ledger/dashboards/DashboardUndatedNote";
import VesselTurnoverTable from "components/ledger/dashboards/VesselTurnoverTable";
import { getClientVesselTurnover } from "api/clientDashboard";
import useLedgerDashboard from "hooks/useLedgerDashboard";
import { usePortalClient } from "views/client/PortalClientContext";
import { soDonePageInfo } from "utils/ledgerSoDone";
import { vesselYearOptions, yearRange } from "utils/clientVesselInvoices";
import { DEFAULT_VESSEL_TURNOVER_SORT, VESSEL_TURNOVER_PAGE_SIZE, nextVesselTurnoverSort } from "utils/vesselTurnover";

// Portal "Vessel turnover": the client's invoice value per vessel and SO with the SO destination, USD,
// for a calendar year. Turnover only (the endpoint has no cost, profit or margin).
export default function VesselTurnoverCard() {
  const { selectedClientId, loading: clientLoading } = usePortalClient();
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [currencyId, setCurrencyId] = useState("");
  const [sort, setSort] = useState(DEFAULT_VESSEL_TURNOVER_SORT);
  const [currencies, setCurrencies] = useState([]);
  const years = useMemo(() => vesselYearOptions(), []);
  const inputBg = useColorModeValue("white", "navy.900");
  const mutedColor = useColorModeValue("secondaryGray.600", "secondaryGray.400");

  const clientKey = selectedClientId == null ? "" : String(selectedClientId);
  // The page is tied to the filters it was chosen under, so a new year / client / currency starts at page 1
  const filterKey = `${clientKey}|${year}|${currencyId}`;
  const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
  if (pageState.key !== filterKey) setPageState({ key: filterKey, page: 1 });
  const page = pageState.key === filterKey ? pageState.page : 1;
  const setPage = (next) => setPageState({ key: filterKey, page: Math.max(1, next) });

  const params = useMemo(
    () => ({
      ...yearRange(year),
      client_id: selectedClientId ?? undefined,
      currency_id: currencyId,
      page,
      page_size: VESSEL_TURNOVER_PAGE_SIZE,
      sort_by: sort.sortBy,
      sort_order: sort.sortOrder,
    }),
    [year, selectedClientId, currencyId, page, sort.sortBy, sort.sortOrder]
  );
  // The response is tagged with its client and year so another client's or year's data is never shown for the new one.
  const fetcher = useCallback(
    async (p) => {
      const result = await getClientVesselTurnover(p);
      if (result.available_currencies) setCurrencies(result.available_currencies);
      return { ...result, clientKey: String(p.client_id ?? ""), year: Number(p.date_from.slice(0, 4)) };
    },
    []
  );
  const { data: raw, isLoading, error, reload } = useLedgerDashboard(fetcher, params, { enabled: !clientLoading });
  const data = raw && raw.clientKey === clientKey && raw.year === year ? raw : null;

  const lastPage = Math.max(1, soDonePageInfo(data?.total_count, page, VESSEL_TURNOVER_PAGE_SIZE).totalPages);
  if (data && !isLoading && data.rows.length === 0 && page > 1 && page !== lastPage) setPage(lastPage);

  const currencyOptions = useMemo(() => {
    if (currencyId && !currencies.some((c) => c.id === currencyId)) {
      return [...currencies, { id: currencyId, code: `Currency ${currencyId}` }];
    }
    return currencies;
  }, [currencies, currencyId]);

  const totals = data?.totals;
  const tiles = totals
    ? [
        { key: "sale", label: "Turnover", value: totals.sale_usd, type: "usd", negativeRed: false },
        { key: "so", label: "SO count", value: totals.so_count, type: "count" },
        { key: "vessels", label: "Vessels", value: totals.vessel_count, type: "count" },
      ]
    : [];

  return (
    <Box mt={5}>
      <Card p={{ base: "16px", md: "20px" }} mb={5}>
        <Flex gap={4} wrap="wrap">
          <FormControl w={{ base: "100%", sm: "auto" }} maxW="200px">
            <FormLabel fontSize="sm" fontWeight="600" mb={2} lineHeight={5}>
              Year
            </FormLabel>
            <Select value={year} onChange={(event) => setYear(Number(event.target.value))} size="md" h="40px" bg={inputBg}>
              {years.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
          </FormControl>
          <FormControl w={{ base: "100%", sm: "auto" }} maxW="200px">
            <FormLabel fontSize="sm" fontWeight="600" mb={2} lineHeight={5}>
              Currency
            </FormLabel>
            <Select value={currencyId} onChange={(event) => setCurrencyId(event.target.value)} size="md" h="40px" bg={inputBg}>
              <option value="">All currencies</option>
              {currencyOptions.map((currency) => (
                <option key={currency.id} value={currency.id}>
                  {currency.code}
                </option>
              ))}
            </Select>
          </FormControl>
        </Flex>
        <Text fontSize="sm" color={mutedColor} mt={3}>
          1 Jan {year} - 31 Dec {year}, by invoice date
        </Text>
      </Card>
      <DashboardPanel
        title="Vessel turnover"
        isLoading={isLoading || clientLoading}
        error={error}
        hasData={Boolean(data)}
        isEmpty={Boolean(data) && data.rows.length === 0 && data.total_count === 0}
        emptyText="No invoices in this year. Try another year or currency."
        onRetry={reload}
      >
        {data ? (
          <>
            <Text fontSize="xs" color={mutedColor} mb={2}>
              Amounts in USD
            </Text>
            <DashboardStatTiles tiles={tiles} columns={{ base: 1, sm: 3 }} />
            <VesselTurnoverTable
              data={data}
              includeCost={false}
              sort={sort}
              onSort={(key) => {
                setSort((current) => nextVesselTurnoverSort(current, key, false));
                setPage(1);
              }}
              isLoading={isLoading}
              page={page}
              onPage={setPage}
            />
          </>
        ) : null}
      </DashboardPanel>
      {data ? <DashboardUndatedNote undated={data.undated} includeCost={false} /> : null}
    </Box>
  );
}
