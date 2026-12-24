import React, { useMemo } from "react";
import {
  Box,
  Flex,
  Table,
  TableContainer,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  useColorModeValue,
  useToken,
} from "@chakra-ui/react";
import DashboardPanel from "components/ledger/dashboards/DashboardPanel";
import DashboardChart, { useChartPalette } from "components/ledger/dashboards/DashboardChart";
import DashboardStatTiles from "components/ledger/dashboards/DashboardStatTiles";
import DashboardUndatedNote from "components/ledger/dashboards/DashboardUndatedNote";
import useLedgerDashboard from "hooks/useLedgerDashboard";
import { dashboardBasisParams } from "utils/ledgerDashboardFilters";
import { showMatchedMetrics, visibleMetrics } from "utils/ledgerDashboardMetrics";
import { getDashboardTurnover } from "api/ledgerDashboard";
import { bucketLabel } from "utils/ledgerDashboardPeriod";
import { buildMoneyBarOptions, fillBuckets, formatMarginPct, marginPct } from "utils/ledgerDashboardData";
import {
  changeRatio,
  formatChange,
  previousYearKey,
  previousYearLabel,
  previousYearRanges,
  sharedAxis,
} from "utils/ledgerDashboardCompare";
import { formatDashboardMoney } from "views/admin/default/dashboardUtils";

