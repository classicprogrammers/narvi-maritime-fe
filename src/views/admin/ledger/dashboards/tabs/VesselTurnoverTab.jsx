import React, { useMemo, useState } from "react";
import { Box, Text, useColorModeValue } from "@chakra-ui/react";
import DashboardPanel from "components/ledger/dashboards/DashboardPanel";
import DashboardStatTiles from "components/ledger/dashboards/DashboardStatTiles";
import DashboardUndatedNote from "components/ledger/dashboards/DashboardUndatedNote";
import VesselSearchFilter from "components/ledger/dashboards/VesselSearchFilter";
import VesselTurnoverTable from "components/ledger/dashboards/VesselTurnoverTable";
import useLedgerDashboard from "hooks/useLedgerDashboard";
import { getDashboardVesselTurnover } from "api/ledgerDashboard";
import { dashboardBasisParams } from "utils/ledgerDashboardFilters";
import { showMatchedMetrics } from "utils/ledgerDashboardMetrics";
import { vesselScopedTotals } from "utils/vesselTurnover";

// Vessel Turnover: turnover by SO destination (with SO numbers) and by vessel, highest first (feature 018).
// Props from the page: { period, basis, clientId, currencyId }. Interval is not used. Client is optional.
// Cost, profit and margin follow the same rule as the other money tabs: only where matched per shipping order.
export default function VesselTurnoverTab({ period, basis, clientId, currencyId }) {
  const mutedColor = useColorModeValue("secondaryGray.600", "secondaryGray.400");
  const showMatched = showMatchedMetrics(basis);
  const [vesselSearch, setVesselSearch] = useState("");
  const params = useMemo(
    () => ({
      date_from: period?.date_from,
      date_to: period?.date_to,
      client_id: clientId,
      currency_id: currencyId,
      ...dashboardBasisParams(basis),
      includeCost: showMatched,
    }),
    [period?.date_from, period?.date_to, clientId, currencyId, basis, showMatched]
  );
  const { data, isLoading, error, reload } = useLedgerDashboard(getDashboardVesselTurnover, params);

  const totals = vesselScopedTotals(data, vesselSearch, showMatched);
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
          <VesselSearchFilter vessels={data.vessels} value={vesselSearch} onChange={setVesselSearch} />
          <DashboardStatTiles tiles={tiles} columns={{ base: 1, sm: 2, xl: tiles.length || 1 }} />
          <Box mt={4}>
            <VesselTurnoverTable data={data} search={vesselSearch} includeCost={showMatched} soLinks />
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
