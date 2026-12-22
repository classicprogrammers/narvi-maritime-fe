import React, { useMemo } from "react";
import { Badge, Table, TableContainer, Tbody, Td, Text, Th, Thead, Tooltip, Tr, useColorModeValue } from "@chakra-ui/react";
import DashboardPanel from "components/ledger/dashboards/DashboardPanel";
import DashboardChart from "components/ledger/dashboards/DashboardChart";
import DashboardStatTiles from "components/ledger/dashboards/DashboardStatTiles";
import DashboardUndatedNote from "components/ledger/dashboards/DashboardUndatedNote";
import useLedgerDashboard from "hooks/useLedgerDashboard";
import { getDashboardActiveItems } from "api/ledgerDashboard";
import { formatDashboardMoney } from "views/admin/default/dashboardUtils";
import { activeItemsByPeriod, activeItemsSnapshot, countActiveClients } from "utils/ledgerActiveItems";

const WATCH_HINT = "Stock went up while turnover went down (second half of the periods against the first half).";
const formatCount = (value) => Number(value || 0).toLocaleString("en-US");
const formatKg = (value) => `${Number(value || 0).toLocaleString("en-US", { maximumFractionDigits: 1 })} kg`;
const formatIsoDate = (value) => (value ? value.split("-").reverse().join("/") : "—");
const formatSigned = (value) => (value > 0 ? `+${formatCount(value)}` : formatCount(value));

