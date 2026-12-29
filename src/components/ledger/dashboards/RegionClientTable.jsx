import React from "react";
import { Box, Table, TableContainer, Tbody, Td, Text, Tfoot, Th, Thead, Tr, useColorModeValue } from "@chakra-ui/react";
import { formatDashboardMoney } from "views/admin/default/dashboardUtils";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "2026-03" -> "Mar 2026"
const monthHeading = (key) => `${MONTH_NAMES[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;

// Empty months stay blank so the months with sales stand out.
const amount = (value) => (value ? formatDashboardMoney(value, "") : "");

// pivot: { label, monthKeys, rows, monthTotals, grandTotal } from buildClientPivot
export default function RegionClientTable({ pivot }) {
  const muted = useColorModeValue("secondaryGray.600", "secondaryGray.400");
  const border = useColorModeValue("gray.200", "gray.700");
  const headBg = useColorModeValue("gray.50", "gray.700");
  const stickyBg = useColorModeValue("white", "gray.800");

  return (
    <Box mt={6}>
      <Text fontSize="sm" fontWeight="700" mb={2}>
        Sales by client, FY {pivot.label}
      </Text>
      {pivot.rows.length === 0 ? (
        <Text fontSize="sm" color={muted}>
          No client sales in this financial year.
        </Text>
      ) : (
        <TableContainer overflowX="auto">
          <Table size="sm" variant="simple">
            <Thead>
              <Tr>
                <Th bg={headBg} position="sticky" left={0} zIndex={1} borderColor={border}>
                  Client
                </Th>
                {pivot.monthKeys.map((key) => (
                  <Th key={key} isNumeric bg={headBg} borderColor={border}>
                    {monthHeading(key)}
                  </Th>
                ))}
                <Th isNumeric bg={headBg} borderColor={border}>
                  Grand Total
                </Th>
              </Tr>
            </Thead>
            <Tbody>
              {pivot.rows.map((row) => (
                <Tr key={row.id}>
                  <Td bg={stickyBg} position="sticky" left={0} borderColor={border}>
                    {row.client}
                  </Td>
                  {row.values.map((value, i) => (
                    <Td key={pivot.monthKeys[i]} isNumeric borderColor={border}>
                      {amount(value)}
                    </Td>
                  ))}
                  <Td isNumeric fontWeight="600" borderColor={border}>
                    {formatDashboardMoney(row.total, "")}
                  </Td>
                </Tr>
              ))}
            </Tbody>
            <Tfoot>
              <Tr fontWeight="700">
                <Td bg={headBg} position="sticky" left={0} borderColor={border}>
                  Grand Total
                </Td>
                {pivot.monthTotals.map((value, i) => (
                  <Td key={pivot.monthKeys[i]} isNumeric bg={headBg} borderColor={border}>
                    {amount(value)}
                  </Td>
                ))}
                <Td isNumeric bg={headBg} borderColor={border}>
                  {formatDashboardMoney(pivot.grandTotal, "")}
                </Td>
              </Tr>
            </Tfoot>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
}
