import React, { useEffect, useMemo, useState } from "react";
import {
  Badge,
  Box,
  Heading,
  Spinner,
  Table,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
} from "@chakra-ui/react";
import { getLedgerCosts } from "../../api/ledgerCost";
import { COST_COLUMNS } from "../../utils/ledgerColumns";
import { ledgerViewValue } from "../../utils/ledgerDisplay";
import { filterSoCosts, summarizeSoCosts } from "../../utils/ledgerSoCosts";

const COLUMN_KEYS = [
  "agent_label",
  "invoice_number",
  "date_agent_invoice",
  "currency_code",
  "currency_amount",
  "usd_cost",
  "date_due_agent",
  "date_agent_paid",
];

const columns = COLUMN_KEYS.map((key) => COST_COLUMNS.find((c) => c.key === key)).filter(Boolean);
const money = (n) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Booked cost of one Shipping Order, read from the Master Ledger cost list (GET /api/ledger/cost?sale_order_id=).
// Staff only: cost information is never shown in the client portal.
export default function ShippingOrderLedgerCosts({ soId, title = "Booked cost (Master Ledger)" }) {
  const [records, setRecords] = useState([]);
  const [isLoading, setIsLoading] = useState(soId != null && soId !== "");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    if (soId == null || soId === "") return undefined;
    setIsLoading(true);
    setError("");
    getLedgerCosts({ sale_order_id: soId, state: "active", page_size: "all" })
      .then((res) => {
        if (!cancelled) setRecords(filterSoCosts(res.data, soId));
      })
      .catch((err) => {
        if (cancelled) return;
        setRecords([]);
        setError(err?.response?.data?.message || err?.message || "Unable to load booked cost.");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [soId]);

  const totals = useMemo(() => summarizeSoCosts(records), [records]);

  if (soId == null || soId === "") return null;

  return (
    <Box>
      <Heading size="sm" mb={4}>
        {title}
      </Heading>
      {isLoading ? (
        <Spinner size="sm" color="blue.500" />
      ) : error ? (
        <Text color="red.500" fontSize="sm">
          {error}
        </Text>
      ) : records.length === 0 ? (
        <Text color="gray.400" fontSize="sm">
          No booked cost for this shipping order.
        </Text>
      ) : (
        <Box overflowX="auto">
          <Table size="sm" variant="simple">
            <Thead>
              <Tr>
                {columns.map((c) => (
                  <Th key={c.key} isNumeric={c.type === "number"}>
                    {c.label}
                  </Th>
                ))}
              </Tr>
            </Thead>
            <Tbody>
              {records.map((r) => (
                <Tr key={r.id}>
                  {columns.map((c) => (
                    <Td key={c.key} isNumeric={c.type === "number"}>
                      {ledgerViewValue(c, r) || "-"}
                      {c.key === "agent_label" && r.so_agent_mismatch === true ? (
                        <Badge ml={2} colorScheme="orange" variant="subtle" textTransform="none">
                          Differs from SO agent
                        </Badge>
                      ) : null}
                    </Td>
                  ))}
                </Tr>
              ))}
              <Tr fontWeight="700">
                <Td colSpan={5}>Total ({totals.count})</Td>
                <Td isNumeric>{money(totals.usdCost)}</Td>
                <Td colSpan={2} />
              </Tr>
            </Tbody>
          </Table>
        </Box>
      )}
    </Box>
  );
}
