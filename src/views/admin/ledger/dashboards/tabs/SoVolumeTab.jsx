import React, { useMemo } from "react";
import {
  Box,
  Table,
  TableContainer,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  useColorModeValue,
} from "@chakra-ui/react";
import DashboardPanel from "components/ledger/dashboards/DashboardPanel";
import DashboardChart from "components/ledger/dashboards/DashboardChart";
import DashboardStatTiles from "components/ledger/dashboards/DashboardStatTiles";
import useLedgerDashboard from "hooks/useLedgerDashboard";
import { getDashboardSoDestinations, getDashboardSoOrigins } from "api/ledgerDashboard";
import { buildMoneyBarOptions, sortRows, topNWithOther } from "utils/ledgerDashboardData";

const TOP_N = 15;
const BAR_HEIGHT = 28;

const formatKg = (value) =>
  Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Shipping orders and total weight (kg) per destination or per origin.
// kind: "destination" | "origin". Props from the page: { period, ... }; only the period dates are used.
function SoVolumeTab({ kind, period }) {
  const isOrigin = kind === "origin";
  const label = isOrigin ? "Origin" : "Destination";
  const headBg = useColorModeValue("gray.50", "gray.700");
  const borderColor = useColorModeValue("gray.200", "gray.700");

  const params = useMemo(
    () => ({ date_from: period?.date_from, date_to: period?.date_to }),
    [period?.date_from, period?.date_to]
  );
  const { data, isLoading, error, reload } = useLedgerDashboard(
    isOrigin ? getDashboardSoOrigins : getDashboardSoDestinations,
    params
  );

  const rows = useMemo(() => sortRows(data?.rows, "so_count", "desc"), [data]);
  const chartRows = useMemo(() => topNWithOther(rows, TOP_N, "so_count").filter((row) => !row.isOther), [rows]);
  const chartSeries = useMemo(
    () => [{ name: "Shipping orders", data: chartRows.map((row) => row.so_count) }],
    [chartRows]
  );
  const chartOptions = useMemo(
    () => (palette) => {
      const base = buildMoneyBarOptions(
        chartRows.map((row) => row.name || "—"),
        { colors: [palette.series[0]], labelColor: palette.label, gridColor: palette.grid }
      );
      const whole = (value) => Number(value).toLocaleString(undefined, { maximumFractionDigits: 0 });
      return {
        ...base,
        plotOptions: { bar: { borderRadius: 4, horizontal: true, barHeight: "70%" } },
        xaxis: { ...base.xaxis, labels: { ...base.xaxis.labels, rotate: 0, formatter: whole } },
        yaxis: { labels: { style: { colors: palette.label, fontSize: "11px" }, maxWidth: 160 } },
        legend: { show: false },
        // SO counts are whole numbers (the base options format money)
        tooltip: { ...base.tooltip, y: { formatter: whole } },
      };
    },
    [chartRows]
  );

  const totals = data?.totals;
  const tiles = [
    { key: "so", label: "Shipping orders", value: totals?.so_count, type: "count" },
    { key: "kg", label: "Total weight (kg)", value: totals?.weight_kg, type: "decimal" },
    { key: "rows", label: `${label}s`, value: rows.length, type: "count" },
  ];

  const thProps = { bg: headBg, borderColor, whiteSpace: "nowrap" };

  return (
    <DashboardPanel
      title={`${label}s`}
      isLoading={isLoading}
      error={error}
      hasData={Boolean(data)}
      isEmpty={Boolean(data) && rows.length === 0}
      onRetry={reload}
    >
      <DashboardStatTiles tiles={tiles} columns={{ base: 1, sm: 3 }} />

      <Box mb={6}>
        <Text fontWeight="600" fontSize="sm" mb={2}>
          Top {TOP_N} {label.toLowerCase()}s by shipping orders
        </Text>
        <DashboardChart
          type="bar"
          series={chartSeries}
          options={chartOptions}
          height={Math.max(160, chartRows.length * BAR_HEIGHT + 60)}
          resetKey={`${period?.date_from}-${period?.date_to}-${kind}-${chartRows.length}`}
        />
      </Box>

      <TableContainer overflowX="auto">
        <Table size="sm" variant="simple">
          <Thead>
            <Tr>
              <Th {...thProps}>{label}</Th>
              <Th {...thProps} isNumeric>
                Number of SOs
              </Th>
              <Th {...thProps} isNumeric>
                Total weight (kg)
              </Th>
            </Tr>
          </Thead>
          <Tbody>
            {rows.map((row, index) => (
              <Tr key={`${row.name}-${index}`}>
                <Td borderColor={borderColor} fontWeight="600">
                  {row.name || "—"}
                </Td>
                <Td isNumeric borderColor={borderColor}>
                  {row.so_count}
                </Td>
                <Td isNumeric borderColor={borderColor}>
                  {formatKg(row.weight_kg)}
                </Td>
              </Tr>
            ))}
            {totals ? (
              <Tr fontWeight="700">
                <Td borderColor={borderColor}>Total</Td>
                <Td isNumeric borderColor={borderColor}>
                  {totals.so_count}
                </Td>
                <Td isNumeric borderColor={borderColor}>
                  {formatKg(totals.weight_kg)}
                </Td>
              </Tr>
            ) : null}
          </Tbody>
        </Table>
      </TableContainer>
    </DashboardPanel>
  );
}

export function SoDestinationsTab(props) {
  return <SoVolumeTab kind="destination" {...props} />;
}

export function SoOriginsTab(props) {
  return <SoVolumeTab kind="origin" {...props} />;
}
