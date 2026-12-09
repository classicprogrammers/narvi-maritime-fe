import React, { useEffect, useState } from "react";
import { Box, Flex, Spinner, Text } from "@chakra-ui/react";
import { getLedgerInvoiceSummary } from "api/ledgerInvoice";
import { formatCostNumber } from "../cost/ledgerCostUtils";

// Totals for the Invoice DB list filters (narrowed to the ticked rows when there are any): invoice count,
// total USD amount and balance, plus one line per currency (paid is only stored in the invoice currency).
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

  return (
    <Box px={4} py={3} borderBottom="1px" borderColor={borderColor} fontSize="sm">
      <Flex align="center" gap={2} mb={1}>
        <Text fontWeight="600">{ids.length > 0 ? "Selected totals" : "Totals for all matching records"}</Text>
        {isLoading && <Spinner size="xs" />}
      </Flex>
      {error ? (
        <Text color="red.500">{error}</Text>
      ) : summary ? (
        <>
          {summary.by_currency.map((line) => (
            <Flex key={line.currency} gap={4} wrap="wrap" sx={{ fontVariantNumeric: "tabular-nums" }}>
              <Text fontWeight="600" minW="48px">
                {line.currency}
              </Text>
              <Text>{line.count} invoice(s)</Text>
              <Text>Amount: {formatCostNumber(line.currency_amount, 2)}</Text>
              <Text>Paid: {formatCostNumber(line.client_amount_paid, 2)}</Text>
              <Text>Balance: {formatCostNumber(line.invoice_balance, 2)}</Text>
              <Text>USD: {formatCostNumber(line.usd_amount, 2)}</Text>
            </Flex>
          ))}
          <Text mt={1} fontWeight="600" sx={{ fontVariantNumeric: "tabular-nums" }}>
            {summary.count} invoice(s) · Total USD amount: {formatCostNumber(summary.total_usd_amount, 2)} · Total USD
            balance: {formatCostNumber(summary.total_usd_balance, 2)}
            {summary.mixed_currencies ? " (mixed currencies)" : ""}
          </Text>
        </>
      ) : null}
    </Box>
  );
}
