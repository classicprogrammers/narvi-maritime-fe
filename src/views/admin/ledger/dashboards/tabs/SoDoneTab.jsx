import React, { useEffect, useMemo, useState } from "react";
import {
  Badge,
  Alert,
  AlertDescription,
  AlertIcon,
  Box,
  Button,
  ButtonGroup,
  Flex,
  HStack,
  Link,
  Table,
  TableContainer,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tooltip,
  Tr,
  useColorModeValue,
} from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import DashboardChart from "components/ledger/dashboards/DashboardChart";
import DashboardPanel from "components/ledger/dashboards/DashboardPanel";
import DashboardStatTiles from "components/ledger/dashboards/DashboardStatTiles";
import LedgerSortableHeader from "components/ledger/LedgerSortableHeader";
import useLedgerDashboard from "hooks/useLedgerDashboard";
import { getDashboardSoDone, getDashboardSoDoneAll } from "api/ledgerDashboard";
import { buildMoneyBarOptions, formatMarginPct, sortRows } from "utils/ledgerDashboardData";
import { soDoneStatusColor, soDoneStatusLabel } from "utils/ledgerDisplay";
import { formatDateDMY } from "utils/dateFormat";
import {
  DEFAULT_SO_DONE_SORT,
  SO_DONE_GROUP_BY,
  SO_DONE_PAGE_SIZE,
  SO_DONE_SORT_KEYS,
  formatSoDoneUndatedNote,
  groupSoDoneByClient,
  groupSoDoneByMonth,
  nextSoDoneSort,
  soDoneDetailPath,
  soDonePageInfo,
} from "utils/ledgerSoDone";
import { formatDashboardMoney } from "views/admin/default/dashboardUtils";

const GROUP_BY_LABELS = { so: "SO", client: "Client", period: "Period" };
const GROUP_BY_OPTIONS = SO_DONE_GROUP_BY.map((key) => ({ key, label: GROUP_BY_LABELS[key] }));
const DEFAULT_GROUP_SORT = { sortBy: "sale_usd", sortOrder: "desc" };

const EMPTY_TEXT = "No done orders with a client invoice in the selected period.";

function TruncatedText({ value, maxW = "220px" }) {
  const text = value == null || value === "" ? "" : String(value);
  return (
    <Tooltip label={text} isDisabled={!text || text.length < 14} openDelay={250} hasArrow placement="top">
      <Text fontSize="sm" maxW={maxW} noOfLines={1}>
        {text || "—"}
      </Text>
    </Tooltip>
  );
}

// Same footer as the Cost DB: Previous / up to 5 numbered pages / Next / Last, plus "Showing a-b of N".
function SoDonePager({ page, totalCount, pageSize, onPage, mutedColor }) {
  const { totalPages, from, to, hasPrevious, hasNext } = soDonePageInfo(totalCount, page, pageSize);
  if (totalPages <= 1) return null;
  const count = Math.min(5, totalPages);
  return (
    <Flex mt={3} align="center" justify="space-between" wrap="wrap" gap={2}>
      <Text fontSize="sm" color={mutedColor}>
        Showing {from}-{to} of {totalCount} · Page {page} of {totalPages}
      </Text>
      <HStack spacing={1} wrap="wrap">
        <Button size="sm" variant="outline" onClick={() => onPage(1)} isDisabled={!hasPrevious}>
          First
        </Button>
        <Button size="sm" variant="outline" onClick={() => onPage(page - 1)} isDisabled={!hasPrevious}>
          Previous
        </Button>
        {Array.from({ length: count }, (_, i) => {
          let pageNum;
          if (totalPages <= 5 || page <= 3) pageNum = i + 1;
          else if (page >= totalPages - 2) pageNum = totalPages - 4 + i;
          else pageNum = page - 2 + i;
          return (
            <Button
              key={pageNum}
              size="sm"
              variant={page === pageNum ? "solid" : "outline"}
              colorScheme={page === pageNum ? "blue" : "gray"}
              onClick={() => onPage(pageNum)}
            >
              {pageNum}
            </Button>
          );
        })}
        <Button size="sm" variant="outline" onClick={() => onPage(page + 1)} isDisabled={!hasNext}>
          Next
        </Button>
        <Button size="sm" variant="outline" onClick={() => onPage(totalPages)} isDisabled={!hasNext}>
          Last
        </Button>
      </HStack>
    </Flex>
  );
}

