import React, { useEffect, useMemo, useState } from "react";
import { Box, Text, useColorModeValue } from "@chakra-ui/react";
import DashboardPanel from "components/ledger/dashboards/DashboardPanel";
import DashboardStatTiles from "components/ledger/dashboards/DashboardStatTiles";
import DashboardUndatedNote from "components/ledger/dashboards/DashboardUndatedNote";
import VesselTurnoverTable from "components/ledger/dashboards/VesselTurnoverTable";
import useLedgerDashboard from "hooks/useLedgerDashboard";
import { getDashboardVesselTurnover } from "api/ledgerDashboard";
import { dashboardBasisParams } from "utils/ledgerDashboardFilters";
import { showMatchedMetrics } from "utils/ledgerDashboardMetrics";
import { soDonePageInfo } from "utils/ledgerSoDone";
import {
  DEFAULT_VESSEL_TURNOVER_SORT,
  VESSEL_TURNOVER_PAGE_SIZE,
  nextVesselTurnoverSort,
} from "utils/vesselTurnover";

// Vessel Turnover: turnover per vessel and SO with the SO destination (feature 018).
// Props from the page: { period, basis, clientId, currencyId }. Interval is not used. Client is optional.
// Cost, profit and margin follow the same rule as the other money tabs: only where matched per shipping order.
export default function VesselTurnoverTab({ period, basis, clientId, currencyId }) {
  const mutedColor = useColorModeValue("secondaryGray.600", "secondaryGray.400");
  const showMatched = showMatchedMetrics(basis);
  const [sort, setSort] = useState(DEFAULT_VESSEL_TURNOVER_SORT);
  // Page is tied to the filters it was chosen under (reset to 1 when they change, no extra request)
  const filterKey = `${period?.date_from}|${period?.date_to}|${clientId || ""}|${currencyId || ""}|${basis}`;
  const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
  if (pageState.key !== filterKey) setPageState({ key: filterKey, page: 1 });
  const page = pageState.key === filterKey ? pageState.page : 1;
  const setPage = (next) => setPageState({ key: filterKey, page: Math.max(1, next) });

  const params = useMemo(
    () => ({
      date_from: period?.date_from,
      date_to: period?.date_to,
      client_id: clientId,
      currency_id: currencyId,
      ...dashboardBasisParams(basis),
      includeCost: showMatched,
      page,
      page_size: VESSEL_TURNOVER_PAGE_SIZE,
      sort_by: sort.sortBy,
      sort_order: sort.sortOrder,
    }),
    [period?.date_from, period?.date_to, clientId, currencyId, basis, showMatched, page, sort.sortBy, sort.sortOrder]
  );
  const { data, isLoading, error, reload } = useLedgerDashboard(getDashboardVesselTurnover, params);

  // Cost sort keys are not valid while cost is hidden
  useEffect(() => {
    if (!showMatched && ["cost_usd", "profit_usd", "margin"].includes(sort.sortBy)) {
      setSort(DEFAULT_VESSEL_TURNOVER_SORT);
    }
  }, [showMatched, sort.sortBy]);

  // Page beyond the last page (rows deleted meanwhile): jump to the last page once
  const emptyBeyondFirst = Boolean(data) && !isLoading && data.rows.length === 0 && page > 1;
  const lastPage = Math.max(1, soDonePageInfo(data?.total_count, page, VESSEL_TURNOVER_PAGE_SIZE).totalPages);
  useEffect(() => {
    if (emptyBeyondFirst) setPageState({ key: filterKey, page: lastPage });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emptyBeyondFirst]);

  const handleSort = (key) => {
    setSort((current) => nextVesselTurnoverSort(current, key, showMatched));
    setPage(1);
  };

  const totals = data?.totals;
  const tiles = totals
    ? [
        { key: "sale", label: "Turnover", value: totals.sale_usd, type: "usd", negativeRed: false },
        ...(showMatched
          ? [
              { key: "cost", label: "Cost", value: totals.cost_usd, type: "usd", negativeRed: false },
              { key: "profit", label: "Profit", value: totals.profit_usd, type: "usd" },
              { key: "margin", label: "Margin", value: totals.margin, type: "percent" },
            ]
          : []),
        { key: "so", label: "SO count", value: totals.so_count, type: "count" },
      ]
    : [];

  return (
    <DashboardPanel
      title="Vessel Turnover"
      isLoading={isLoading}
      error={error}
      hasData={Boolean(data)}
      isEmpty={Boolean(data) && data.total_count === 0 && data.rows.length === 0}
      emptyText="No invoices in the selected period."
      onRetry={reload}
    >
      {data ? (
        <>
          <DashboardStatTiles tiles={tiles} columns={{ base: 1, sm: 2, xl: tiles.length || 1 }} />
          <Box mt={4}>
            <VesselTurnoverTable
              data={data}
              includeCost={showMatched}
              showClient
              soLinks
              sort={sort}
              onSort={handleSort}
              isLoading={isLoading}
              page={page}
              onPage={setPage}
            />
          </Box>
          <DashboardUndatedNote undated={data.undated} includeCost={showMatched} />
          <Text fontSize="xs" color={mutedColor} mt={2}>
            Sales are dated by invoice date, costs by agent invoice date. Amounts in USD.
          </Text>
        </>
      ) : null}
    </DashboardPanel>
  );
}
