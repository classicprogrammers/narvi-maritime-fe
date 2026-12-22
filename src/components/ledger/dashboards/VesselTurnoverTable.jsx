import React, { useMemo, useState } from "react";
import {
  Button,
  ButtonGroup,
  Flex,
  Input,
  InputGroup,
  InputLeftElement,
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
import { SearchIcon } from "@chakra-ui/icons";
import { Link as RouterLink } from "react-router-dom";
import { formatMarginPct } from "utils/ledgerDashboardData";
import { soDoneDetailPath } from "utils/ledgerSoDone";
import { groupByDestination, sortVesselsByTurnover, sumGroups, vesselLabel } from "utils/vesselTurnover";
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

// Vessel Turnover. Every row is loaded; this table groups, searches and sorts them in the browser.
// By destination: one row per SO destination (deliveries = SOs, turnover), highest turnover first.
// By vessel: one row per vessel, highest turnover first. The search filters by vessel name in both views.
// includeCost false (client portal): turnover only. soLinks: link SO numbers to the staff SO page.
export default function VesselTurnoverTable({ data, includeCost = true, soLinks = false }) {
  const [view, setView] = useState("destination");
  const [search, setSearch] = useState("");
  const [openDestination, setOpenDestination] = useState(null);
  const borderColor = useColorModeValue("secondaryGray.300", "whiteAlpha.200");
  const mutedColor = useColorModeValue("secondaryGray.600", "secondaryGray.400");
  const textColor = useColorModeValue("secondaryGray.900", "white");
  const negativeColor = useColorModeValue("red.500", "red.300");
  const linkColor = useColorModeValue("blue.600", "blue.200");
  const inputBg = useColorModeValue("white", "navy.900");
  const moneyColor = (value) => (value != null && Number(value) < 0 ? negativeColor : textColor);

  const searching = search.trim() !== "";
  const groups = useMemo(
    () => groupByDestination(data.rows, { search, includeCost }),
    [data.rows, search, includeCost]
  );
  const vessels = useMemo(() => sortVesselsByTurnover(data.vessels, search), [data.vessels, search]);
  // With a search, every vessel found also lists its turnover per destination
  const destinationsOf = (vessel) =>
    searching
      ? groupByDestination(
          data.rows.filter((row) => (vessel.vessel_id != null ? row.vessel_id === vessel.vessel_id : vesselLabel(row) === vesselLabel(vessel))),
          { includeCost }
        )
      : [];
  // Without a search the server totals are shown; with one, the totals of what is listed
  const totals = searching ? null : data.totals;
  const groupTotals = useMemo(() => sumGroups(groups, includeCost), [groups, includeCost]);

  const costHeads = includeCost ? ["Cost USD", "Profit USD", "Margin"] : [];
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

  const controls = (
    <Flex mb={3} gap={3} wrap="wrap" align="center" justify="space-between">
      <ButtonGroup size="sm" isAttached variant="outline" aria-label="Group by">
        {[
          ["destination", "By destination"],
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
      <InputGroup size="sm" maxW="280px">
        <InputLeftElement pointerEvents="none">
          <SearchIcon color={mutedColor} boxSize={3} />
        </InputLeftElement>
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search vessel name"
          aria-label="Search vessel name"
          bg={inputBg}
        />
      </InputGroup>
    </Flex>
  );

  const empty = (cols) => (
    <Tr>
      <Td colSpan={cols} textAlign="center" color={mutedColor}>
        No vessel matches "{search.trim()}".
      </Td>
    </Tr>
  );

  if (view === "vessel") {
    return (
      <>
        {controls}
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
              {vessels.length === 0 && searching ? empty(4 + costHeads.length) : null}
              {vessels.map((v) => (
                <React.Fragment key={v.vessel_id ?? "no-vessel"}>
                  <Tr fontWeight={searching ? "bold" : undefined}>
                    <Td>
                      <Truncated value={vesselLabel(v)} />
                    </Td>
                    <Td isNumeric>{v.so_count}</Td>
                    <Td isNumeric>{v.invoice_count}</Td>
                    <Td isNumeric>{formatDashboardMoney(v.sale_usd, "—")}</Td>
                    {costCells(v)}
                  </Tr>
                  {destinationsOf(v).map((group) => (
                    <Tr key={group.destination}>
                      <Td pl={8}>
                        <Text fontSize="sm" color={mutedColor}>
                          {group.destination} ({group.sos.map((so) => so.so_number || "—").join(", ")})
                        </Text>
                      </Td>
                      <Td isNumeric>{group.sos.length}</Td>
                      <Td isNumeric>{group.invoice_count}</Td>
                      <Td isNumeric>{formatDashboardMoney(group.sale_usd, "—")}</Td>
                      {costCells(group)}
                    </Tr>
                  ))}
                </React.Fragment>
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

  const soLink = (so, label) => {
    const path = soLinks ? soDoneDetailPath(so.sale_order_id) : "";
    return path ? (
      <Link as={RouterLink} to={path} color={linkColor} fontSize="sm" fontWeight="600">
        {label}
      </Link>
    ) : (
      <Text fontSize="sm">{label}</Text>
    );
  };
  const soTotal = groups.reduce((n, g) => n + g.sos.length, 0);
  const sumSource = searching ? groupTotals : totals ?? groupTotals;
  // A partial name can match several vessels: their deliveries are added up, so say which ones
  const matched = searching ? [...new Set(groups.flatMap((g) => g.vessels))] : [];

  // One line per destination, highest turnover first. The delivery count opens its SO numbers.
  return (
    <>
      {controls}
      {matched.length > 1 ? (
        <Text fontSize="sm" color={mutedColor} mb={2}>
          Includes {matched.length} vessels: {matched.join(", ")}
        </Text>
      ) : null}
      <TableContainer borderTop="1px solid" borderColor={borderColor}>
        <Table size="sm" variant="simple">
          <Thead>
            <Tr>
              <Th>SO Destination</Th>
              <Th isNumeric>Deliveries (SOs)</Th>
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
            {groups.length === 0 && searching ? empty(4 + costHeads.length) : null}
            {groups.map((group) => {
              const isOpen = openDestination === group.destination;
              return (
                <React.Fragment key={group.destination}>
                  <Tr>
                    <Td>
                      <Truncated value={group.destination} maxW="320px" />
                    </Td>
                    <Td isNumeric>
                      <Button
                        variant="link"
                        size="sm"
                        color={linkColor}
                        onClick={() => setOpenDestination(isOpen ? null : group.destination)}
                        aria-expanded={isOpen}
                        title={isOpen ? "Hide SO numbers" : "Show SO numbers"}
                      >
                        {group.sos.length}
                      </Button>
                    </Td>
                    <Td isNumeric>{group.invoice_count}</Td>
                    <Td isNumeric>{formatDashboardMoney(group.sale_usd, "—")}</Td>
                    {costCells(group)}
                  </Tr>
                  {isOpen ? (
                    <Tr>
                      <Td colSpan={4 + costHeads.length} whiteSpace="normal">
                        <Flex gap={3} wrap="wrap">
                          {group.sos.map((so) => (
                            <React.Fragment key={`${so.sale_order_id}-${so.so_number}`}>
                              {soLink(so, so.so_number || "—")}
                            </React.Fragment>
                          ))}
                        </Flex>
                      </Td>
                    </Tr>
                  ) : null}
                </React.Fragment>
              );
            })}
            {groups.length ? (
              <Tr fontWeight="bold">
                <Td>Total</Td>
                <Td isNumeric>{searching ? soTotal : totals?.so_count ?? soTotal}</Td>
                <Td isNumeric>{sumSource.invoice_count}</Td>
                <Td isNumeric>{formatDashboardMoney(sumSource.sale_usd, "—")}</Td>
                {costCells(sumSource)}
              </Tr>
            ) : null}
          </Tbody>
        </Table>
      </TableContainer>
    </>
  );
}
