import React, { useState } from "react";
import {
  Button,
  ButtonGroup,
  Flex,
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
import LedgerSortableHeader from "components/ledger/LedgerSortableHeader";
import DashboardPager from "components/ledger/dashboards/DashboardPager";
import { formatMarginPct } from "utils/ledgerDashboardData";
import { soDoneDetailPath } from "utils/ledgerSoDone";
import { destinationText, vesselLabel } from "utils/vesselTurnover";
import { formatDashboardMoney } from "views/admin/default/dashboardUtils";

function Truncated({ value, maxW = "220px" }) {
  const text = value == null || value === "" ? "" : String(value);
  return (
    <Tooltip label={text} isDisabled={!text || text.length < 14} openDelay={250} hasArrow placement="top">
      <Text fontSize="sm" maxW={maxW} noOfLines={1}>
        {text || "—"}
      </Text>
    </Tooltip>
  );
}

// Vessel Turnover rows. By SO: one row per vessel and SO (server paged and sorted). By vessel: server vessels[] summary.
// includeCost false (client portal): turnover only. soLinks: link SO numbers to the staff SO page.
export default function VesselTurnoverTable({
  data,
  includeCost = true,
  showClient = false,
  soLinks = false,
  sort,
  onSort,
  isLoading = false,
  page,
  onPage,
}) {
  const [view, setView] = useState("so");
  const borderColor = useColorModeValue("secondaryGray.300", "whiteAlpha.200");
  const mutedColor = useColorModeValue("secondaryGray.600", "secondaryGray.400");
  const textColor = useColorModeValue("secondaryGray.900", "white");
  const negativeColor = useColorModeValue("red.500", "red.300");
  const linkColor = useColorModeValue("blue.600", "blue.200");
  const moneyColor = (value) => (value != null && Number(value) < 0 ? negativeColor : textColor);

  const costHeads = includeCost
    ? ["Cost USD", "Profit USD", "Margin"]
    : [];
  const costCells = (item) =>
    includeCost ? (
      <>
        <Td isNumeric>{formatDashboardMoney(item.cost_usd, "—")}</Td>
        <Td isNumeric color={moneyColor(item.profit_usd)}>
          {formatDashboardMoney(item.profit_usd, "—")}
        </Td>
        <Td isNumeric color={moneyColor(item.margin)}>
          {formatMarginPct(item.margin)}
        </Td>
      </>
    ) : null;

  const header = (label, sortKey, props) => (
    <LedgerSortableHeader
      label={label}
      sortKey={sortKey}
      sortBy={sort.sortBy}
      sortOrder={sort.sortOrder}
      onSort={onSort}
      isPending={isLoading}
      {...props}
    />
  );

  const totals = data.totals;
  const switcher = (
    <Flex mb={3}>
      <ButtonGroup size="sm" isAttached variant="outline" aria-label="Group by">
        {[
          ["so", "By SO"],
          ["vessel", "By vessel"],
        ].map(([key, label]) => (
          <Button
            key={key}
            colorScheme={view === key ? "blue" : undefined}
            variant={view === key ? "solid" : "outline"}
            onClick={() => setView(key)}
            aria-pressed={view === key}
          >
            {label}
          </Button>
        ))}
      </ButtonGroup>
    </Flex>
  );

  if (view === "vessel") {
    return (
      <>
        {switcher}
        <TableContainer borderTop="1px solid" borderColor={borderColor}>
          <Table size="sm" variant="simple">
            <Thead>
              <Tr>
                <Th>Vessel</Th>
                <Th isNumeric>SOs</Th>
                <Th isNumeric>Invoices</Th>
                <Th isNumeric>Turnover USD</Th>
                {costHeads.map((label) => (
                  <Th key={label} isNumeric>
                    {label}
                  </Th>
                ))}
              </Tr>
            </Thead>
            <Tbody>
              {data.vessels.map((v) => (
                <Tr key={v.vessel_id ?? "no-vessel"}>
                  <Td>
                    <Truncated value={vesselLabel(v)} />
                  </Td>
                  <Td isNumeric>{v.so_count}</Td>
                  <Td isNumeric>{v.invoice_count}</Td>
                  <Td isNumeric>{formatDashboardMoney(v.sale_usd, "—")}</Td>
                  {costCells(v)}
                </Tr>
              ))}
              {totals ? (
                <Tr fontWeight="bold">
                  <Td>Total ({totals.vessel_count} vessels)</Td>
                  <Td isNumeric>{totals.so_count}</Td>
                  <Td isNumeric>{totals.invoice_count}</Td>
                  <Td isNumeric>{formatDashboardMoney(totals.sale_usd, "—")}</Td>
                  {costCells(totals)}
                </Tr>
              ) : null}
            </Tbody>
          </Table>
        </TableContainer>
      </>
    );
  }

  return (
    <>
      {switcher}
      <TableContainer borderTop="1px solid" borderColor={borderColor}>
        <Table size="sm" variant="simple">
          <Thead>
            <Tr>
              {header("Vessel", "vessel")}
              {header("SO Number", "so_number")}
              {showClient ? <Th>Client</Th> : null}
              <Th>SO Destination</Th>
              <Th isNumeric>Invoices</Th>
              {header("Turnover USD", "sale_usd", { isNumeric: true })}
              {includeCost ? (
                <>
                  {header("Cost USD", "cost_usd", { isNumeric: true })}
                  {header("Profit USD", "profit_usd", { isNumeric: true })}
                  {header("Margin", "margin", { isNumeric: true })}
                </>
              ) : null}
            </Tr>
          </Thead>
          <Tbody>
            {data.rows.map((row, index) => {
              const path = soLinks ? soDoneDetailPath(row.sale_order_id) : "";
              return (
                <Tr key={`${row.sale_order_id ?? row.so_number}-${row.vessel_id ?? "nv"}-${index}`}>
                  <Td>
                    <Truncated value={vesselLabel(row)} />
                  </Td>
                  <Td>
                    {path ? (
                      <Link as={RouterLink} to={path} color={linkColor} fontSize="sm" fontWeight="600">
                        {row.so_number || "—"}
                      </Link>
                    ) : (
                      <Text fontSize="sm">{row.so_number || "—"}</Text>
                    )}
                  </Td>
                  {showClient ? (
                    <Td>
                      <Truncated value={row.client} />
                    </Td>
                  ) : null}
                  <Td>
                    <Truncated value={destinationText(row)} maxW="240px" />
                  </Td>
                  <Td isNumeric>{row.invoice_count}</Td>
                  <Td isNumeric>{formatDashboardMoney(row.sale_usd, "—")}</Td>
                  {costCells(row)}
                </Tr>
              );
            })}
            {totals ? (
              <Tr fontWeight="bold">
                <Td colSpan={showClient ? 4 : 3}>
                  Total ({totals.so_count} SOs, {totals.vessel_count} vessels)
                </Td>
                <Td isNumeric>{totals.invoice_count}</Td>
                <Td isNumeric>{formatDashboardMoney(totals.sale_usd, "—")}</Td>
                {costCells(totals)}
              </Tr>
            ) : null}
          </Tbody>
        </Table>
      </TableContainer>
      <DashboardPager
        page={page}
        totalCount={data.total_count}
        pageSize={data.page_size}
        onPage={onPage}
        mutedColor={mutedColor}
      />
    </>
  );
}