// Props from the page: { period: { date_from, date_to }, interval, clientId, clientLabel }
export default function ActiveItemsTab({ period, interval, clientId, clientLabel }) {
  const borderColor = useColorModeValue("secondaryGray.300", "whiteAlpha.200");
  const mutedColor = useColorModeValue("secondaryGray.600", "secondaryGray.400");
  const upColor = useColorModeValue("orange.500", "orange.300");

  const params = useMemo(
    () => ({ date_from: period?.date_from, date_to: period?.date_to, interval, client_id: clientId }),
    [period?.date_from, period?.date_to, interval, clientId]
  );
  const { data, isLoading, error, reload } = useLedgerDashboard(getDashboardActiveItems, params);

  // Active items as lines (left axis), turnover as columns (right axis)
  const chart = useMemo(() => {
    if (!data) return null;
    const categories = data.series.map((b) => b.label || b.key);
    return {
      series: [
        { name: "Turnover (USD)", type: "column", data: data.series.map((b) => b.turnover_usd) },
        { name: "Active items", type: "line", data: data.series.map((b) => b.active_items) },
        { name: "Items received", type: "line", data: data.series.map((b) => b.items_received) },
        { name: "Items closed", type: "line", data: data.series.map((b) => b.items_closed) },
      ],
      categories,
    };
  }, [data]);

  const optionsFor = useMemo(
    () => (palette) => ({
      chart: { toolbar: { show: false } },
      colors: [palette.series[3], palette.series[0], palette.series[1], palette.series[2]],
      stroke: { width: [0, 3, 2, 2] },
      plotOptions: { bar: { borderRadius: 4, columnWidth: "45%" } },
      dataLabels: { enabled: false },
      legend: { position: "top", horizontalAlign: "right", labels: { colors: palette.label } },
      xaxis: {
        categories: chart?.categories || [],
        labels: { style: { colors: palette.label, fontSize: "10px" }, rotate: -30, trim: true },
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: [
        {
          seriesName: "Turnover (USD)",
          opposite: true,
          title: { text: "Turnover (USD)", style: { color: palette.label } },
          labels: { style: { colors: palette.label, fontSize: "11px" }, formatter: (v) => formatDashboardMoney(v, "—") },
        },
        {
          seriesName: "Active items",
          title: { text: "Items", style: { color: palette.label } },
          labels: { style: { colors: palette.label, fontSize: "11px" }, formatter: (v) => String(Math.round(v)) },
        },
        { seriesName: "Active items", show: false },
        { seriesName: "Active items", show: false },
      ],
      grid: { borderColor: palette.grid },
      tooltip: { shared: true, intersect: false },
    }),
    [chart?.categories]
  );

  const snapshot = data
    ? activeItemsSnapshot(data, period?.date_to, new Date().toISOString().slice(0, 10))
    : null;
  const when = snapshot?.ended ? "at end of period" : "now";
  const tiles = data
    ? [
        { key: "clients", label: "Active clients in period", value: countActiveClients(data.rows), type: "count" },
        { key: "active", label: `Active items ${when}`, value: snapshot.active_items, type: "count" },
        { key: "weight", label: `Active weight (kg) ${when}`, value: snapshot.weight_kg, type: "decimal" },
      ]
    : [];

  return (
    <DashboardPanel
      title={clientLabel ? `Active items: ${clientLabel}` : "Active items"}
      isLoading={isLoading}
      error={error}
      hasData={Boolean(data)}
      isEmpty={Boolean(data) && data.series.length === 0 && data.rows.length === 0}
      onRetry={reload}
    >
      {data ? (
        <>
          <DashboardStatTiles tiles={tiles} />
          {data.watch ? (
            <Text fontSize="sm" color={upColor} mb={3}>
              {WATCH_HINT}
            </Text>
          ) : null}
          <DashboardChart
            type="line"
            height={340}
            series={chart.series}
            options={optionsFor}
            resetKey={`${clientId}-${interval}-${period?.date_from}-${period?.date_to}`}
          />
          {data.series.length ? (
            <TableContainer mt={4} borderTop="1px solid" borderColor={borderColor}>
              <Table size="sm" variant="simple">
                <Thead>
                  <Tr>
                    <Th>Period</Th>
                    <Th>Balance date</Th>
                    <Th isNumeric>Active clients</Th>
                    <Th isNumeric>Active items at end</Th>
                    <Th isNumeric>Weight at end</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {activeItemsByPeriod(data.series, data.rows).map((item) => (
                    <Tr key={item.key}>
                      <Td>{item.label || item.key}</Td>
                      <Td>{formatIsoDate(item.date_to)}</Td>
                      <Td isNumeric>{formatCount(item.active_clients)}</Td>
                      <Td isNumeric>{formatCount(item.active_items)}</Td>
                      <Td isNumeric>{formatKg(item.weight_kg)}</Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
            </TableContainer>
          ) : null}
          {data.rows.length ? (
            <TableContainer mt={4} borderTop="1px solid" borderColor={borderColor}>
              <Table size="sm" variant="simple">
                <Thead>
                  <Tr>
                    <Th>Client</Th>
                    <Th isNumeric>Received</Th>
                    <Th isNumeric>Closed</Th>
                    <Th isNumeric>Active {when}</Th>
                    <Th isNumeric>Active change</Th>
                    <Th isNumeric>Weight</Th>
                    <Th isNumeric>Turnover</Th>
                    <Th />
                  </Tr>
                </Thead>
                <Tbody>
                  {data.rows.map((row) => (
                    <Tr key={row.client_id ?? row.client_name ?? "none"}>
                      <Td>
                        <Text fontSize="sm" maxW="240px" noOfLines={1} title={row.client_name}>
                          {row.client_name || "—"}
                        </Text>
                      </Td>
                      <Td isNumeric>{formatCount(row.items_received)}</Td>
                      <Td isNumeric>{formatCount(row.items_closed)}</Td>
                      <Td isNumeric fontWeight="600">
                        {formatCount(row.active_items)}
                      </Td>
                      <Td isNumeric color={row.active_change > 0 ? upColor : mutedColor}>
                        {formatSigned(row.active_change)}
                      </Td>
                      <Td isNumeric>{formatKg(row.weight_kg)}</Td>
                      <Td isNumeric>{formatDashboardMoney(row.turnover_usd, "—")}</Td>
                      <Td>
                        {row.watch ? (
                          <Tooltip label={WATCH_HINT} hasArrow>
                            <Badge colorScheme="orange">Watch</Badge>
                          </Tooltip>
                        ) : null}
                      </Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
            </TableContainer>
          ) : null}
          <DashboardUndatedNote undated={data.undated} includeCost={false} />
        </>
      ) : null}
    </DashboardPanel>
  );
}
