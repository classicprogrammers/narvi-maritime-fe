import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  Badge,
  Box,
  Button,
  Checkbox,
  Collapse,
  Flex,
  FormControl,
  FormLabel,
  Heading,
  HStack,
  Icon,
  IconButton,
  Input,
  InputGroup,
  InputLeftElement,
  InputRightElement,
  Select,
  SimpleGrid,
  Spinner,
  Switch,
  Table,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tooltip,
  Tr,
  VStack,
  useColorModeValue,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import {
  MdAdd,
  MdClear,
  MdDateRange,
  MdBlock,
  MdDescription,
  MdEdit,
  MdFilterList,
  MdSearch,
  MdVisibility,
} from "react-icons/md";
import { useHistory } from "react-router-dom";
import {
  bulkUpdateLedgerInvoices,
  cancelLedgerInvoice,
  getLedgerInvoiceById,
  downloadLedgerInvoiceFileApi,
  getLedgerInvoices,
  uploadLedgerInvoiceFiles,
} from "api/ledgerInvoice";
import LedgerInvoiceFilesCell from "components/ledger/LedgerInvoiceFilesCell";
import { filesToShippingAttachments } from "utils/shippingOrderAttachments";
import { useInvoiceFilePreview } from "hooks/useLedgerFilePreview";
import { invoiceFilesOf, saveDownloadedFile } from "utils/ledgerEconomy";
import InvoiceSelectionSummary from "./InvoiceSelectionSummary";
import { useMasterData } from "hooks/useMasterData";
import useLedgerIssuerOptions from "hooks/useLedgerIssuerOptions";
import { useSaveWithDraft } from "hooks/useSaveWithDraft";
import { ledgerBulkRecordId } from "utils/ledgerBulkDraft";
import { buildChunkedBulkRetryRequests, runBulkInChunks, throwIfAllFailed } from "utils/ledgerBulkChunks";
import { LEDGER_FETCH_ALL_MAX, LEDGER_SELECTION_MAX } from "utils/ledgerSelection";
import { getCached, MASTER_KEYS } from "utils/masterDataCache";
import SearchableSelect from "components/forms/SearchableSelect";
import LedgerBulkEditModal from "components/ledger/LedgerBulkEditModal";
import LedgerExportButton from "components/ledger/LedgerExportButton";
import { INVOICE_EXPORT_COLUMNS } from "utils/ledgerExcel";
import LedgerFetchAllSwitch from "components/ledger/LedgerFetchAllSwitch";
import LedgerSelectAllButton from "components/ledger/LedgerSelectAllButton";
import useLedgerSelectAll from "hooks/useLedgerSelectAll";
import LedgerRecordViewModal from "components/ledger/LedgerRecordViewModal";
import LedgerInvoiceViewFiles from "components/ledger/LedgerInvoiceViewFiles";
import LedgerDateRangeFilterModal from "components/ledger/LedgerDateRangeFilterModal";
import LedgerSortableHeader from "components/ledger/LedgerSortableHeader";
import { buildBulkUpdatePayload, validateBulkSelection } from "utils/ledgerBulkEdit";
import {
  buildLedgerEditPath,
  LEDGER_EDIT_MAX_ROWS,
  readLedgerEditView,
  validateEditSelection,
} from "utils/ledgerEditNav";
import { INVOICE_COLUMNS, mergeServerColumns, moveColumnsToEnd, placeColumnAfter, toInvoiceListColumns, withRequiredColumns } from "utils/ledgerColumns";
import { isLedgerCancelled, SO_DONE_STATUS_OPTIONS, soDoneStatusColor, soDoneStatusLabel } from "utils/ledgerDisplay";
import {
  buildDateRangeParams,
  countActiveDateRanges,
  DEFAULT_LEDGER_SORT,
  INVOICE_DATE_FILTER_FIELDS,
  isSortableKey,
  nextSortState,
  sanitizeDateRanges,
} from "utils/ledgerListQuery";
import {
  bizCategoryDisplay,
  extractApiMessage,
  formatCostDate,
  formatCostNumber,
  getMany2oneName,
  gstOutputDisplay,
  INVOICE_BULK_FIELDS_UI,
  normalizeInvoiceBulkValues,
  PAYMENT_STATUS_OPTIONS,
  paymentStatusDisplay,
} from "./ledgerInvoiceUtils";
import { formatDateDMY } from "utils/dateFormat";

const INVOICE_LIST_STORAGE_KEY = "narvi_invoice_list_state";
const SELECT_COL_W = 44;
const LEDGER_INVOICE_BASE = "/admin/ledger/invoice";

// Excel export cells whose field differs from the column key
const INVOICE_EXPORT_OVERRIDES = {
  currency_code: (row) => row.currency_code || getMany2oneName(row.currency_id),
};

const defaultInvoiceListState = {
  searchValue: "",
  soNumber: "",
  invoiceNumber: "",
  clientId: "",
  issuedById: "",
  issuedByName: "",
  destination: "",
  paymentStatus: "",
  soDoneStatus: "",
  clientCaseRef: "",
  dateRanges: {},
  sortBy: DEFAULT_LEDGER_SORT.sortBy,
  sortOrder: DEFAULT_LEDGER_SORT.sortOrder,
  page: 1,
  pageSize: 50,
  fetchAll: false,
  showAdvancedFilters: false,
};

function readPersistedInvoiceListState() {
  try {
    const raw = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(INVOICE_LIST_STORAGE_KEY) : null;
    if (!raw) return { ...defaultInvoiceListState };
    const parsed = JSON.parse(raw);
    const merged = { ...defaultInvoiceListState, ...(parsed && typeof parsed === "object" ? parsed : {}) };
    merged.dateRanges = sanitizeDateRanges(merged.dateRanges, INVOICE_DATE_FILTER_FIELDS);
    if (!isSortableKey("invoice", merged.sortBy) || !["asc", "desc"].includes(merged.sortOrder)) {
      merged.sortBy = DEFAULT_LEDGER_SORT.sortBy;
      merged.sortOrder = DEFAULT_LEDGER_SORT.sortOrder;
    }
    return merged;
  } catch (error) {
    return { ...defaultInvoiceListState };
  }
}

function writePersistedInvoiceListState(state) {
  try {
    sessionStorage.setItem(INVOICE_LIST_STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    // Ignore storage failures.
  }
}

function prettyInvoiceDate(value) {
  const raw = formatCostDate(value);
  if (!raw || raw === "-") return "";
  const parts = raw.split("-");
  if (parts.length !== 3) return raw;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(dt.getTime())) return raw;
  return formatDateDMY(dt);
}

function TruncatedText({ value, maxW = "160px", fontWeight, color, fontSize = "sm", wrap = false }) {
  const text = value == null || value === false || value === "" ? "" : String(value);
  const isEmpty = !text;
  const display = isEmpty ? "—" : text;
  return (
    <Tooltip label={text} isDisabled={isEmpty || text.length < 14} openDelay={250} hasArrow placement="top">
      <Text
        fontSize={fontSize}
        fontWeight={fontWeight}
        color={isEmpty ? "gray.400" : color}
        maxW={maxW}
        noOfLines={wrap ? undefined : 1}
        whiteSpace={wrap ? "normal" : undefined}
        wordBreak={wrap ? "break-word" : undefined}
        cursor={!isEmpty && text.length >= 14 ? "help" : "default"}
      >
        {display}
      </Text>
    </Tooltip>
  );
}

