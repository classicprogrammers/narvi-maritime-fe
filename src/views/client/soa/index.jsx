import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Button,
  Flex,
  FormControl,
  FormLabel,
  Heading,
  Input,
  Select,
  SimpleGrid,
  Spinner,
  Table,
  TableContainer,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  useColorModeValue,
  useToast,
} from "@chakra-ui/react";
import { MdFileDownload, MdPictureAsPdf } from "react-icons/md";
import { getClientSoa } from "api/clientSoa";
import { usePortalClient } from "views/client/PortalClientContext";
import { downloadSoaExcel, downloadSoaPdf } from "views/admin/ledger/soa/soaExport";
import { formatDateDMY } from "utils/dateFormat";
import { getPortalApiErrorMessage } from "utils/portalClientSelection";
import { formatSoaMoney, isIsoDate } from "utils/soaReport";
import {
  buildClientSoaRows,
  clientSoaTotalFor,
  listClientSoaCurrencies,
  pickClientSoaCurrency,
} from "utils/clientSoa";

const todayIso = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
};

function TotalCard({ label, value, muted, cardBg, borderColor }) {
  return (
    <Box bg={cardBg} border="1px solid" borderColor={borderColor} borderRadius="16px" p={4}>
      <Text fontSize="xs" color={muted}>
        {label}
      </Text>
      <Text fontWeight="700" fontSize="lg">
        {value}
      </Text>
    </Box>
  );
}

