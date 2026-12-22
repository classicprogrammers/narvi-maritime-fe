import React, { useEffect, useState } from "react";
import { Box, Heading, SimpleGrid, Spinner, Text } from "@chakra-ui/react";
import { getLedgerSos } from "../../api/ledgerSo";
import { isSaleOrderId, isSoClosed, pickSoLedgerRow } from "../../utils/ledgerSoSummary";
import {
  extractApiMessage,
  formatCostNumber,
  formatProfitPercent,
} from "../../views/admin/ledger/so/ledgerSoUtils";

const amount = (value) =>
  value == null || value === false || value === "" ? "—" : formatCostNumber(value, 2);

// SO Ledger figures of one Shipping Order (staff only). The SO Ledger's so_status is the SO type, not the
// case status, so the status shown is the order's own.
export default function ShippingOrderSoNumbers({ soId, done, statusLabel }) {
  const [row, setRow] = useState(null);
  const [isLoading, setIsLoading] = useState(isSaleOrderId(soId));
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setRow(null);
    setError("");
    if (!isSaleOrderId(soId)) {
      setIsLoading(false);
      return undefined;
    }
    setIsLoading(true);
    getLedgerSos({ sale_order_id: soId })
      .then((res) => {
        if (!cancelled) setRow(pickSoLedgerRow(res.data, soId));
      })
      .catch((err) => {
        if (!cancelled) setError(extractApiMessage(err, "Unable to load SO numbers."));
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [soId]);

  const closed = isSoClosed(done);
  const profit = closed ? Number(row?.actual_profit) : 0;
  const profitColor = profit > 0 ? "green.600" : profit < 0 ? "red.500" : undefined;
  const figures = row
    ? [
        { label: "SO Status", value: statusLabel || "—" },
        { label: "T/O", value: amount(row.actual_sale) },
        { label: "Cost", value: closed ? amount(row.actual_cost) : "-" },
        { label: "Profit", value: closed ? amount(row.actual_profit) : "-", color: profitColor },
        { label: "Margin", value: closed ? formatProfitPercent(row.actual_profit_percentage) : "-", color: profitColor },
      ]
    : [];

  return (
    <Box>
      <Heading size="sm" mb={4}>
        SO Numbers (Master Ledger)
      </Heading>
      {isLoading ? (
        <Spinner size="sm" color="blue.500" />
      ) : error ? (
        <Text color="red.500" fontSize="sm">
          {error}
        </Text>
      ) : !row ? (
        <Text color="gray.400" fontSize="sm">
          No SO Ledger numbers for this shipping order.
        </Text>
      ) : (
        <SimpleGrid columns={{ base: 2, md: 5 }} spacing={4}>
          {figures.map((figure) => (
            <Box key={figure.label}>
              <Text fontSize="xs" fontWeight="600" color="gray.500" mb={1}>
                {figure.label}
              </Text>
              <Text fontSize="sm" fontWeight="700" color={figure.color}>
                {figure.value}
              </Text>
            </Box>
          ))}
        </SimpleGrid>
      )}
    </Box>
  );
}