export default function LedgerInvoice() {
  const toast = useToast();
  const { saveWithDraft } = useSaveWithDraft();
  const history = useHistory();
  const { refreshClients, refreshDestinations, refreshCurrencies } = useMasterData();
  const savedState = useRef(readPersistedInvoiceListState()).current;
  const [currencies, setCurrencies] = useState(() => getCached(MASTER_KEYS.CURRENCIES) ?? []);
  const [clients, setClients] = useState(() => getCached(MASTER_KEYS.CLIENTS) ?? []);
  const [destinations, setDestinations] = useState(() => getCached(MASTER_KEYS.DESTINATIONS) ?? []);
  const [records, setRecords] = useState([]);
  const [serverColumns, setServerColumns] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [searchValue, setSearchValue] = useState(savedState.searchValue);
  const [searchQuery, setSearchQuery] = useState(String(savedState.searchValue || "").trim());
  const [soNumber, setSoNumber] = useState(savedState.soNumber);
  const [soNumberQuery, setSoNumberQuery] = useState(String(savedState.soNumber || "").trim());
  const [invoiceNumber, setInvoiceNumber] = useState(savedState.invoiceNumber);
  const [invoiceNumberQuery, setInvoiceNumberQuery] = useState(String(savedState.invoiceNumber || "").trim());
  const [clientId, setClientId] = useState(savedState.clientId);
  const [issuedById, setIssuedById] = useState(savedState.issuedById);
  const [issuedByName, setIssuedByName] = useState(savedState.issuedByName);
  const issuers = useLedgerIssuerOptions();
  const pinIssuer = issuers.pin;
  const [destination, setDestination] = useState(savedState.destination);
  const [destinationQuery, setDestinationQuery] = useState(String(savedState.destination || "").trim());
  const [paymentStatus, setPaymentStatus] = useState(savedState.paymentStatus);
  const [soDoneStatus, setSoDoneStatus] = useState(savedState.soDoneStatus);
  const [clientCaseRef, setClientCaseRef] = useState(savedState.clientCaseRef);
  const [clientCaseRefQuery, setClientCaseRefQuery] = useState(String(savedState.clientCaseRef || "").trim());
  const [dateRanges, setDateRanges] = useState(savedState.dateRanges);
  const [sortBy, setSortBy] = useState(savedState.sortBy);
  const [sortOrder, setSortOrder] = useState(savedState.sortOrder);
  const [selectedIds, setSelectedIds] = useState([]);
  const [isBulkSubmitting, setIsBulkSubmitting] = useState(false);
  const [bulkProgress, setBulkProgress] = useState(null);
  const [viewRow, setViewRow] = useState(null);
  const [showCancelled, setShowCancelled] = useState(false);
  const [bulkError, setBulkError] = useState("");
  const [dateError, setDateError] = useState("");
  const lastGoodSortRef = useRef({ sortBy: savedState.sortBy, sortOrder: savedState.sortOrder });
  const dateApplyRef = useRef(null);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(savedState.showAdvancedFilters);
  const [page, setPage] = useState(savedState.page);
  const [pageSize, setPageSize] = useState(savedState.pageSize);
  // Fetch all: one page_size "all" request (only with a filter, see useAll); remembered for the session
  const [fetchAll, setFetchAll] = useState(Boolean(savedState.fetchAll));
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);
  const [deleteId, setDeleteId] = useState(null);

  const { isOpen: isDeleteOpen, onOpen: onDeleteOpen, onClose: onDeleteClose } = useDisclosure();
  const { isOpen: isBulkOpen, onOpen: onBulkOpen, onClose: onBulkClose } = useDisclosure();
  const { isOpen: isDateOpen, onOpen: onDateOpen, onClose: onDateClose } = useDisclosure();
  const cancelDeleteRef = useRef(null);

  const pageBg = useColorModeValue("gray.50", "gray.900");
  const cardBg = useColorModeValue("white", "gray.800");
  const borderColor = useColorModeValue("gray.200", "gray.700");
  const inputBg = useColorModeValue("white", "gray.700");
  const hoverBg = useColorModeValue("blue.50", "blue.900");
  const searchIconColor = useColorModeValue("gray.400", "gray.500");
  const tableHeaderBg = useColorModeValue("gray.50", "gray.700");
  const tableRowBg = useColorModeValue("white", "gray.800");
  const tableRowBgAlt = useColorModeValue("gray.50", "whiteAlpha.50");
  const tableBorderColor = useColorModeValue("gray.200", "whiteAlpha.200");
  const headerColor = useColorModeValue("gray.500", "gray.400");
  const soColor = useColorModeValue("blue.700", "blue.200");
  const mutedColor = useColorModeValue("gray.500", "gray.400");

  const activeDateCount = countActiveDateRanges(dateRanges, INVOICE_DATE_FILTER_FIELDS);
  const advancedFilterCount =
    [soNumber, invoiceNumber, clientId, issuedById, destination, paymentStatus, soDoneStatus, clientCaseRef].filter(
      (value) => value != null && String(value).trim() !== ""
    ).length + activeDateCount;
  const hasAdvancedFilters = advancedFilterCount > 0;
  // Fetch all only counts while a filter or search is applied
  const useAll = fetchAll && (hasAdvancedFilters || searchQuery !== "");

  const loadRecords = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getLedgerInvoices({
        page,
        page_size: useAll ? "all" : pageSize,
        search: searchQuery,
        so_number: soNumberQuery,
        invoice_number: invoiceNumberQuery,
        client_id: clientId,
        issued_by_id: issuedById,
        destination: destinationQuery,
        payment_status: paymentStatus,
        so_done_status: soDoneStatus,
        client_case_invoice_ref: clientCaseRefQuery,
        state: showCancelled ? "all" : "active",
        sort_by: sortBy,
        sort_order: sortOrder,
        ...buildDateRangeParams(dateRanges, INVOICE_DATE_FILTER_FIELDS),
      });
      setRecords(Array.isArray(data.data) ? data.data : []);
      if (Array.isArray(data.columns) && data.columns.length) setServerColumns(data.columns);
      setTotalCount(data.total_count || 0);
      if (useAll && (data.truncated || Number(data.total_count) > LEDGER_FETCH_ALL_MAX)) {
        setFetchAll(false);
        toast({
          title: `Too many matching records (${Number(data.total_count).toLocaleString()}). Fetch all is off, narrow the filters.`,
          status: "warning",
          duration: 6000,
          isClosable: true,
        });
      }
      setTotalPages(data.total_pages || 0);
      setHasNext(Boolean(data.has_next));
      setHasPrevious(Boolean(data.has_previous));
      // The server is the truth for the applied sort
      const appliedSortBy = data.sort_by && isSortableKey("invoice", data.sort_by) ? data.sort_by : sortBy;
      const appliedSortOrder = data.sort_order === "asc" || data.sort_order === "desc" ? data.sort_order : sortOrder;
      lastGoodSortRef.current = { sortBy: appliedSortBy, sortOrder: appliedSortOrder };
      if (appliedSortBy !== sortBy) setSortBy(appliedSortBy);
      if (appliedSortOrder !== sortOrder) setSortOrder(appliedSortOrder);
      if (dateApplyRef.current) {
        dateApplyRef.current = null;
        setDateError("");
        onDateClose();
      }
    } catch (error) {
      const message = extractApiMessage(error, "Failed to load invoice records.");
      toast({
        title: "Error",
        description: message,
        status: "error",
        duration: 5000,
        isClosable: true,
      });
      // Keep the date modal open with the server message and go back to the previous filters
      if (dateApplyRef.current) {
        const previous = dateApplyRef.current.previous;
        dateApplyRef.current = null;
        setDateError(message);
        setDateRanges(previous);
      }
      if (useAll) setFetchAll(false);
      // Restore the previous sort if the request failed
      const lastGood = lastGoodSortRef.current;
      if (lastGood.sortBy !== sortBy || lastGood.sortOrder !== sortOrder) {
        setSortBy(lastGood.sortBy);
        setSortOrder(lastGood.sortOrder);
      }
      setRecords([]);
      setTotalCount(0);
      setTotalPages(0);
      setHasNext(false);
      setHasPrevious(false);
    } finally {
      setIsLoading(false);
    }
  }, [
    page,
    pageSize,
    useAll,
    searchQuery,
    soNumberQuery,
    invoiceNumberQuery,
    clientId,
    issuedById,
    destinationQuery,
    paymentStatus,
    soDoneStatus,
    clientCaseRefQuery,
    showCancelled,
    sortBy,
    sortOrder,
    dateRanges,
    onDateClose,
    toast,
  ]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([refreshClients(), refreshDestinations(), refreshCurrencies()])
      .then(([clientList, destinationList, currencyList]) => {
        if (cancelled) return;
        setCurrencies(Array.isArray(currencyList) ? currencyList : getCached(MASTER_KEYS.CURRENCIES) ?? []);
        setClients(Array.isArray(clientList) ? clientList : getCached(MASTER_KEYS.CLIENTS) ?? []);
        setDestinations(
          Array.isArray(destinationList) ? destinationList : getCached(MASTER_KEYS.DESTINATIONS) ?? []
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [refreshClients, refreshDestinations, refreshCurrencies]);

  useEffect(() => {
    writePersistedInvoiceListState({
      searchValue,
      soNumber,
      invoiceNumber,
      clientId,
      issuedById,
      issuedByName,
      destination,
      paymentStatus,
      soDoneStatus,
      clientCaseRef,
      dateRanges,
      sortBy,
      sortOrder,
      page,
      pageSize,
      fetchAll,
      showAdvancedFilters,
    });
  }, [
    searchValue,
    soNumber,
    invoiceNumber,
    clientId,
    issuedById,
    issuedByName,
    destination,
    paymentStatus,
    soDoneStatus,
    clientCaseRef,
    dateRanges,
    sortBy,
    sortOrder,
    page,
    pageSize,
    fetchAll,
    showAdvancedFilters,
  ]);

  // Fetch all switches off by itself when the filters are cleared
  useEffect(() => {
    if (fetchAll && !hasAdvancedFilters && searchQuery === "") setFetchAll(false);
  }, [fetchAll, hasAdvancedFilters, searchQuery]);

  // Selection is cleared on any search, filter or sort change
  const dateRangesKey = JSON.stringify(dateRanges);
  useEffect(() => {
    setSelectedIds([]);
  }, [
    searchQuery,
    soNumberQuery,
    invoiceNumberQuery,
    clientId,
    issuedById,
    destinationQuery,
    paymentStatus,
    soDoneStatus,
    clientCaseRefQuery,
    dateRangesKey,
    showCancelled,
    sortBy,
    sortOrder,
  ]);

  const isFirstSearchRun = useRef(true);
  useEffect(() => {
    if (isFirstSearchRun.current) {
      isFirstSearchRun.current = false;
      return;
    }
    const timer = setTimeout(() => {
      setSearchQuery(searchValue.trim());
      setSoNumberQuery(soNumber.trim());
      setInvoiceNumberQuery(invoiceNumber.trim());
      setDestinationQuery(destination.trim());
      setClientCaseRefQuery(clientCaseRef.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchValue, soNumber, invoiceNumber, destination, clientCaseRef]);

  const handleClearSearch = () => {
    setSearchValue("");
    setSearchQuery("");
    setPage(1);
  };

  const handleClearAllFilters = () => {
    handleClearSearch();
    handleClearAdvancedFilters();
  };

  const handleClearAdvancedFilters = () => {
    setSoNumber("");
    setSoNumberQuery("");
    setInvoiceNumber("");
    setInvoiceNumberQuery("");
    setClientId("");
    setIssuedById("");
    setIssuedByName("");
    setDestination("");
    setDestinationQuery("");
    setPaymentStatus("");
    setSoDoneStatus("");
    setClientCaseRef("");
    setClientCaseRefQuery("");
    setDateRanges({});
    setPage(1);
  };

  // Keep the saved issuer visible in the picker after a reload
  useEffect(() => {
    if (savedState.issuedById && savedState.issuedByName) {
      pinIssuer({ id: savedState.issuedById, name: savedState.issuedByName });
    }
  }, [savedState, pinIssuer]);

  const handleSort = (key) => {
    if (isLoading || isBulkOpen || !isSortableKey("invoice", key)) return;
    const next = nextSortState({ sortBy, sortOrder }, key);
    setSortBy(next.sortBy);
    setSortOrder(next.sortOrder);
    setPage(1);
  };

  const handleApplyDates = (ranges) => {
    const next = sanitizeDateRanges(ranges, INVOICE_DATE_FILTER_FIELDS);
    setDateError("");
    dateApplyRef.current = { previous: dateRanges };
    if (JSON.stringify(next) === JSON.stringify(dateRanges)) {
      dateApplyRef.current = null;
      onDateClose();
      return;
    }
    setDateRanges(next);
    setPage(1);
  };

  const handleClearDates = () => {
    setDateError("");
    dateApplyRef.current = null;
    setDateRanges({});
    setPage(1);
    onDateClose();
  };

  // Cancelled records are read-only, so they cannot be bulk edited
  const pageIds = records.filter((row) => !isLedgerCancelled(row)).map((row) => row.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((rowId) => selectedIds.includes(rowId));
  const somePageSelected = pageIds.some((rowId) => selectedIds.includes(rowId));
  const selectionError = validateBulkSelection(selectedIds, LEDGER_SELECTION_MAX);
  const isOverBulkLimit = selectedIds.length > 0 && Boolean(selectionError);

  const toggleRow = (rowId) =>
    setSelectedIds((prev) => (prev.includes(rowId) ? prev.filter((x) => x !== rowId) : [...prev, rowId]));

  const toggleAllOnPage = () =>
    setSelectedIds((prev) =>
      allPageSelected
        ? prev.filter((rowId) => !pageIds.includes(rowId))
        : [...prev, ...pageIds.filter((rowId) => !prev.includes(rowId))]
    );

  const handleOpenBulk = () => {
    setBulkError("");
    onBulkOpen();
  };

  const handleBulkSubmit = async (enabledValues) => {
    const problem = validateBulkSelection(selectedIds, LEDGER_SELECTION_MAX);
    if (problem) {
      setBulkError(problem);
      return;
    }
    const payload = buildBulkUpdatePayload(selectedIds, enabledValues, INVOICE_BULK_FIELDS_UI);
    payload.values = normalizeInvoiceBulkValues(payload.values);
    setIsBulkSubmitting(true);
    setBulkError("");
    setBulkProgress(null);
    try {
      // Retry requests: all ids in chunks of BULK_MAX_IDS, narrowed to the failed ids after a partial save.
      const draftRequests = buildChunkedBulkRetryRequests("bulkUpdateLedgerInvoices", payload);
      let lastError = null;
      const result = await saveWithDraft({
        module: "ledgerInvoiceBulk",
        mode: "update",
        recordId: ledgerBulkRecordId(payload.ids),
        label: `${payload.ids.length} invoice record${payload.ids.length === 1 ? "" : "s"}`,
        formState: null,
        requests: draftRequests,
        // Chunks are sent one after another; a chunk that fails or is not confirmed ends up in failedIds.
        isFailure: (res) => res.failedIds.length > 0,
        call: async () => {
          const res = await runBulkInChunks({
            ids: payload.ids,
            values: payload.values,
            call: async (chunk) => {
              try {
                return await bulkUpdateLedgerInvoices(chunk);
              } catch (error) {
                lastError = error;
                throw error;
              }
            },
            onProgress: setBulkProgress,
          });
          if (res.failedIds.length) {
            draftRequests.splice(
              0,
              draftRequests.length,
              ...buildChunkedBulkRetryRequests("bulkUpdateLedgerInvoices", payload, res.failedIds)
            );
          }
          return throwIfAllFailed(
            res,
            payload.ids.length,
            lastError,
            lastError ? extractApiMessage(lastError, "Bulk update failed.") : undefined
          );
        },
      });
      const failedCount = result.failedIds.length;
      const fields = Array.isArray(result.updated_fields) ? result.updated_fields.join(", ") : "";
      toast({
        title: failedCount ? "Partly updated" : "Success",
        description: failedCount
          ? `Updated ${result.updated_count} records, ${failedCount} not updated${result.message ? ` (${result.message})` : ""}. Retry them from Drafts.`
          : `Updated ${result.updated_count} records${fields ? ` (${fields})` : ""}`,
        status: failedCount ? "warning" : "success",
        duration: failedCount ? 7000 : 4000,
        isClosable: true,
      });
      onBulkClose();
      setSelectedIds([]);
      await loadRecords();
    } catch (error) {
      setBulkError(extractApiMessage(error, "Bulk update failed."));
    } finally {
      setIsBulkSubmitting(false);
      setBulkProgress(null);
    }
  };

  const { openGallery, galleryModal } = useInvoiceFilePreview();

  const showFileError = (title, description) =>
    toast({ title, description, status: "error", duration: 5000, isClosable: true });

  const handleRowFileDownload = async (row, file) => {
    try {
      saveDownloadedFile(await downloadLedgerInvoiceFileApi(file, row.id), file);
    } catch (error) {
      showFileError("Download failed", error?.message || "Unable to download file.");
    }
  };

  const handleRowFileUpload = async (row, picked) => {
    try {
      const attachments = await filesToShippingAttachments(picked);
      const fileErrors = await uploadLedgerInvoiceFiles(row.id, attachments);
      if (fileErrors.length) showFileError("Some files were not saved", fileErrors.join(" "));
      // Only this row changes; the rest of the list stays as it is
      const record = await getLedgerInvoiceById(row.id);
      setRecords((prev) => prev.map((r) => (r.id === row.id ? { ...r, files: invoiceFilesOf(record) } : r)));
    } catch (error) {
      showFileError("Upload failed", error?.message || "Unable to upload file.");
    }
  };

  const handleOpenCreate = () => {
    history.push("/admin/ledger/invoice/form");
  };

  const handleOpenEdit = (row) => {
    history.push(buildLedgerEditPath({ base: LEDGER_INVOICE_BASE, view: readLedgerEditView("invoice"), id: row.id }));
  };

  const editSelectionError = validateEditSelection(selectedIds);
  const overEditLimit = selectedIds.length > LEDGER_EDIT_MAX_ROWS;

  const handleEditSelected = () => {
    if (validateEditSelection(selectedIds)) return;
    history.push(
      buildLedgerEditPath({ base: LEDGER_INVOICE_BASE, view: readLedgerEditView("invoice"), ids: selectedIds })
    );
  };

  const handleConfirmCancel = async () => {
    if (deleteId == null) return;
    setIsSaving(true);
    try {
      const res = await cancelLedgerInvoice(deleteId);
      toast({
        title: "Success",
        description: res?.message || res?.result?.message || "Invoice cancelled successfully.",
        status: "success",
        duration: 3000,
        isClosable: true,
      });
      onDeleteClose();
      setDeleteId(null);
      await loadRecords();
    } catch (error) {
      toast({
        title: "Error",
        description: extractApiMessage(error, "Cancel failed."),
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const clientOptions = (Array.isArray(clients) ? clients : []).map((client) => ({
    ...client,
    name: client.name || client.client_code || `Client ${client.id}`,
  }));
  const destinationOptions = (Array.isArray(destinations) ? destinations : []).map((item) => ({
    ...item,
    name: item.name || item.destination || `Destination ${item.id}`,
  }));

  // Same filter values the list sends (the summary endpoint takes them as its request body and ignores state/sort)
  const summaryFilters = useMemo(
    () => ({
      search: searchQuery,
      so_number: soNumberQuery,
      invoice_number: invoiceNumberQuery,
      client_id: clientId,
      issued_by_id: issuedById,
      destination: destinationQuery,
      payment_status: paymentStatus,
      so_done_status: soDoneStatus,
      client_case_invoice_ref: clientCaseRefQuery,
      ...buildDateRangeParams(dateRanges, INVOICE_DATE_FILTER_FIELDS),
    }),
    [
      searchQuery,
      soNumberQuery,
      invoiceNumberQuery,
      clientId,
      issuedById,
      destinationQuery,
      paymentStatus,
      soDoneStatus,
      clientCaseRefQuery,
      dateRanges,
    ]
  );
  const isAdvancedPanelOpen = showAdvancedFilters || hasAdvancedFilters;

  // Select all N matching: loaded rows with Fetch all on, otherwise one page_size "all" request with the list filters
  const fetchAllRecords = useCallback(async () => {
    const data = await getLedgerInvoices({
      ...summaryFilters,
      // fields=id carries no state, so cancelled rows are left out by the filter
      state: "active",
      fields: "id",
      sort_by: sortBy,
      sort_order: sortOrder,
      page: 1,
      page_size: "all",
    });
    return data;
  }, [summaryFilters, sortBy, sortOrder]);
  const { selectAll, isSelectingAll } = useLedgerSelectAll({
    loadedRecords: records,
    useLoaded: useAll,
    totalCount,
    fetchAllRecords,
    isCancelled: isLedgerCancelled,
    selectedIds,
    setSelectedIds,
  });

  const handleToggleAdvancedFilters = () => {
    if (hasAdvancedFilters) {
      setShowAdvancedFilters(true);
      return;
    }
    setShowAdvancedFilters((open) => !open);
  };

  const controlProps = {
    size: "sm",
    bg: inputBg,
  };
  const filterLabelProps = {
    fontSize: "xs",
    fontWeight: "600",
    mb: 1,
  };
  const thProps = {
    py: 2,
    px: 2,
    fontSize: "11px",
    letterSpacing: "0.06em",
    color: headerColor,
    bg: tableHeaderBg,
    borderColor: tableBorderColor,
    whiteSpace: "nowrap",
    textTransform: "uppercase",
    position: "sticky",
    top: 0,
    zIndex: 2,
  };
  const tdProps = {
    py: 2,
    px: 2,
    borderColor: tableBorderColor,
    fontSize: "sm",
  };

  const displaySo = (row) => {
    const name = getMany2oneName(row.sale_order_id);
    if (name) return name;
    if (row.so_number) return String(row.so_number).startsWith("SO") ? row.so_number : `SO-${row.so_number}`;
    return "-";
  };

  // Grid order and labels come from the server `columns`; SO Number stays the sticky column
  const invoiceColumns = placeColumnAfter(
    withRequiredColumns(mergeServerColumns(serverColumns, INVOICE_COLUMNS), INVOICE_COLUMNS, [
      "bank_change_usd",
      "customer_billing_remarks",
    ]),
    "bank_change_usd",
    // The server list names it payment_status_label, the local list payment_status
    ["payment_status", "payment_status_label"]
  );
  // Table only: short headings, no ROE. The record view keeps every field
  // Invoice Files is a list-only column (the View window has its own files section). It and Issued By go last,
  // as on Cost DB
  const tableColumns = moveColumnsToEnd(
    [...toInvoiceListColumns(invoiceColumns), { key: "files", label: "Invoice Files", type: "files", minW: "180px" }],
    ["files", "issued_by"]
  );
  const tableMinW =
    SELECT_COL_W + 108 + tableColumns.reduce((sum, column) => sum + (parseInt(column.minW, 10) || 120), 0);

  const renderCell = (column, row) => {
    const value = row[column.key];
    switch (column.key) {
      case "files": {
        const files = invoiceFilesOf(row);
        return (
          <LedgerInvoiceFilesCell
            files={files}
            inputId={`invoice-files-${row.id}`}
            canEdit={!isLedgerCancelled(row)}
            onPreview={(index) => openGallery(files, row.id, index)}
            onDownload={(file) => handleRowFileDownload(row, file)}
            onUpload={(picked) => handleRowFileUpload(row, picked)}
          />
        );
      }
      case "so_number":
        return (
          <HStack spacing={2}>
            <Button
              variant="link"
              color={soColor}
              fontWeight="800"
              fontSize="sm"
              whiteSpace="nowrap"
              onClick={() => (isLedgerCancelled(row) ? setViewRow(row) : handleOpenEdit(row))}
            >
              {displaySo(row)}
            </Button>
            {isLedgerCancelled(row) && (
              <Badge colorScheme="red" fontSize="2xs">
                Cancelled
              </Badge>
            )}
          </HStack>
        );
      case "so_done_status": {
        const label = soDoneStatusLabel(row);
        return label === "-" ? (
          <Text color="gray.400">—</Text>
        ) : (
          <Badge colorScheme={soDoneStatusColor(row.so_done_status)} fontSize="2xs" whiteSpace="nowrap" textTransform="none">
            {label}
          </Badge>
        );
      }
      case "client":
        return <TruncatedText value={row.client || getMany2oneName(row.client_id)} maxW="140px" />;
      case "vessel_name":
        return <TruncatedText value={row.vessel_name || getMany2oneName(row.vessel_id)} maxW="120px" />;
      case "biz_category":
        return <TruncatedText value={bizCategoryDisplay(row.biz_category, row.biz_category_label)} maxW="130px" />;
      case "issued_by":
        return <TruncatedText value={row.issued_by} maxW="110px" />;
      case "invoice_number":
        return <TruncatedText value={value} maxW="120px" fontWeight="600" />;
      case "currency_code":
        return <TruncatedText value={value || getMany2oneName(row.currency_id)} maxW="90px" />;
      case "gst_output_tax":
        return <TruncatedText value={gstOutputDisplay(value) === "-" ? "" : gstOutputDisplay(value)} maxW="110px" />;
      case "payment_status": {
        const status = String(value || "").toLowerCase();
        return status ? (
          <Badge
            colorScheme={status === "paid" ? "green" : "orange"}
            variant="subtle"
            borderRadius="full"
            px={2.5}
            py={0.5}
            fontSize="xs"
            textTransform="none"
          >
            {paymentStatusDisplay(value, row.payment_status_label)}
          </Badge>
        ) : (
          <Text color="gray.400">—</Text>
        );
      }
      case "date_paid": {
        const paidDate = prettyInvoiceDate(value);
        return paidDate ? (
          <Badge colorScheme="green" variant="subtle" borderRadius="full" px={2} textTransform="none">
            {paidDate}
          </Badge>
        ) : (
          <Text color="gray.400">—</Text>
        );
      }
      default:
        break;
    }
    switch (column.type) {
      case "date": {
        const date = prettyInvoiceDate(value);
        return (
          <Text whiteSpace="nowrap" color={date ? "inherit" : "gray.400"}>
            {date || "—"}
          </Text>
        );
      }
      case "due": {
        const date = prettyInvoiceDate(value);
        return (
          <HStack spacing={1} whiteSpace="nowrap">
            <Text color={date ? "inherit" : "gray.400"}>{date || "—"}</Text>
            {date ? (
              <Badge colorScheme={row.date_due_manual ? "orange" : "blue"} fontSize="2xs" textTransform="lowercase">
                {row.date_due_manual ? "manual" : "auto"}
              </Badge>
            ) : null}
          </HStack>
        );
      }
      case "number":
        return (
          <Text sx={{ fontVariantNumeric: "tabular-nums" }} whiteSpace="nowrap">
            {formatCostNumber(value)}
          </Text>
        );
      case "bool": {
        const on = value === true || value === "true";
        return (
          <Badge colorScheme={on ? "green" : "gray"} variant="subtle" textTransform="none">
            {on ? "Yes" : "No"}
          </Badge>
        );
      }
      case "longtext":
        return <TruncatedText value={value} maxW="160px" />;
      default:
        return <TruncatedText value={value} maxW="120px" />;
    }
  };

  // Show cancelled / Fetch all sit above the table, next to the selection tools
  const listToggles = (
    <HStack spacing={5} ml="auto" wrap="wrap">
            <FormControl w="auto" display="flex" alignItems="center" gap={2}>
        <Switch
          id="invoice-show-cancelled"
          isChecked={showCancelled}
          onChange={(e) => {
            setShowCancelled(e.target.checked);
            setPage(1);
          }}
        />
        <FormLabel htmlFor="invoice-show-cancelled" m={0} whiteSpace="nowrap" fontSize="xs" fontWeight="600">
          Show cancelled
        </FormLabel>
      </FormControl>
      <Box>
        <LedgerFetchAllSwitch
          isChecked={fetchAll}
          hasFilters={hasAdvancedFilters || searchQuery !== ""}
          totalCount={totalCount}
          onChange={(checked) => {
            setFetchAll(checked);
            setPage(1);
          }}
        />
      </Box>
    </HStack>
  );

  return (
    <Box pt={{ base: "130px", md: "80px", xl: "80px" }} bg={pageBg}>
      <Box px="25px" pb={8}>
        <Flex justify="space-between" align={{ base: "flex-start", md: "center" }} mb={4} gap={3} wrap="wrap">
          <Box>
            <Heading as="h2" fontSize="lg" fontWeight="700" mb={1}>
              Invoice DB
            </Heading>
            <Text fontSize="sm" color="gray.500">
              Sales invoices linked to shipping orders
            </Text>
          </Box>
          <HStack spacing={2}>
            <LedgerExportButton
              // Typed filters apply after a short delay; exporting before that would use the previous ones
              isDisabled={
                searchValue.trim() !== searchQuery ||
                soNumber.trim() !== soNumberQuery ||
                destination.trim() !== destinationQuery ||
                clientCaseRef.trim() !== clientCaseRefQuery ||
                invoiceNumber.trim() !== invoiceNumberQuery
              }
              fetchList={getLedgerInvoices}
              params={{
                ...summaryFilters,
                state: showCancelled ? "all" : "active",
                sort_by: sortBy,
                sort_order: sortOrder,
              }}
              selectedIds={selectedIds}
              columns={INVOICE_EXPORT_COLUMNS}
              overrides={INVOICE_EXPORT_OVERRIDES}
              sheetName="Invoice DB"
              fileName="Invoice_DB"
            />
            <Button leftIcon={<Icon as={MdAdd} />} colorScheme="blue" size="sm" onClick={handleOpenCreate}>
              New Invoice
            </Button>
          </HStack>
        </Flex>

        <Box bg={cardBg} border="1px" borderColor={borderColor} borderRadius="lg" p={{ base: 3, md: 4 }} mb={4}>
          <Flex gap={3} align="center" wrap="wrap">
            <FormControl flex="1" minW={{ base: "100%", md: "280px" }}>
              <InputGroup size="sm">
                <InputLeftElement h="32px" pointerEvents="none">
                  <MdSearch color={searchIconColor} />
                </InputLeftElement>
                <Input
                  aria-label="Search"
                  placeholder="Search invoice #, SO, destination, client, vessel, client case ref..."
                  value={searchValue}
                  onChange={(e) => setSearchValue(e.target.value)}
                  autoComplete="off"
                  {...controlProps}
                />
                {searchValue && (
                  <InputRightElement h="32px">
                    <IconButton
                      aria-label="Clear search"
                      icon={<MdClear />}
                      size="sm"
                      variant="ghost"
                      onClick={handleClearSearch}
                    />
                  </InputRightElement>
                )}
              </InputGroup>
            </FormControl>

            <FormControl w={{ base: "100%", sm: "auto" }} minW="150px">
              <Button
                size="sm"
                w="100%"
                leftIcon={<Icon as={MdFilterList} />}
                variant={hasAdvancedFilters || isAdvancedPanelOpen ? "solid" : "outline"}
                colorScheme={hasAdvancedFilters || isAdvancedPanelOpen ? "blue" : "gray"}
                onClick={handleToggleAdvancedFilters}
              >
                {hasAdvancedFilters ? "Filters" : isAdvancedPanelOpen ? "Hide Filters" : "Show Filters"}
                {hasAdvancedFilters && (
                  <Badge ml={2} colorScheme="whiteAlpha" bg="white" color="blue.600" borderRadius="full">
                    {advancedFilterCount}
                  </Badge>
                )}
              </Button>
            </FormControl>

            {(hasAdvancedFilters || searchValue.trim() !== "") && (
              <FormControl w={{ base: "100%", sm: "auto" }}>
                <Button size="sm" variant="outline" colorScheme="red" onClick={handleClearAllFilters}>
                  Clear Filters
                </Button>
              </FormControl>
            )}

            <FormControl w={{ base: "100%", sm: "130px" }}>
              <Select
                aria-label="Page size"
                isDisabled={useAll}
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                {...controlProps}
              >
                <option value={20}>20 / page</option>
                <option value={50}>50 / page</option>
                <option value={80}>80 / page</option>
              </Select>
            </FormControl>
          </Flex>

          <Collapse in={isAdvancedPanelOpen} animateOpacity>
            <Box mt={5} pt={5} px={{ base: 1, md: 2 }} borderTop="1px" borderColor={borderColor}>
              <Flex justify="space-between" align="center" mb={4} gap={3} wrap="wrap">
                <Text fontSize="sm" fontWeight="600">
                  Filter by specific fields
                </Text>
                {hasAdvancedFilters && (
                  <Button size="sm" variant="outline" colorScheme="red" onClick={handleClearAdvancedFilters}>
                    Clear All
                  </Button>
                )}
              </Flex>
              <SimpleGrid columns={{ base: 1, md: 2, xl: 3 }} columnGap={{ base: 4, md: 8 }} rowGap={4}>
                <FormControl>
                  <FormLabel {...filterLabelProps}>SO Number</FormLabel>
                  <Input
                    placeholder="Filter by SO number"
                    value={soNumber}
                    onChange={(e) => setSoNumber(e.target.value)}
                    autoComplete="off"
                    {...controlProps}
                  />
                </FormControl>
                <FormControl>
                  <FormLabel {...filterLabelProps}>Invoice Number</FormLabel>
                  <Input
                    placeholder="Filter by invoice number"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    autoComplete="off"
                    {...controlProps}
                  />
                </FormControl>
                <FormControl>
                  <FormLabel {...filterLabelProps}>Client</FormLabel>
                  <SearchableSelect
                    value={clientId}
                    onChange={(value) => {
                      setClientId(value || "");
                      setPage(1);
                    }}
                    options={clientOptions}
                    placeholder="All clients"
                    {...controlProps}
                  />
                </FormControl>
                <FormControl>
                  <FormLabel {...filterLabelProps}>Issued By</FormLabel>
                  <SearchableSelect
                    value={issuedById}
                    onChange={(value, option) => {
                      const picked = option || issuers.options.find((o) => String(o.id) === String(value));
                      setIssuedById(value || "");
                      setIssuedByName(value && picked ? picked.name || "" : "");
                      if (value && picked) issuers.pin(picked);
                      setPage(1);
                    }}
                    options={issuers.options}
                    serverSideSearch
                    onSearchChange={issuers.onSearchChange}
                    isLoading={issuers.isLoading}
                    fallbackDisplay={issuedByName}
                    placeholder="All issuers"
                    {...controlProps}
                  />
                  {issuers.error && (
                    <Flex mt={1} align="center" gap={2}>
                      <Text fontSize="xs" color="red.500">
                        Could not load issuers.
                      </Text>
                      <Button size="xs" variant="link" colorScheme="blue" onClick={issuers.retry}>
                        Retry
                      </Button>
                    </Flex>
                  )}
                </FormControl>
                <FormControl>
                  <FormLabel {...filterLabelProps}>Destination</FormLabel>
                  <SearchableSelect
                    value={destination}
                    onChange={(value) => setDestination(value || "")}
                    options={destinationOptions}
                    placeholder="All destinations"
                    valueKey="name"
                    {...controlProps}
                  />
                </FormControl>
                <FormControl>
                  <FormLabel {...filterLabelProps}>Payment Status</FormLabel>
                  <Select
                    value={paymentStatus}
                    onChange={(e) => {
                      setPaymentStatus(e.target.value);
                      setPage(1);
                    }}
                    {...controlProps}
                  >
                    <option value="">All statuses</option>
                    {PAYMENT_STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </FormControl>
                <FormControl>
                  <FormLabel {...filterLabelProps}>SO Status</FormLabel>
                  <Select
                    value={soDoneStatus}
                    onChange={(e) => {
                      setSoDoneStatus(e.target.value);
                      setPage(1);
                    }}
                    {...controlProps}
                  >
                    <option value="">All</option>
                    {SO_DONE_STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </FormControl>
                <FormControl>
                  <FormLabel {...filterLabelProps}>Client Case / Invoice Ref</FormLabel>
                  <Input
                    placeholder="Filter by client case / invoice ref"
                    value={clientCaseRef}
                    onChange={(e) => setClientCaseRef(e.target.value)}
                    autoComplete="off"
                    {...controlProps}
                  />
                </FormControl>
                <FormControl>
                  <FormLabel {...filterLabelProps}>Dates</FormLabel>
                  <Button
                    w="100%"
                    leftIcon={<Icon as={MdDateRange} />}
                    variant={activeDateCount > 0 ? "solid" : "outline"}
                    colorScheme={activeDateCount > 0 ? "blue" : "gray"}
                    onClick={() => {
                      setDateError("");
                      onDateOpen();
                    }}
                  >
                    {activeDateCount > 0 ? "Edit Date Filter" : "Filter by Dates"}
                  </Button>
                </FormControl>
              </SimpleGrid>
            </Box>
          </Collapse>
        </Box>

        <Box bg={cardBg} border="1px" borderColor={borderColor} borderRadius="lg" overflow="hidden">
          {(isLoading || records.length === 0) && (
            <Flex px={4} py={2} borderBottom="1px" borderColor={tableBorderColor}>
              {listToggles}
            </Flex>
          )}
          {isLoading ? (
            <Flex justify="center" align="center" py={16}>
              <Spinner />
            </Flex>
          ) : records.length === 0 ? (
            <VStack spacing={3} py={16} px={6} textAlign="center">
              <Icon as={MdDescription} boxSize={10} color="gray.400" />
              <Text fontWeight="700" color="gray.700">
                No invoice records found
              </Text>
              <Text fontSize="sm" color="gray.500" maxW="360px">
                {searchQuery || hasAdvancedFilters
                  ? "Try clearing search or filters to see more results."
                  : "Create a sales invoice to see it listed here."}
              </Text>
              {!searchQuery && !hasAdvancedFilters && (
                <Button mt={1} size="sm" colorScheme="blue" leftIcon={<Icon as={MdAdd} />} onClick={handleOpenCreate}>
                  New Invoice
                </Button>
              )}
            </VStack>
          ) : (
            <>
              {(selectedIds.length > 0 || totalCount > 0) && (
                <Flex px={4} py={3} wrap="wrap" gap={3} align="center" borderBottom="1px" borderColor={tableBorderColor}>
                  <LedgerSelectAllButton totalCount={totalCount} isLoading={isSelectingAll} onClick={selectAll} />
                  {selectedIds.length > 0 && (
                    <>
                  <Text fontSize="sm" fontWeight="600">
                    {selectedIds.length} item(s) selected
                  </Text>
                  <Tooltip label={editSelectionError} isDisabled={!editSelectionError} hasArrow>
                    <Box as="span">
                      <Button
                        size="sm"
                        colorScheme="blue"
                        leftIcon={<Icon as={MdEdit} />}
                        onClick={handleEditSelected}
                        isDisabled={Boolean(editSelectionError)}
                      >
                        Edit selected
                      </Button>
                    </Box>
                  </Tooltip>
                  <Button
                    size="sm"
                    variant="outline"
                    colorScheme="red"
                    leftIcon={<Icon as={MdEdit} />}
                    onClick={handleOpenBulk}
                    isDisabled={isOverBulkLimit}
                  >
                    Set same value
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
                    Clear Selection
                  </Button>
                  {overEditLimit && (
                    <Text fontSize="xs" color="red.500">
                      {editSelectionError}
                    </Text>
                  )}
                  {isOverBulkLimit && (
                    <Text fontSize="xs" color="red.500">
                      {selectionError}
                    </Text>
                  )}
                    </>
                  )}
                {listToggles}
            </Flex>
              )}
              <InvoiceSelectionSummary
                ids={selectedIds}
                filters={summaryFilters}
                hasFilters={hasAdvancedFilters || searchQuery !== ""}
                borderColor={tableBorderColor}
              />
              <Box
                overflowX="auto"
                sx={{
                  "&::-webkit-scrollbar": { height: "8px" },
                  "&::-webkit-scrollbar-thumb": { background: "gray.300", borderRadius: "4px" },
                }}
              >
                <Table size="sm" variant="simple" minW={`${tableMinW}px`} aria-busy={isLoading}>
                  <Thead position="sticky" top={0} zIndex={5}>
                    <Tr>
                      <Th
                        {...thProps}
                        position="sticky"
                        left={0}
                        zIndex={3}
                        w={`${SELECT_COL_W}px`}
                        minW={`${SELECT_COL_W}px`}
                        px={3}
                      >
                        <Checkbox
                          size="sm"
                          colorScheme="blue"
                          isChecked={allPageSelected}
                          isIndeterminate={somePageSelected && !allPageSelected}
                          onChange={toggleAllOnPage}
                          aria-label="Select all rows on this page"
                        />
                      </Th>
                      {tableColumns.map((column) => {
                        const isSo = column.key === "so_number";
                        const colProps = {
                          ...thProps,
                          minW: column.minW,
                          isNumeric: column.type === "number",
                          ...(isSo ? { position: "sticky", left: `${SELECT_COL_W}px`, zIndex: 3 } : {}),
                        };
                        return column.sortKey ? (
                          <LedgerSortableHeader
                            key={column.key}
                            label={column.label}
                            sortKey={column.sortKey}
                            sortBy={sortBy}
                            sortOrder={sortOrder}
                            onSort={handleSort}
                            isPending={isLoading}
                            isDisabled={isBulkOpen}
                            {...colProps}
                          />
                        ) : (
                          <Th key={column.key} {...colProps}>
                            {column.label}
                          </Th>
                        );
                      })}
                      <Th {...thProps} position="sticky" right={0} zIndex={3} minW="108px" textAlign="center">
                        Actions
                      </Th>
                    </Tr>
                  </Thead>
                  <Tbody>
                    {records.map((row, index) => {
                      const isSelected = selectedIds.includes(row.id);
                      const rowBg = isSelected ? hoverBg : index % 2 === 0 ? tableRowBg : tableRowBgAlt;
                      return (
                        <Tr key={row.id} bg={rowBg} _hover={{ bg: hoverBg }} sx={{ "& td": { bg: "inherit" } }}>
                          <Td
                            {...tdProps}
                            px={3}
                            position="sticky"
                            left={0}
                            zIndex={1}
                            w={`${SELECT_COL_W}px`}
                            minW={`${SELECT_COL_W}px`}
                          >
                            <Checkbox
                              size="sm"
                              colorScheme="blue"
                              isChecked={isSelected}
                              isDisabled={isLedgerCancelled(row)}
                              onChange={() => toggleRow(row.id)}
                              aria-label={`Select row ${displaySo(row)}`}
                            />
                          </Td>
                          {tableColumns.map((column) => {
                            const isSo = column.key === "so_number";
                            return (
                              <Td
                                key={column.key}
                                {...tdProps}
                                isNumeric={column.type === "number"}
                                {...(isSo
                                  ? {
                                      position: "sticky",
                                      left: `${SELECT_COL_W}px`,
                                      zIndex: 1,
                                      boxShadow: "inset -1px 0 0 var(--chakra-colors-gray-200)",
                                    }
                                  : {})}
                              >
                                {renderCell(column, row)}
                              </Td>
                            );
                          })}
                          <Td
                            {...tdProps}
                            position="sticky"
                            right={0}
                            zIndex={1}
                            boxShadow="inset 1px 0 0 var(--chakra-colors-gray-200)"
                          >
                            <HStack spacing={2} justify="center">
                              <Tooltip label="View" hasArrow>
                                <IconButton
                                  aria-label="View invoice"
                                  icon={<MdVisibility />}
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setViewRow(row)}
                                />
                              </Tooltip>
                              {!isLedgerCancelled(row) && (
                                <>
                                  <Tooltip label="Edit" hasArrow>
                                    <IconButton
                                      aria-label="Edit invoice"
                                      icon={<MdEdit />}
                                      size="sm"
                                      variant="outline"
                                      colorScheme="blue"
                                      onClick={() => handleOpenEdit(row)}
                                    />
                                  </Tooltip>
                                  <Tooltip label="Cancel" hasArrow>
                                    <IconButton
                                      aria-label="Cancel invoice"
                                      icon={<MdBlock />}
                                      size="sm"
                                      variant="outline"
                                      colorScheme="red"
                                      onClick={() => {
                                        setDeleteId(row.id);
                                        onDeleteOpen();
                                      }}
                                    />
                                  </Tooltip>
                                </>
                              )}
                            </HStack>
                          </Td>
                        </Tr>
                      );
                    })}
                  </Tbody>
                </Table>
              </Box>

              <Flex
                justify="space-between"
                align="center"
                px={4}
                py={3}
                borderTop="1px"
                borderColor={tableBorderColor}
                wrap="wrap"
                gap={3}
              >
                <Text fontSize="sm" color="gray.500">
                  {totalCount} record{totalCount === 1 ? "" : "s"}
                  {!useAll && totalPages > 1 ? ` · Page ${page} of ${totalPages}` : ""}
                </Text>
                {!useAll && totalPages > 1 && (
                  <HStack spacing={1} wrap="wrap">
                    <Button size="sm" variant="outline" onClick={() => setPage(1)} isDisabled={!hasPrevious}>
                      First
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setPage(page - 1)} isDisabled={!hasPrevious}>
                      Previous
                    </Button>
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      let pageNum;
                      if (totalPages <= 5) pageNum = i + 1;
                      else if (page <= 3) pageNum = i + 1;
                      else if (page >= totalPages - 2) pageNum = totalPages - 4 + i;
                      else pageNum = page - 2 + i;
                      return (
                        <Button
                          key={pageNum}
                          size="sm"
                          variant={page === pageNum ? "solid" : "outline"}
                          colorScheme={page === pageNum ? "blue" : "gray"}
                          onClick={() => setPage(pageNum)}
                        >
                          {pageNum}
                        </Button>
                      );
                    })}
                    <Button size="sm" variant="outline" onClick={() => setPage(page + 1)} isDisabled={!hasNext}>
                      Next
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setPage(totalPages)}
                      isDisabled={!hasNext || page === totalPages}
                    >
                      Last
                    </Button>
                  </HStack>
                )}
              </Flex>
            </>
          )}
        </Box>
      </Box>

      <LedgerDateRangeFilterModal
        isOpen={isDateOpen}
        onClose={onDateClose}
        fields={INVOICE_DATE_FILTER_FIELDS}
        value={dateRanges}
        onApply={handleApplyDates}
        onClear={handleClearDates}
        isLoading={isLoading && Boolean(dateApplyRef.current)}
        error={dateError}
      />

      <LedgerBulkEditModal
        isOpen={isBulkOpen}
        onClose={onBulkClose}
        fields={INVOICE_BULK_FIELDS_UI}
        count={selectedIds.length}
        maxIds={LEDGER_SELECTION_MAX}
        progress={bulkProgress}
        onSubmit={handleBulkSubmit}
        isSubmitting={isBulkSubmitting}
        error={bulkError}
        currencyOptions={currencies}
      />

      <AlertDialog
        isOpen={isDeleteOpen}
        leastDestructiveRef={cancelDeleteRef}
        onClose={() => {
          if (!isSaving) {
            onDeleteClose();
            setDeleteId(null);
          }
        }}
      >
        <AlertDialogOverlay>
          <AlertDialogContent>
            <AlertDialogHeader>Cancel invoice</AlertDialogHeader>
            <AlertDialogBody>
              A submitted record is not supposed to be deleted permanently but it can be cancelled. A cancelled
              record can no longer be edited.
            </AlertDialogBody>
            <AlertDialogFooter>
              <Button ref={cancelDeleteRef} onClick={onDeleteClose} isDisabled={isSaving}>
                Keep record
              </Button>
              <Button colorScheme="red" ml={3} onClick={handleConfirmCancel} isLoading={isSaving}>
                Cancel invoice
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialogOverlay>
      </AlertDialog>

      <LedgerRecordViewModal
        isOpen={Boolean(viewRow)}
        onClose={() => setViewRow(null)}
        title={viewRow ? `Invoice ${viewRow.invoice_number || ""}`.trim() : "Invoice"}
        record={viewRow}
        columns={invoiceColumns}
        onEdit={() => {
          const row = viewRow;
          setViewRow(null);
          handleOpenEdit(row);
        }}
      >
        {viewRow ? <LedgerInvoiceViewFiles invoiceId={viewRow.id} /> : null}
      </LedgerRecordViewModal>
      {galleryModal}
    </Box>
  );
}