function ClientSoa() {
  const toast = useToast();
  const cardBg = useColorModeValue("white", "navy.800");
  const borderColor = useColorModeValue("secondaryGray.200", "whiteAlpha.200");
  const headingColor = useColorModeValue("navy.700", "white");
  const muted = useColorModeValue("secondaryGray.700", "secondaryGray.600");
  const { selectedClient, selectedClientId } = usePortalClient();
  const clientName = selectedClient?.name || "";

  const [asOfDate, setAsOfDate] = useState(todayIso);
  const [currency, setCurrency] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  // base: all currencies (gives the currency list and totals, which the backend computes over every invoice)
  const [base, setBase] = useState(null);
  // perCurrency: rows of one currency, fetched only when base is cut at the backend row cap
  const [perCurrency, setPerCurrency] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
  const requestIdRef = useRef(0);
  const currencyRequestIdRef = useRef(0);

  const loadReport = useCallback(async () => {
    if (!isIsoDate(asOfDate)) return;
    const requestId = ++requestIdRef.current;
    currencyRequestIdRef.current += 1;
    setIsLoading(true);
    setError("");
    // Drop the old report first: rows must never be shown or downloaded under another client's name.
    setBase(null);
    setPerCurrency(null);
    try {
      const result = await getClientSoa({ date: asOfDate });
      if (requestId !== requestIdRef.current) return;
      setBase(result);
      setCurrency((current) => pickClientSoaCurrency(listClientSoaCurrencies(result.totals), current));
    } catch (loadError) {
      if (requestId !== requestIdRef.current) return;
      setBase(null);
      setError(getPortalApiErrorMessage(loadError, "Failed to load the statement of account."));
    } finally {
      if (requestId === requestIdRef.current) setIsLoading(false);
    }
  }, [asOfDate]);

  // selectedClientId in the deps: the portal client is attached to the request, so reload when it changes.
  useEffect(() => {
    if (selectedClientId == null) return;
    loadReport();
  }, [loadReport, selectedClientId]);

  // The backend caps rows per request but filters by currency first: when the all-currency list is cut,
  // ask for the chosen currency alone so its rows are never cut short by another currency.
  const needsCurrencyFetch = base?.truncated === true && Boolean(currency);
  useEffect(() => {
    setPerCurrency(null);
    if (!needsCurrencyFetch) return undefined;
    const requestId = ++currencyRequestIdRef.current;
    const baseRequestId = requestIdRef.current;
    setIsLoading(true);
    getClientSoa({ date: asOfDate, currency })
      .then((result) => {
        if (requestId !== currencyRequestIdRef.current || baseRequestId !== requestIdRef.current) return;
        setPerCurrency(result);
      })
      .catch((loadError) => {
        if (requestId !== currencyRequestIdRef.current) return;
        setError(getPortalApiErrorMessage(loadError, "Failed to load the statement of account."));
      })
      .finally(() => {
        if (requestId === currencyRequestIdRef.current) setIsLoading(false);
      });
    return () => {
      currencyRequestIdRef.current += 1;
    };
  }, [needsCurrencyFetch, currency, asOfDate, base]);

  // Rows come from the per-currency response when the base list was cut; totals always from the base.
  const report = needsCurrencyFetch ? perCurrency : base;
  const currencies = useMemo(() => listClientSoaCurrencies(base?.totals), [base]);
  const rows = useMemo(
    () => buildClientSoaRows(report?.invoices, { currency, clientName }),
    [report, currency, clientName]
  );
  const total = clientSoaTotalFor(base?.totals, currency);
  // Incomplete only if the rows we actually show were cut (the per-currency response can be cut too).
  const truncated = report?.truncated === true;

  const runExport = async (kind) => {
    if (!rows.length || !currency) return;
    setIsExporting(true);
    try {
      const args = { rows, currency, asOfDate: report?.asAtDate || asOfDate, clientName };
      if (kind === "pdf") await downloadSoaPdf(args);
      else downloadSoaExcel(args);
    } catch (exportError) {
      toast({
        title: "Download failed",
        description: exportError?.message || "Could not create the file.",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setIsExporting(false);
    }
  };

  const pageTitle = clientName ? `SOA - ${clientName}` : "SOA";

  return (
    <Box>
      <Heading fontSize={{ base: "20px", md: "24px" }} lineHeight={{ base: "28px", md: "32px" }} color={headingColor}>
        {pageTitle}
      </Heading>
      <Text mt={1} mb={5} fontSize="sm" color={muted}>
        Statement of account: your open invoices up to the chosen date.
      </Text>

      <Flex gap={4} wrap="wrap" align="flex-end" mb={2}>
        <FormControl w={{ base: "100%", md: "200px" }}>
          <FormLabel fontSize="sm">As at date</FormLabel>
          <Input
            type="date"
            value={asOfDate}
            onChange={(event) => setAsOfDate(event.target.value)}
            borderRadius="12px"
            fontSize="sm"
          />
        </FormControl>
        <FormControl w={{ base: "100%", md: "160px" }} isDisabled={currencies.length === 0}>
          <FormLabel fontSize="sm">Currency</FormLabel>
          <Select value={currency} onChange={(event) => setCurrency(event.target.value)} borderRadius="12px" fontSize="sm">
            {currencies.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </Select>
        </FormControl>
        <Button
          leftIcon={<MdPictureAsPdf />}
          variant="outline"
          onClick={() => runExport("pdf")}
          isDisabled={isLoading || !rows.length || truncated}
          isLoading={isExporting}
        >
          PDF
        </Button>
        <Button
          leftIcon={<MdFileDownload />}
          variant="outline"
          onClick={() => runExport("excel")}
          isDisabled={isLoading || !rows.length || truncated || isExporting}
        >
          Excel
        </Button>
      </Flex>
      {(report || base)?.balanceNote && (
        <Text fontSize="xs" color={muted} mb={4}>
          {(report || base).balanceNote}
        </Text>
      )}

      {error && (
        <Alert status="error" borderRadius="12px" mb={4}>
          <AlertIcon />
          {error}
        </Alert>
      )}
      {truncated && (
        <Alert status="warning" borderRadius="12px" mb={4}>
          <AlertIcon />
          Showing the first {report.count} of {report.totalCount} invoices. Choose an earlier as-at date to see fewer
          invoices; downloads are disabled until the list is complete.
        </Alert>
      )}

      {isLoading && (
        <Flex align="center" gap={2} mb={4}>
          <Spinner size="sm" />
          <Text color={muted} fontSize="sm">
            Loading statement...
          </Text>
        </Flex>
      )}

      {total && (
        <SimpleGrid columns={{ base: 2, md: 4 }} spacing={4} mb={4}>
          <TotalCard label="Open invoices" value={total.invoiceCount} muted={muted} cardBg={cardBg} borderColor={borderColor} />
          {total.creditNoteCount > 0 && (
            <TotalCard label="Open credit notes" value={total.creditNoteCount} muted={muted} cardBg={cardBg} borderColor={borderColor} />
          )}
          <TotalCard label={`Invoice amount (${currency})`} value={formatSoaMoney(total.invoiceAmount)} muted={muted} cardBg={cardBg} borderColor={borderColor} />
          <TotalCard label={`Balance (${currency})`} value={formatSoaMoney(total.balance)} muted={muted} cardBg={cardBg} borderColor={borderColor} />
          <TotalCard label={`Overdue balance (${currency})`} value={formatSoaMoney(total.overdueBalance)} muted={muted} cardBg={cardBg} borderColor={borderColor} />
        </SimpleGrid>
      )}

      {!isLoading && !error && report && rows.length === 0 && (
        <Text color={muted} fontSize="sm">
          No open invoices up to this date.
        </Text>
      )}

      {rows.length > 0 && (
        <TableContainer bg={cardBg} border="1px solid" borderColor={borderColor} borderRadius="16px">
          <Table size="sm" variant="simple">
            <Thead>
              <Tr>
                <Th>Date Invoice</Th>
                <Th>Invoice Number</Th>
                <Th>Customer Billing Ref.</Th>
                <Th>Vessel</Th>
                <Th>Date Due</Th>
                <Th isNumeric>Invoice Amount</Th>
                <Th isNumeric>Account Balance</Th>
                <Th>Overdue</Th>
              </Tr>
            </Thead>
            <Tbody>
              {rows.map((row) => (
                <Tr key={row.id ?? `${row.invoiceNumber}-${row.dateInvoice}`}>
                  <Td>{row.dateInvoice ? formatDateDMY(row.dateInvoice) : "-"}</Td>
                  <Td>{row.invoiceNumber || "-"}</Td>
                  <Td>{row.billingRef || "-"}</Td>
                  <Td>{row.vesselName || "-"}</Td>
                  <Td>{row.dateDue ? formatDateDMY(row.dateDue) : "-"}</Td>
                  <Td isNumeric>{formatSoaMoney(row.amount)}</Td>
                  <Td isNumeric>{formatSoaMoney(row.balance)}</Td>
                  <Td>
                    {row.daysOverdue > 0 ? <Badge colorScheme="red">{row.daysOverdue} days</Badge> : "-"}
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
}

export default ClientSoa;
