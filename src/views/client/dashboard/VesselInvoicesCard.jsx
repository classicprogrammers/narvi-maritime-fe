import React, { useCallback, useMemo, useState } from "react";
import { Box, FormControl, FormLabel, Select, Table, TableContainer, Tbody, Td, Text, Th, Thead, Tooltip, Tr, useColorModeValue } from "@chakra-ui/react";
import DashboardChart from "components/ledger/dashboards/DashboardChart";
import DashboardPanel from "components/ledger/dashboards/DashboardPanel";
import Card from "components/card/Card";
import DashboardUndatedNote from "components/ledger/dashboards/DashboardUndatedNote";
import { getClientVesselInvoices } from "api/clientDashboard";
import useLedgerDashboard from "hooks/useLedgerDashboard";
import { usePortalClient } from "views/client/PortalClientContext";
import { formatDashboardMoney } from "views/admin/default/dashboardUtils";
import { buildMoneyBarOptions } from "utils/ledgerDashboardData";
import {
  buildVesselChartModel,
  buildVesselPeriodTable,
  invoiceCountText,
  vesselYearOptions,
  yearRange,
} from "utils/clientVesselInvoices";

function TruncatedText({ value, maxW = "220px", fontWeight }) {
  const text = value == null || value === "" ? "" : String(value);
  return (
    <Tooltip label={text} isDisabled={!text || text.length < 14} openDelay={250} hasArrow placement="top">
      <Text fontSize="sm" fontWeight={fontWeight} maxW={maxW} noOfLines={1}>
        {text || "-"}
      </Text>
    </Tooltip>
  );
}

const money = (value) => (Number(value) ? formatDashboardMoney(value, "-") : "-");

export default function VesselInvoicesCard() {
  const { selectedClientId, loading: clientLoading } = usePortalClient();
  const [year, setYear] = useState(() => new Date().getFullYear());
  const years = useMemo(() => vesselYearOptions(), []);
  const inputBg = useColorModeValue("white", "navy.900");
  const stickyBg = useColorModeValue("white", "navy.800");
  const borderColor = useColorModeValue("secondaryGray.300", "whiteAlpha.200");
  const mutedColor = useColorModeValue("secondaryGray.600", "secondaryGray.400");

  const clientKey = selectedClientId == null ? "" : String(selectedClientId);

  const params = useMemo(
    () => ({ ...yearRange(year), interval: "month", client_id: selectedClientId ?? undefined }),
    [year, selectedClientId]
  );
  // The response is tagged with its client and year so a previous client's or year's data is never shown for the new one.
  const fetcher = useCallback(
    async (p) => ({
      ...(await getClientVesselInvoices(p)),
      clientKey: String(p.client_id ?? ""),
      year: Number(p.date_from.slice(0, 4)),
    }),
    []
  );
  const { data: raw, isLoading, error, reload } = useLedgerDashboard(fetcher, params, {
    enabled: !clientLoading,
  });
  const data = raw && raw.clientKey === clientKey && raw.year === year ? raw : null;

  const table = useMemo(() => (data ? buildVesselPeriodTable(data, year) : null), [data, year]);
  const chart = useMemo(() => buildVesselChartModel(table), [table]);
  const optionsFor = useMemo(
    () => (palette) =>
      buildMoneyBarOptions(chart?.categories, {
        colors: palette.series,
        labelColor: palette.label,
        gridColor: palette.grid,
        stacked: true,
      }),
    [chart?.categories]
  );

  return (
    <Box mt={5}>
      <Card p={{ base: "16px", md: "20px" }} mb={5}>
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
        <Text fontSize="sm" color={mutedColor} mt={3}>
          1 Jan {year} - 31 Dec {year}, by invoice date
        </Text>
      </Card>
      <DashboardPanel
        title="Invoice value per vessel"
        isLoading={isLoading || clientLoading}
        error={error}
        hasData={Boolean(data)}
        isEmpty={Boolean(table?.isEmpty)}
        emptyText="No invoices in this year. Try another year."
        onRetry={reload}
      >
        {table ? (
          <>
            <Text fontSize="xs" color={mutedColor} mb={2}>
              Amounts in USD
            </Text>
            {chart ? (
              <Box display={{ base: "none", sm: "block" }}>
                <DashboardChart
                  type="bar"
                  height={320}
                  series={chart.series}
                  options={optionsFor}
                  resetKey={`${clientKey}-${year}`}
                />
              </Box>
            ) : null}
            <TableContainer mt={4} borderTop="1px solid" borderColor={borderColor}>
              <Table size="sm" variant="simple">
                <Thead>
                  <Tr>
                    <Th position="sticky" left={0} zIndex={4} bg={stickyBg}>
                      Vessel
                    </Th>
                    {table.columns.map((column) => (
                      <Th key={column.key} isNumeric>
                        {column.label}
                      </Th>
                    ))}
                    <Th isNumeric>Total</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {table.rows.map((row) => (
                    <Tr key={row.id}>
                      <Td position="sticky" left={0} zIndex={2} bg={stickyBg}>
                        <TruncatedText value={row.vessel} />
                      </Td>
                      {row.values.map((value, index) => (
                        <Td key={table.columns[index].key} isNumeric>
                          {money(value)}
                        </Td>
                      ))}
                      <Td isNumeric>
                        <Tooltip label={invoiceCountText(row.invoiceCount)} openDelay={250} hasArrow>
                          <span>{money(row.total)}</span>
                        </Tooltip>
                      </Td>
                    </Tr>
                  ))}
                  <Tr fontWeight="bold">
                    <Td position="sticky" left={0} zIndex={2} bg={stickyBg}>
                      Total
                    </Td>
                    {table.totals.values.map((value, index) => (
                      <Td key={table.columns[index].key} isNumeric>
                        {money(value)}
                      </Td>
                    ))}
                    <Td isNumeric>
                      <Tooltip label={invoiceCountText(table.totals.invoiceCount)} openDelay={250} hasArrow>
                        <span>{money(table.totals.total)}</span>
                      </Tooltip>
                    </Td>
                  </Tr>
                </Tbody>
              </Table>
            </TableContainer>
          </>
        ) : null}
      </DashboardPanel>
      {data ? <DashboardUndatedNote undated={data.undated} includeCost={false} /> : null}
    </Box>
  );
}
