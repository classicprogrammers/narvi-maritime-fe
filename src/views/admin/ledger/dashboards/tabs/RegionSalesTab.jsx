import React, { useMemo } from "react";
import { Box, Table, TableContainer, Tbody, Td, Text, Th, Thead, Tr, useColorModeValue } from "@chakra-ui/react";
import DashboardPanel from "components/ledger/dashboards/DashboardPanel";
import DashboardChart from "components/ledger/dashboards/DashboardChart";
import RegionClientTable from "components/ledger/dashboards/RegionClientTable";
import useLedgerDashboard from "hooks/useLedgerDashboard";
import { getDashboardRegionSales } from "api/ledgerDashboard";
import { formatDashboardMoney } from "views/admin/default/dashboardUtils";
import { fyLabel, fyMonthKeys } from "utils/ledgerDashboardPeriod";
import { buildRegionLineOptions, fillBuckets } from "utils/ledgerDashboardData";
import { buildClientPivot } from "utils/ledgerRegionClients";
import { buildUnassignedNote, buildUndatedNote, teamMemberLine } from "utils/ledgerDashboardTeams";

const MONTH_LABELS = ["Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb"];
const REGION_ORDER = ["singapore", "greece", "together"];
const REGION_TITLES = { singapore: "Team Singapore", greece: "Team Greece", together: "Singapore + Greece together" };
const RULE_CAPTION =
  "Sales invoices by Invoice date, grouped by the PIC on the shipping order. Cancelled and Bunker invoices are not included.";

// One or more regions (added together) -> one client x month pivot per FY that has the breakdown.
const buildClientViews = (regions, fys) =>
  fys.flatMap((fy) => {
    const years = regions
      .map((region) => (region?.years || []).find((item) => Number(item.fy) === Number(fy)))
      .filter((year) => year?.clients);
    if (!years.length) return [];
    const pivot = buildClientPivot(
      years.map((year) => year.clients),
      fyMonthKeys(fy)
    );
    return [{ fy, label: years[0].label || fyLabel(fy), ...pivot }];
  });

// One region -> { columns: [{ fy, label, values[12] }] }
const buildRegionView = (region, fys) => {
  const years = Array.isArray(region?.years) ? region.years : [];
  const columns = fys.map((fy) => {
    const year = years.find((item) => Number(item.fy) === Number(fy));
    const values = fillBuckets(fyMonthKeys(fy), year ? year.months : [], "sale_usd", { futureAsNull: true });
    return { fy, label: (year && year.label) || fyLabel(fy), values };
  });
  return { columns };
};

// Singapore + Greece added together: per FY and month, the two teams' sales are summed.
const combineRegions = (regions) => {
  const byFy = new Map();
  regions.forEach((region) => {
    (Array.isArray(region?.years) ? region.years : []).forEach((year) => {
      const entry = byFy.get(Number(year.fy)) || { fy: year.fy, label: year.label, months: new Map() };
      (Array.isArray(year.months) ? year.months : []).forEach((month) => {
        entry.months.set(String(month.key), (entry.months.get(String(month.key)) || 0) + (Number(month.sale_usd) || 0));
      });
      byFy.set(Number(year.fy), entry);
    });
  });
  return {
    years: [...byFy.values()].map((entry) => ({
      fy: entry.fy,
      label: entry.label,
      months: [...entry.months].map(([key, sale_usd]) => ({ key, sale_usd })),
    })),
  };
};

function RegionBlock({ title, memberLine, view }) {
  const muted = useColorModeValue("secondaryGray.600", "secondaryGray.400");
  const border = useColorModeValue("gray.200", "gray.700");
  const headBg = useColorModeValue("gray.50", "gray.700");
  const stickyBg = useColorModeValue("white", "gray.800");

  const { series, buildOptions } = useMemo(() => {
    const built = buildRegionLineOptions(view.columns);
    return {
      series: built.series,
      buildOptions: (palette) =>
        buildRegionLineOptions(view.columns, {
          colors: palette.series,
          labelColor: palette.label,
          gridColor: palette.grid,
        }).options,
    };
  }, [view]);

  return (
    <DashboardPanel title={title} mb={6}>
      {memberLine ? (
        <Text fontSize="sm" color={muted} mb={3}>
          {memberLine}
        </Text>
      ) : null}
      <DashboardChart
        type="line"
        series={series}
        options={buildOptions}
        height={320}
        resetKey={view.columns.map((col) => col.fy).join("-")}
      />
      <TableContainer mt={4} overflowX="auto">
        <Table size="sm" variant="simple">
          <Thead>
            <Tr>
              <Th bg={headBg} position="sticky" left={0} zIndex={1} borderColor={border}>
                Month
              </Th>
              {view.columns.map((col) => (
                <Th key={col.fy} isNumeric bg={headBg} borderColor={border}>
                  FY {col.label}
                </Th>
              ))}
            </Tr>
          </Thead>
          <Tbody>
            {MONTH_LABELS.map((month, i) => (
              <Tr key={month}>
                <Td bg={stickyBg} position="sticky" left={0} borderColor={border}>
                  {month}
                </Td>
                {view.columns.map((col) => (
                  <Td key={col.fy} isNumeric borderColor={border}>
                    {formatDashboardMoney(col.values[i], "—")}
                  </Td>
                ))}
              </Tr>
            ))}
          </Tbody>
        </Table>
      </TableContainer>
    </DashboardPanel>
  );
}

