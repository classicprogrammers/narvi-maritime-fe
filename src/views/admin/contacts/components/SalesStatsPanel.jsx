import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  HStack,
  Icon,
  IconButton,
  SimpleGrid,
  Table,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  useColorModeValue,
} from "@chakra-ui/react";
import { MdClose } from "react-icons/md";

import Card from "components/card/Card";
import SearchableSelect from "components/forms/SearchableSelect";
import DmyDateInput, { normalizeToIsoDate } from "components/forms/DmyDateInput";
import { getClientSalesStats } from "api/clientSales";
import { useMasterData } from "hooks/useMasterData";
import { buildSalesStatsParams, formatConversionRate } from "utils/salesNotes";

/** Quotations per client and how many turned into shipments (backend: GET /api/client/sales/stats). */
export default function SalesStatsPanel() {
  const { clients, vessels } = useMasterData();
  const [clientId, setClientId] = useState("");
  const [vesselId, setVesselId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [stats, setStats] = useState({ data: [], totals: null });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const requestIdRef = useRef(0);

  const textColor = useColorModeValue("secondaryGray.900", "white");
  const muted = useColorModeValue("gray.500", "gray.400");
  const borderColor = useColorModeValue("gray.200", "whiteAlpha.200");
  const inputBg = useColorModeValue("white", "navy.900");
  const inputText = useColorModeValue("gray.700", "gray.100");
  const headerBg = useColorModeValue("gray.50", "gray.700");

  const clientOptions = useMemo(
    () =>
      (Array.isArray(clients) ? clients : []).map((c) => ({
        ...c,
        name: c.name || c.client_code || `Client ${c.id}`,
      })),
    [clients]
  );
  const vesselOptions = useMemo(
    () =>
      (Array.isArray(vessels) ? vessels : []).map((v) => ({ ...v, name: v.name || `Vessel ${v.id}` })),
    [vessels]
  );

  const params = useMemo(
    () => buildSalesStatsParams({ clientId, vesselId, dateFrom, dateTo, category: "quotation" }),
    [clientId, vesselId, dateFrom, dateTo]
  );

  useEffect(() => {
    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    setError("");
    getClientSalesStats(params)
      .then((res) => {
        if (requestId === requestIdRef.current) setStats(res);
      })
      .catch((err) => {
        if (requestId !== requestIdRef.current) return;
        setStats({ data: [], totals: null });
        setError(err?.response?.data?.message || err?.message || "Failed to load statistics");
      })
      .finally(() => {
        if (requestId === requestIdRef.current) setIsLoading(false);
      });
  }, [params]);

  const dateField = (label, value, onChange) => (
    <Box minW="170px">
      <Text fontSize="xs" color={muted} mb={1}>
        {label}
      </Text>
      <HStack spacing={1}>
        <DmyDateInput
          value={value}
          onChange={(v) => onChange(normalizeToIsoDate(v))}
          iconColor={muted}
          bg={inputBg}
          color={inputText}
          fontSize="sm"
          border="2px"
          borderColor={borderColor}
          borderRadius="8px"
        />
        {value ? (
          <IconButton
            aria-label={`Clear ${label}`}
            size="xs"
            variant="ghost"
            icon={<Icon as={MdClose} />}
            onClick={() => onChange("")}
          />
        ) : null}
      </HStack>
    </Box>
  );

  const select = (label, value, onChange, options, placeholder) => (
    <Box minW="220px" flex="1">
      <Text fontSize="xs" color={muted} mb={1}>
        {label}
      </Text>
      <HStack spacing={1}>
        <Box flex="1">
          <SearchableSelect
            value={value}
            onChange={(v) => onChange(v ?? "")}
            options={options}
            placeholder={placeholder}
            size="md"
            bg={inputBg}
            color={inputText}
            borderColor={borderColor}
          />
        </Box>
        {value ? (
          <IconButton
            aria-label={`Clear ${label}`}
            size="xs"
            variant="ghost"
            icon={<Icon as={MdClose} />}
            onClick={() => onChange("")}
          />
        ) : null}
      </HStack>
    </Box>
  );

  const totals = stats.totals;
  const tiles = totals
    ? [
        ["Quotations", totals.total],
        ["Converted to shipment", totals.converted],
        ["Not converted", totals.not_converted],
        ["Conversion rate", formatConversionRate(totals.conversion_rate)],
      ]
    : [];

  const clientName = (row) =>
    clientOptions.find((c) => String(c.id) === String(row.client_id))?.name || row.client_code || "-";

  return (
    <Card direction="column" w="100%" p="24px">
      <Text color={textColor} fontSize="22px" fontWeight="700" mb={1}>
        Quotation statistics
      </Text>
      <Text fontSize="sm" color={muted} mb={5}>
        A quotation counts as converted when it has an SO number (or is linked to a shipping order).
      </Text>

      <HStack spacing={5} flexWrap="wrap" align="flex-end" mb={6}>
        {select("Client", clientId, setClientId, clientOptions, "All clients")}
        {select("Vessel", vesselId, setVesselId, vesselOptions, "All vessels")}
        {dateField("Entry date from", dateFrom, setDateFrom)}
        {dateField("Entry date to", dateTo, setDateTo)}
      </HStack>

      {error ? (
        <Text color="red.500" fontSize="sm" role="alert">
          {error}
        </Text>
      ) : isLoading ? (
        <Text color={muted} fontSize="sm">
          Loading statistics...
        </Text>
      ) : (
        <>
          <SimpleGrid columns={{ base: 2, md: 4 }} spacing={4} mb={6}>
            {tiles.map(([label, value]) => (
              <Box key={label} border="1px" borderColor={borderColor} borderRadius="12px" p={4}>
                <Text fontSize="xs" color={muted}>
                  {label}
                </Text>
                <Text fontSize="2xl" fontWeight="700" color={textColor}>
                  {value}
                </Text>
              </Box>
            ))}
          </SimpleGrid>
          <Box overflowX="auto" border="1px" borderColor={borderColor} borderRadius="12px">
            <Table size="sm" variant="unstyled">
              <Thead bg={headerBg}>
                <Tr>
                  {["Client", "Client code", "Quotations", "Converted", "Not converted", "Rate"].map((h) => (
                    <Th key={h} py="12px" px="16px" fontSize="12px" color={muted}>
                      {h}
                    </Th>
                  ))}
                </Tr>
              </Thead>
              <Tbody>
                {stats.data.length === 0 ? (
                  <Tr>
                    <Td colSpan={6} textAlign="center" py="32px" color={muted}>
                      No quotations match these filters.
                    </Td>
                  </Tr>
                ) : (
                  stats.data.map((row) => (
                    <Tr key={row.client_id} borderTop="1px" borderColor={borderColor}>
                      <Td px="16px">{clientName(row)}</Td>
                      <Td px="16px">{row.client_code || "-"}</Td>
                      <Td px="16px">{row.total}</Td>
                      <Td px="16px">{row.converted}</Td>
                      <Td px="16px">{row.not_converted}</Td>
                      <Td px="16px">{formatConversionRate(row.conversion_rate)}</Td>
                    </Tr>
                  ))
                )}
              </Tbody>
            </Table>
          </Box>
        </>
      )}
    </Card>
  );
}