// Props from the page: { period: { date_from, date_to, label }, interval, basis, clientId, clientLabel, regionFys }
// clientId is optional here (empty = all clients). interval and basis are ignored (never sent).
// Group by SO (default): one server page + server sort. Client / Period: every matching order is fetched once
// (getDashboardSoDoneAll) and grouped here; that fetch only runs while one of those views is open.
export default function SoDoneTab({ period, clientId, onClientChange }) {
  const textColor = useColorModeValue("secondaryGray.900", "white");
  const mutedColor = useColorModeValue("secondaryGray.600", "secondaryGray.400");
  const borderColor = useColorModeValue("secondaryGray.300", "whiteAlpha.200");
  const negativeColor = useColorModeValue("red.500", "red.300");
  const linkColor = useColorModeValue("blue.600", "blue.200");

  const [groupBy, setGroupBy] = useState("so");
  const [sort, setSort] = useState(DEFAULT_SO_DONE_SORT);
  const [groupSort, setGroupSort] = useState(DEFAULT_GROUP_SORT);
  // Page is tied to the filters it was chosen under: when the period / client changes it is reset to 1 in state
  // (so an old page cannot come back) and the render in between already uses page 1, so no extra request.
  const filterKey = `${period?.date_from}|${period?.date_to}|${clientId || ""}`;
  const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
  if (pageState.key !== filterKey) setPageState({ key: filterKey, page: 1 });
  const page = pageState.key === filterKey ? pageState.page : 1;
  const setPage = (next) => setPageState({ key: filterKey, page: Math.max(1, next) });

  const params = useMemo(
    () => ({
      date_from: period?.date_from,
      date_to: period?.date_to,
      client_id: clientId,
      page,
      page_size: SO_DONE_PAGE_SIZE,
      sort_by: sort.sortBy,
      sort_order: sort.sortOrder,
    }),
    [period?.date_from, period?.date_to, clientId, page, sort.sortBy, sort.sortOrder]
  );
  const isSo = groupBy === "so";
  const soResult = useLedgerDashboard(getDashboardSoDone, params, { enabled: isSo });

  const allParams = useMemo(
    () => ({ date_from: period?.date_from, date_to: period?.date_to, client_id: clientId }),
    [period?.date_from, period?.date_to, clientId]
  );
  const allResult = useLedgerDashboard(getDashboardSoDoneAll, allParams, { enabled: !isSo });
  const { data, isLoading, error, reload } = isSo ? soResult : allResult;

  // Page beyond the last page (rows deleted meanwhile): jump to the last page (or 1) once.
  const rowsEmptyBeyondFirst = isSo && Boolean(data) && !isLoading && data.rows.length === 0 && page > 1;
  const lastPage = Math.max(1, soDonePageInfo(data?.total_count, page, SO_DONE_PAGE_SIZE).totalPages);
  useEffect(() => {
    if (rowsEmptyBeyondFirst) setPageState({ key: filterKey, page: lastPage });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowsEmptyBeyondFirst]);

  // Header follows the server echo when it is a valid sort, otherwise the requested sort.
  const activeSort = {
    sortBy: SO_DONE_SORT_KEYS.includes(data?.sort_by) ? data.sort_by : sort.sortBy,
    sortOrder: data?.sort_order === "asc" || data?.sort_order === "desc" ? data.sort_order : sort.sortOrder,
  };
  // Toggle from what the header shows, so the first click always flips the displayed arrow.
  const handleSort = (key) => {
    setSort(nextSoDoneSort(activeSort, key));
    setPage(1);
  };
  // Client view sorts the loaded groups here; the text column goes asc first, numbers desc first.
  const handleGroupSort = (key) =>
    setGroupSort((current) =>
      current.sortBy === key
        ? { sortBy: key, sortOrder: current.sortOrder === "asc" ? "desc" : "asc" }
        : { sortBy: key, sortOrder: key === "client" ? "asc" : "desc" }
    );

  const groupRows = !isSo && data && !data.tooMany ? data.rows : null;
  const clientGroups = useMemo(
    () =>
      groupRows && groupBy === "client"
        ? sortRows(groupSoDoneByClient(groupRows), groupSort.sortBy, groupSort.sortOrder)
        : [],
    [groupRows, groupBy, groupSort.sortBy, groupSort.sortOrder]
  );
  const dateFrom = period?.date_from;
  const dateTo = period?.date_to;
  const monthGroups = useMemo(
    () =>
      groupRows && groupBy === "period" ? groupSoDoneByMonth(groupRows, { date_from: dateFrom, date_to: dateTo }) : [],
    [groupRows, groupBy, dateFrom, dateTo]
  );
  const monthLabels = useMemo(() => monthGroups.map((g) => g.label), [monthGroups]);
  const chartSeries = useMemo(
    () => [
      { name: "Sale", data: monthGroups.map((g) => g.sale_usd) },
      { name: "Cost", data: monthGroups.map((g) => g.cost_usd) },
      { name: "Profit", data: monthGroups.map((g) => g.profit_usd) },
    ],
    [monthGroups]
  );
  const chartOptions = useMemo(
    () => (palette) =>
      buildMoneyBarOptions(monthLabels, {
        colors: [palette.series[0], palette.series[5], palette.positive],
        labelColor: palette.label,
        gridColor: palette.grid,
      }),
    [monthLabels]
  );

  const moneyColor = (value) => (value != null && Number(value) < 0 ? negativeColor : textColor);
  const totals = data?.totals;
  const undatedNote = formatSoDoneUndatedNote(data?.undated);
  const isEmpty = Boolean(data) && data.total_count === 0;
  const emptyText = undatedNote ? `${EMPTY_TEXT} ${undatedNote}` : EMPTY_TEXT;

  const tiles = totals
    ? [
        { key: "sale", label: "Turnover", value: totals.sale_usd, type: "usd", negativeRed: false },
        { key: "cost", label: "Cost", value: totals.cost_usd, type: "usd", negativeRed: false },
        { key: "profit", label: "Profit", value: totals.profit_usd, type: "usd" },
        { key: "margin", label: "Margin", value: totals.margin, type: "percent" },
        { key: "count", label: "SO count", value: totals.so_count, type: "count" },
      ]
    : [];

  const header = (label, sortKey, props) => (
    <LedgerSortableHeader
      label={label}
      sortKey={sortKey}
      sortBy={activeSort.sortBy}
      sortOrder={activeSort.sortOrder}
      onSort={handleSort}
      isPending={isLoading}
      {...props}
    />
  );

  const tilesView = <DashboardStatTiles tiles={tiles} columns={{ base: 1, sm: 2, xl: 5 }} />;
  const undatedView = undatedNote ? (
    <Box mt={3}>
      <Text fontSize="sm" color={mutedColor}>
        {undatedNote}
      </Text>
    </Box>
  ) : null;

  const groupCells = (g) => (
    <>
      <Td isNumeric>{g.so_count}</Td>
      <Td isNumeric>{formatDashboardMoney(g.sale_usd, "—")}</Td>
      <Td isNumeric>{formatDashboardMoney(g.cost_usd, "—")}</Td>
      <Td isNumeric color={moneyColor(g.profit_usd)}>
        {formatDashboardMoney(g.profit_usd, "—")}
      </Td>
      <Td isNumeric color={moneyColor(g.margin)}>
        {formatMarginPct(g.margin)}
      </Td>
    </>
  );
  // Total row always comes from the server totals (same numbers as the tiles).
  const groupTotalRow = totals ? (
    <Tr fontWeight="bold">
      <Td>Total (all {totals.so_count} orders)</Td>
      {groupCells(totals)}
    </Tr>
  ) : null;

  const groupNotice = !data
    ? null
    : data.tooMany ? (
      <Alert status="warning" borderRadius="12px" mt={4}>
        <AlertIcon />
        <AlertDescription>
          Too many orders to group ({data.total_count}). Choose a shorter period or a client.
        </AlertDescription>
      </Alert>
    ) : !data.complete ? (
      <Alert status="warning" borderRadius="12px" mt={4}>
        <AlertIcon />
        <AlertDescription flex="1">
          Some orders changed while loading; group totals may not match the tiles. Reload.
        </AlertDescription>
        <Button size="sm" ml={3} onClick={reload}>
          Reload
        </Button>
      </Alert>
    ) : null;

  const clientColumns = [
    ["Client", "client", false],
    ["SO count", "so_count", true],
    ["Sale USD", "sale_usd", true],
    ["Cost USD", "cost_usd", true],
    ["Profit USD", "profit_usd", true],
    ["Margin", "margin", true],
  ];
  const clientView = (
    <TableContainer mt={4} borderTop="1px solid" borderColor={borderColor}>
      <Table size="sm" variant="simple">
        <Thead>
          <Tr>
            {clientColumns.map(([label, key, isNumeric]) => (
              <LedgerSortableHeader
                key={key}
                label={label}
                sortKey={key}
                sortBy={groupSort.sortBy}
                sortOrder={groupSort.sortOrder}
                onSort={handleGroupSort}
                isNumeric={isNumeric}
              />
            ))}
          </Tr>
        </Thead>
        <Tbody>
          {clientGroups.map((g) => (
            <Tr key={g.key}>
              <Td>
                {g.client_id != null ? (
                  <Link
                    as="button"
                    type="button"
                    color={linkColor}
                    fontSize="sm"
                    fontWeight="600"
                    textAlign="left"
                    onClick={() => {
                      // Sets the page Client filter, then shows that client's orders.
                      if (onClientChange) onClientChange(String(g.client_id));
                      setGroupBy("so");
                    }}
                  >
                    {g.client}
                  </Link>
                ) : (
                  <Text fontSize="sm">{g.client}</Text>
                )}
              </Td>
              {groupCells(g)}
            </Tr>
          ))}
          {groupTotalRow}
        </Tbody>
      </Table>
    </TableContainer>
  );

  const periodView = (
    <>
      <DashboardChart
        type="bar"
        series={chartSeries}
        options={chartOptions}
        height={320}
        resetKey={monthGroups.map((g) => g.key).join("|")}
      />
      <TableContainer mt={4} borderTop="1px solid" borderColor={borderColor}>
        <Table size="sm" variant="simple">
          <Thead>
            <Tr>
              <Th>Month</Th>
              <Th isNumeric>SO count</Th>
              <Th isNumeric>Sale USD</Th>
              <Th isNumeric>Cost USD</Th>
              <Th isNumeric>Profit USD</Th>
              <Th isNumeric>Margin</Th>
            </Tr>
          </Thead>
          <Tbody>
            {monthGroups.map((g) => (
              <Tr key={g.key}>
                <Td whiteSpace="nowrap">{g.label}</Td>
                {groupCells(g)}
              </Tr>
            ))}
            {groupTotalRow}
          </Tbody>
        </Table>
      </TableContainer>
    </>
  );

  const groupedView = data ? (
    <>
      {tilesView}
      {groupNotice}
      {data.tooMany ? null : groupBy === "client" ? clientView : periodView}
      {undatedView}
    </>
  ) : null;

  const soView = data ? (
    <>
      {tilesView}
      <TableContainer mt={4} borderTop="1px solid" borderColor={borderColor}>
        <Table size="sm" variant="simple">
          <Thead>
            <Tr>
              {header("SO Number", "so_number")}
              {header("Client", "client")}
              {header("Vessel", "vessel")}
              <Th>Done status</Th>
              {header("Sale USD", "sale_usd", { isNumeric: true })}
              {header("Cost USD", "cost_usd", { isNumeric: true })}
              {header("Profit USD", "profit_usd", { isNumeric: true })}
              {header("Margin", "margin", { isNumeric: true })}
              {header("Last invoice date", "last_invoice_date")}
            </Tr>
          </Thead>
          <Tbody>
            {data.rows.map((row, index) => {
              const path = soDoneDetailPath(row.sale_order_id);
              return (
                <Tr key={row.sale_order_id ?? `${row.so_number}-${index}`}>
                  <Td>
                    <HStack spacing={2}>
                      {path ? (
                        <Link as={RouterLink} to={path} color={linkColor} fontSize="sm" fontWeight="600">
                          {row.so_number || "—"}
                        </Link>
                      ) : (
                        <Text fontSize="sm">{row.so_number || "—"}</Text>
                      )}
                      {row.is_mso ? (
                        <Badge colorScheme="purple" fontSize="xs">
                          MSO
                        </Badge>
                      ) : null}
                    </HStack>
                  </Td>
                  <Td>
                    <TruncatedText value={row.client} />
                  </Td>
                  <Td>
                    <TruncatedText value={row.vessel} />
                  </Td>
                  <Td>
                    <Badge colorScheme={soDoneStatusColor(row.so_done_status)}>{soDoneStatusLabel(row)}</Badge>
                  </Td>
                  <Td isNumeric>{formatDashboardMoney(row.sale_usd, "—")}</Td>
                  <Td isNumeric>{formatDashboardMoney(row.cost_usd, "—")}</Td>
                  <Td isNumeric color={moneyColor(row.profit_usd)}>
                    {formatDashboardMoney(row.profit_usd, "—")}
                  </Td>
                  <Td isNumeric color={moneyColor(row.margin)}>
                    {formatMarginPct(row.margin)}
                  </Td>
                  <Td>{row.last_invoice_date ? formatDateDMY(row.last_invoice_date) : "—"}</Td>
                </Tr>
              );
            })}
            <Tr fontWeight="bold">
              <Td colSpan={4}>Total (all {data.total_count} orders)</Td>
              <Td isNumeric>{formatDashboardMoney(totals.sale_usd, "—")}</Td>
              <Td isNumeric>{formatDashboardMoney(totals.cost_usd, "—")}</Td>
              <Td isNumeric color={moneyColor(totals.profit_usd)}>
                {formatDashboardMoney(totals.profit_usd, "—")}
              </Td>
              <Td isNumeric color={moneyColor(totals.margin)}>
                {formatMarginPct(totals.margin)}
              </Td>
              <Td />
            </Tr>
          </Tbody>
        </Table>
      </TableContainer>
      <SoDonePager
        page={page}
        totalCount={data.total_count}
        pageSize={data.page_size || SO_DONE_PAGE_SIZE}
        onPage={setPage}
        mutedColor={mutedColor}
      />
      {undatedView}
    </>
  ) : null;

  const groupSwitch = (
    <ButtonGroup size="sm" isAttached variant="outline" aria-label="Group by">
      {GROUP_BY_OPTIONS.map((item) => (
        <Button
          key={item.key}
          colorScheme={groupBy === item.key ? "blue" : undefined}
          variant={groupBy === item.key ? "solid" : "outline"}
          onClick={() => setGroupBy(item.key)}
          aria-pressed={groupBy === item.key}
        >
          {item.label}
        </Button>
      ))}
    </ButtonGroup>
  );

  return (
    <DashboardPanel
      title="SO case Done"
      actions={groupSwitch}
      isLoading={isLoading}
      error={error}
      hasData={Boolean(data)}
      isEmpty={isEmpty}
      emptyText={emptyText}
      onRetry={reload}
    >
      {isSo ? soView : groupedView}
    </DashboardPanel>
  );
}