// Singapore / Greece 2: the client x month tables of one team.
function RegionClientBlock({ title, memberLine, clientViews }) {
  const muted = useColorModeValue("secondaryGray.600", "secondaryGray.400");

  return (
    <DashboardPanel title={title} mb={6}>
      {memberLine ? (
        <Text fontSize="sm" color={muted}>
          {memberLine}
        </Text>
      ) : null}
      {clientViews.length ? (
        clientViews.map((pivot) => <RegionClientTable key={pivot.fy} pivot={pivot} />)
      ) : (
        <Text fontSize="sm" color={muted} mt={3}>
          The client breakdown is not available on the server yet.
        </Text>
      )}
    </DashboardPanel>
  );
}

// Props from the page: { period, interval, clientId, clientLabel, regionFys }. Only regionFys is used.
// showClients: the client tables (tab 2) instead of the monthly team charts and tables (tab 1).
export default function RegionSalesTab({ regionFys = [], currencyId, showClients = false }) {
  const muted = useColorModeValue("secondaryGray.600", "secondaryGray.400");
  const fys = useMemo(() => [...new Set((regionFys || []).map(Number))].sort((a, b) => a - b), [regionFys]);
  const params = useMemo(() => ({ fys, currency_id: currencyId }), [fys, currencyId]);
  const { data, isLoading, error, reload } = useLedgerDashboard(getDashboardRegionSales, params, {
    enabled: fys.length > 0,
  });

  const views = useMemo(() => {
    const regions = Array.isArray(data?.regions) ? data.regions : [];
    return REGION_ORDER.map((key) => {
      const parts = regions.filter((item) =>
        key === "together" ? item.key === "singapore" || item.key === "greece" : item.key === key
      );
      const region = key === "together" ? combineRegions(parts) : parts[0];
      return { key, view: buildRegionView(region, fys), clientViews: buildClientViews(parts, fys) };
    });
  }, [data, fys]);

  if (!fys.length) {
    return (
      <Text fontSize="sm" color={muted}>
        Select at least one financial year.
      </Text>
    );
  }

  const unassignedNote = buildUnassignedNote(data?.unassigned, (v) => formatDashboardMoney(v, "—"));
  const undatedNote = buildUndatedNote(data?.undated, (v) => formatDashboardMoney(v, "—"));
  const hasRegions = Array.isArray(data?.regions) && data.regions.length > 0;

  // Error / loading / empty states come from one panel; the two region blocks render as its content.
  if (error || (isLoading && !data) || (data && !hasRegions)) {
    return (
      <DashboardPanel
        isLoading={isLoading}
        error={error}
        hasData={Boolean(data)}
        isEmpty={Boolean(data) && !hasRegions}
        onRetry={reload}
      />
    );
  }

  return (
    <Box opacity={isLoading ? 0.6 : 1} transition="opacity 0.15s" aria-busy={isLoading || undefined}>
      <Text fontSize="sm" color={muted} mb={4}>
        {RULE_CAPTION}
      </Text>
      {views.map(({ key, view, clientViews }) => {
        const blockProps = { title: REGION_TITLES[key], memberLine: teamMemberLine(key, data?.teams) };
        return showClients ? (
          <RegionClientBlock key={key} {...blockProps} clientViews={clientViews} />
        ) : (
          <RegionBlock key={key} {...blockProps} view={view} />
        );
      })}
      {unassignedNote ? (
        <Text fontSize="sm" color={muted}>
          {unassignedNote}
        </Text>
      ) : null}
      {undatedNote ? (
        <Text fontSize="sm" color={muted} mt={1}>
          {undatedNote}
        </Text>
      ) : null}
    </Box>
  );
}

export function RegionClientsTab(props) {
  return <RegionSalesTab {...props} showClients />;
}
