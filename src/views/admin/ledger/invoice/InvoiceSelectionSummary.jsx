import React, { useEffect, useState } from "react";
import { Box, Flex, Spinner, Table, TableContainer, Tbody, Td, Text, Tfoot, Th, Thead, Tr } from "@chakra-ui/react";
import { getLedgerInvoiceSummary } from "api/ledgerInvoice";
import { formatCostNumber } from "../cost/ledgerCostUtils";

// Totals for the Invoice DB list filters (narrowed to the ticked rows when there are any): invoice count,
// total USD amount and balance, plus one line per currency (paid is only stored in the invoice currency).
// Bank Charges get their own column only when the matching invoices have any.
// Reloads whenever the filters or the selection change.
export default function InvoiceSelectionSummary({ ids, filters, hasFilters, borderColor }) {
  const [summary, setSummary] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const key = JSON.stringify([ids, filters]);
  const isActive = ids.length > 0 || Boolean(hasFilters);

  useEffect(() => {
    if (!isActive) {
      setSummary(null);
      setError("");
      return undefined;
    }
    let cancelled = false;
    setIsLoading(true);
    setError("");
    const timer = setTimeout(() => {
      getLedgerInvoiceSummary({ ids, filters })
        .then((result) => !cancelled && setSummary(result))
        .catch((err) => {
          if (cancelled) return;
          setSummary(null);
          setError(err?.message || "Failed to load the invoice totals");
        })
        .finally(() => !cancelled && setIsLoading(false));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!isActive) return null;

  const hasBankCharges = Boolean(summary?.total_bank_change_usd);

  return (
    <Box px={4} py={3} borderBottom="1px" borderColor={borderColor} fontSize="sm">
      <Flex align="center" gap={2} mb={1}>
        <Text fontWeight="600">{ids.length > 0 ? "Selected totals" : "Totals for all matching records"}</Text>
        {isLoading && <Spinner size="xs" />}
      </Flex>
      {error ? (
        <Text color="red.500">{error}</Text>
      ) : summary ? (
        <TableContainer>
            <Table size="sm" variant="simple" w="auto" sx={{ fontVariantNumeric: "tabular-nums" }}>
              <Thead>
                <Tr>
                  <Th pl={0}>Currency</Th>
                  <Th isNumeric>Invoices</Th>
                  <Th isNumeric>Amount</Th>
                  <Th isNumeric>Paid</Th>
                  <Th isNumeric>Balance</Th>
                  <Th isNumeric>USD amount</Th>
                  <Th isNumeric>USD balance</Th>
                  {hasBankCharges && <Th isNumeric>Bank Charges USD</Th>}
                </Tr>
              </Thead>
              <Tbody>
                {summary.by_currency.map((line) => (
                  <Tr key={line.currency}>
                    <Td pl={0} fontWeight="600">
                      {line.currency}
                    </Td>
                    <Td isNumeric>{line.count}</Td>
                    <Td isNumeric>{formatCostNumber(line.currency_amount, 2)}</Td>
                    <Td isNumeric>{formatCostNumber(line.client_amount_paid, 2)}</Td>
                    <Td isNumeric>{formatCostNumber(line.invoice_balance, 2)}</Td>
                    <Td isNumeric>{formatCostNumber(line.usd_amount, 2)}</Td>
                    <Td isNumeric>{formatCostNumber(line.usd_balance, 2)}</Td>
                    {hasBankCharges && <Td isNumeric>{formatCostNumber(line.bank_change_usd, 2)}</Td>}
                  </Tr>
                ))}
              </Tbody>
              <Tfoot>
                <Tr>
                  <Td pl={0} fontWeight="700">
                    Total
                  </Td>
                  <Td isNumeric fontWeight="700">
                    {summary.count}
                  </Td>
                  {/* Amounts in different currencies are not added up; only the USD columns have a total */}
                  <Td colSpan={3} />
                  <Td isNumeric fontWeight="700">
                    {formatCostNumber(summary.total_usd_amount, 2)}
                  </Td>
                  <Td isNumeric fontWeight="700">
                    {formatCostNumber(summary.total_usd_balance, 2)}
                  </Td>
                  {hasBankCharges && (
                    <Td isNumeric fontWeight="700">
                      {formatCostNumber(summary.total_bank_change_usd, 2)}
                    </Td>
                  )}
                </Tr>
              </Tfoot>
            </Table>
          </TableContainer>
      ) : null}
    </Box>
  );
}