// Turnover dashboard (D4): Actual Sale / Cost / Profit per bucket, with last year's sales as a shadow behind.
// Props from the page: { period: { date_from, date_to, label }, interval, clientId, clientLabel, regionFys }
export default function TurnoverTab({ period, interval, basis, currencyId }) {
  // Cost / Profit / Margin only where matched per shipping order (spec 012)
  const showMatched = showMatchedMetrics(basis);
  const dateFrom = period?.date_from;
  const dateTo = period?.date_to;
  const params = useMemo(
    () => ({ date_from: dateFrom, date_to: dateTo, interval, ...dashboardBasisParams(basis), currency_id: currencyId }),
    [dateFrom, dateTo, interval, basis, currencyId]
  );
  const { data, isLoading, error, reload } = useLedgerDashboard(getDashboardTurnover, params);

  // Same period one year earlier: `full` for the shadow, `comparable` (same months) for totals and change %
  const ranges = useMemo(() => previousYearRanges(dateFrom, dateTo), [dateFrom, dateTo]);
  const fullParams = useMemo(() => ({ ...params, ...ranges.full }), [params, ranges]);
  const comparableParams = useMemo(() => ({ ...params, ...ranges.comparable }), [params, ranges]);
  const previous = useLedgerDashboard(getDashboardTurnover, fullParams, {
    enabled: !!ranges.full,
    reportMeta: false,
  });
  const partial = useLedgerDashboard(getDashboardTurnover, comparableParams, {
    enabled: ranges.isPartial,
    reportMeta: false,
  });
  const comparable = ranges.isPartial ? partial : previous;
  // Never pair the current figures with a previous request that is still loading or has failed
  const isReady = (request) => !!request.data && !request.isLoading && !request.error;
  const showPrevious = !isLoading && isReady(previous) && isReady(comparable);
  const previousLabel = previousYearLabel(dateFrom, dateTo);
  const previousTotal = showPrevious && ranges.comparable ? comparable.data.totals?.sale_usd ?? null : null;

  const borderColor = useColorModeValue("gray.200", "gray.700");
  const shadowColor = useColorModeValue("gray.300", "whiteAlpha.300");
  const [shadowHex] = useToken("colors", [shadowColor]);
  const headBg = useColorModeValue("gray.50", "gray.700");
  const negativeColor = useColorModeValue("red.500", "red.300");

  // Buckets as returned by the backend; fall back to the series keys when it sends none.
  const buckets = useMemo(() => {
    if (!data) return [];
    if (data.buckets.length) return data.buckets;
    return data.series.map((row) => ({ key: row.key, label: bucketLabel(row.key, interval) }));
  }, [data, interval]);

  const keys = useMemo(() => buckets.map((bucket) => bucket.key), [buckets]);
  const labels = useMemo(() => buckets.map((bucket) => bucket.label), [buckets]);

  const values = useMemo(() => {
    const series = data?.series || [];
    return {
      sale: fillBuckets(keys, series, "sale_usd"),
      cost: fillBuckets(keys, series, "cost_usd"),
      profit: fillBuckets(keys, series, "profit_usd"),
    };
  }, [data, keys]);

  const previousValues = useMemo(() => {
    if (!showPrevious) return null;
    const previousKeys = keys.map(previousYearKey);
    return {
      full: fillBuckets(previousKeys, previous.data.series, "sale_usd"),
      comparable: fillBuckets(previousKeys, ranges.comparable ? comparable.data.series : [], "sale_usd"),
    };
  }, [showPrevious, keys, previous.data, comparable.data, ranges]);

  const rows = useMemo(() => {
    const byKey = new Map((data?.series || []).map((row) => [row.key, row]));
    return buckets.map((bucket, index) => {
      const sale = values.sale[index];
      const profit = values.profit[index];
      const row = byKey.get(bucket.key);
      return {
        key: bucket.key,
        label: bucket.label,
        sale,
        previousSale: previousValues ? previousValues.full[index] : null,
        change: previousValues ? changeRatio(sale, previousValues.comparable[index]) : null,
        cost: values.cost[index],
        profit,
        // Backend margin; fall back to profit / sale only when the bucket has none
        margin: row ? row.margin ?? marginPct(profit, sale) : null,
      };
    });
  }, [data, buckets, values, previousValues]);

  const chartSeries = useMemo(
    () =>
      visibleMetrics(
        [
          { key: "sale", name: "Actual Sale", data: values.sale },
          { key: "cost", name: "Actual Cost", data: values.cost },
          { key: "profit", name: "Actual Profit", data: values.profit },
        ],
        showMatched
      ).map(({ name, data: seriesData }) => ({ name, data: seriesData })),
    [values, showMatched]
  );

  // Shown series, in order, with their colours
  const chartColors = useMemo(
    () => (palette) =>
      visibleMetrics(
        [
          { key: "sale", name: "Actual Sale", color: palette.series[0] },
          { key: "cost", name: "Actual Cost", color: palette.series[5] },
          { key: "profit", name: "Actual Profit", color: palette.positive },
        ],
        showMatched
      ),
    [showMatched]
  );

  // Both layers need the same y-axis, or the shadow would not line up with the bars
  const axis = useMemo(
    () =>
      previousValues
        ? sharedAxis([...previousValues.full, ...chartSeries.flatMap((series) => series.data)])
        : null,
    [previousValues, chartSeries]
  );

  const chartOptions = useMemo(
    () => (palette) => {
      const options = buildMoneyBarOptions(labels, {
        colors: chartColors(palette).map((item) => item.color),
        labelColor: palette.label,
        gridColor: palette.grid,
      });
      if (!axis) return options;
      return {
        ...options,
        // The legend is drawn above both layers instead
        legend: { show: false },
        yaxis: { ...options.yaxis, ...axis },
        grid: { show: false },
        tooltip: {
          ...options.tooltip,
          shared: true,
          intersect: false,
          x: {
            formatter: (_, { dataPointIndex } = {}) =>
              dataPointIndex >= 0
                ? `${labels[dataPointIndex]} · ${previousLabel} sales: ${formatDashboardMoney(
                    previousValues.full[dataPointIndex],
                    "—"
                  )}`
                : "",
          },
        },
      };
    },
    [labels, chartColors, axis, previousValues, previousLabel]
  );

  const shadowSeries = useMemo(
    () => (previousValues ? [{ name: `${previousLabel} Sales`, data: previousValues.full }] : []),
    [previousValues, previousLabel]
  );

  const shadowOptions = useMemo(
    () => (palette) => {
      // Axis labels are invisible here (they keep the layout); only the front layer's are read
      const options = buildMoneyBarOptions(labels, {
        colors: [shadowHex],
        labelColor: "transparent",
        gridColor: palette.grid,
      });
      return {
        ...options,
        chart: { ...options.chart, animations: { enabled: false } },
        plotOptions: { bar: { borderRadius: 4, columnWidth: "85%" } },
        legend: { show: false },
        yaxis: { ...options.yaxis, ...axis },
        tooltip: { enabled: false },
        states: { hover: { filter: { type: "none" } } },
      };
    },
    [labels, shadowHex, axis]
  );

  const palette = useChartPalette();
  const legendItems = previousValues
    ? [...chartColors(palette), { key: "previous", name: `${previousLabel} Sales`, color: shadowHex }]
    : [];

  const totals = data?.totals;
  const allTiles = totals
    ? [
        {
          key: "sale",
          label: "Actual Sale",
          value: totals.sale_usd,
          type: "usd",
          negativeRed: false,
          hint:
            previousTotal == null
              ? undefined
              : `${formatChange(changeRatio(totals.sale_usd, previousTotal))} vs ${previousLabel} ($${formatDashboardMoney(
                  previousTotal
                )})`,
        },
        { key: "cost", label: "Actual Cost", value: totals.cost_usd, type: "usd", negativeRed: false },
        { key: "profit", label: "Actual Profit", value: totals.profit_usd, type: "usd" },
        { key: "margin", label: "Margin", value: totals.margin, type: "percent" },
      ]
    : [];
  const tiles = visibleMetrics(allTiles, showMatched);

  const isEmpty =
    !!data &&
    (!rows.length ||
      rows.every((row) => !row.sale && !row.previousSale && (!showMatched || (!row.cost && !row.profit))));

  const moneyCell = (value, { negativeRed = false } = {}) => (
    <Td isNumeric color={negativeRed && value < 0 ? negativeColor : undefined}>
      {formatDashboardMoney(value, "—")}
    </Td>
  );

  const previousCells = (previousSale, change) =>
    showPrevious ? (
      <>
        <Td isNumeric color="gray.500">
          {formatDashboardMoney(previousSale, "—")}
        </Td>
        <Td isNumeric color={change != null && change < 0 ? negativeColor : undefined}>
          {formatChange(change)}
        </Td>
      </>
    ) : null;

  return (
    <DashboardPanel
      title="Turnover"
      isLoading={isLoading}
      error={error}
      hasData={!!data}
      isEmpty={isEmpty}
      onRetry={reload}
    >
      <DashboardStatTiles tiles={tiles} />
      {legendItems.length ? (
        <Flex justify="flex-end" wrap="wrap" gap={4} fontSize="xs">
          {legendItems.map((item) => (
            <Flex key={item.key} align="center" gap={1.5}>
              <Box w="10px" h="10px" borderRadius="2px" bg={item.color} />
              <Text>{item.name}</Text>
            </Flex>
          ))}
        </Flex>
      ) : null}
      <Box position="relative">
        {shadowSeries.length ? (
          <Box position="absolute" inset={0} pointerEvents="none" aria-hidden="true">
            <DashboardChart
              type="bar"
              series={shadowSeries}
              options={shadowOptions}
              height={320}
              resetKey={`previous-${keys.join("|")}`}
            />
          </Box>
        ) : null}
        <Box position="relative">
          <DashboardChart
            type="bar"
            series={chartSeries}
            options={chartOptions}
            height={320}
            resetKey={`${keys.join("|")}-${showPrevious}`}
          />
        </Box>
      </Box>
      {previous.error || (ranges.isPartial && partial.error) ? (
        <Text fontSize="xs" color="gray.500">
          Previous year figures could not be loaded.
        </Text>
      ) : null}
      <Box mt={4}>
        <TableContainer border="1px" borderColor={borderColor} borderRadius="md" overflowX="auto">
          <Table size="sm" variant="simple">
            <Thead bg={headBg}>
              <Tr>
                <Th>Period</Th>
                <Th isNumeric>Actual Sale USD</Th>
                {showPrevious ? (
                  <>
                    <Th isNumeric>{previousLabel} Sale USD</Th>
                    <Th isNumeric>Change</Th>
                  </>
                ) : null}
                {showMatched ? (
                  <>
                    <Th isNumeric>Actual Cost USD</Th>
                    <Th isNumeric>Actual Profit USD</Th>
                    <Th isNumeric>Margin</Th>
                  </>
                ) : null}
              </Tr>
            </Thead>
            <Tbody>
              {rows.map((row) => (
                <Tr key={row.key}>
                  <Td whiteSpace="nowrap">{row.label}</Td>
                  {moneyCell(row.sale)}
                  {previousCells(row.previousSale, row.change)}
                  {showMatched ? (
                    <>
                      {moneyCell(row.cost)}
                      {moneyCell(row.profit, { negativeRed: true })}
                      <Td isNumeric color={row.margin != null && row.margin < 0 ? negativeColor : undefined}>
                        {formatMarginPct(row.margin)}
                      </Td>
                    </>
                  ) : null}
                </Tr>
              ))}
              {totals ? (
                <Tr fontWeight="700" bg={headBg}>
                  <Td>Total</Td>
                  {moneyCell(totals.sale_usd)}
                  {previousCells(previousTotal, changeRatio(totals.sale_usd, previousTotal))}
                  {showMatched ? (
                    <>
                      {moneyCell(totals.cost_usd)}
                      {moneyCell(totals.profit_usd, { negativeRed: true })}
                      <Td isNumeric color={totals.margin != null && totals.margin < 0 ? negativeColor : undefined}>
                        {formatMarginPct(totals.margin)}
                      </Td>
                    </>
                  ) : null}
                </Tr>
              ) : null}
            </Tbody>
          </Table>
        </TableContainer>
        {period?.label ? (
          <Text fontSize="xs" mt={2} color="gray.500">
            {period.label}
          </Text>
        ) : null}
        {showPrevious && ranges.isPartial ? (
          <Text fontSize="xs" mt={1} color="gray.500">
            Change and the {previousLabel} total compare the same months in both years (up to the current month).
          </Text>
        ) : null}
        <DashboardUndatedNote undated={data?.undated} includeCost={showMatched} />
      </Box>
    </DashboardPanel>
  );
}
