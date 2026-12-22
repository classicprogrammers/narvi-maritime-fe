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
  MdEdit,
  MdFilterList,
  MdOpenInNew,
  MdReceipt,
  MdSearch,
  MdVisibility,
} from "react-icons/md";
import { useHistory } from "react-router-dom";
import {
  bulkUpdateLedgerCosts,
  cancelLedgerCost,
  deleteLedgerCostInvoiceFile,
  downloadLedgerCostInvoiceFile,
  getLedgerCostById,
  getLedgerCosts,
  uploadLedgerCostInvoiceFile,
} from "api/ledgerCost";
import { useMasterData } from "hooks/useMasterData";
import { useSaveWithDraft } from "hooks/useSaveWithDraft";
import { ledgerBulkRecordId } from "utils/ledgerBulkDraft";
import { buildChunkedBulkRetryRequests, runBulkInChunks, throwIfAllFailed } from "utils/ledgerBulkChunks";
import { LEDGER_FETCH_ALL_MAX, LEDGER_SELECTION_MAX } from "utils/ledgerSelection";
import useLedgerAgentOptions from "hooks/useLedgerAgentOptions";
import { getCached, MASTER_KEYS } from "utils/masterDataCache";
import SearchableSelect from "components/forms/SearchableSelect";
import LedgerAutoTag from "components/ledger/LedgerAutoTag";
import LedgerBulkEditModal from "components/ledger/LedgerBulkEditModal";
import LedgerExportButton from "components/ledger/LedgerExportButton";
import LedgerFetchAllSwitch from "components/ledger/LedgerFetchAllSwitch";
import LedgerSelectAllButton from "components/ledger/LedgerSelectAllButton";
import useLedgerSelectAll from "hooks/useLedgerSelectAll";
import CostSelectionSummary from "./CostSelectionSummary";
import LedgerDateRangeFilterModal from "components/ledger/LedgerDateRangeFilterModal";
import LedgerRecordViewModal from "components/ledger/LedgerRecordViewModal";
import LedgerSortableHeader from "components/ledger/LedgerSortableHeader";
import { COST_COLUMNS, arrangeCostColumns, mergeServerColumns } from "utils/ledgerColumns";
import LedgerCostFileCell from "components/ledger/LedgerCostFileCell";
import { saveDownloadedFile } from "utils/ledgerEconomy";
import {
  buildLedgerEditPath,
  LEDGER_EDIT_MAX_ROWS,
  readLedgerEditView,
  validateEditSelection,
} from "utils/ledgerEditNav";
import { readCostInvoiceFile, validateCostInvoiceFile } from "utils/ledgerCostInvoiceFile";
import {
  COST_BULK_FIELDS,
  buildBulkUpdatePayload,
  validateBulkSelection,
} from "utils/ledgerBulkEdit";
import {
  agentOptionLabel,
  agentOptionSecondary,
  isLedgerCancelled,
  ledgerAgentLabel,
  SO_DONE_STATUS_OPTIONS,
  soDoneStatusColor,
  soDoneStatusLabel,
} from "utils/ledgerDisplay";
import {
  buildDateRangeParams,
  COST_DATE_FILTER_FIELDS,
  COST_SORT_KEYS,
  countActiveDateRanges,
  DEFAULT_LEDGER_SORT,
  nextSortState,
  periodToRange,
  rangeToPeriod,
  sanitizeDateRanges,
} from "utils/ledgerListQuery";
import {
  BIZ_CATEGORY_OPTIONS,
  bizCategoryDisplay,
  extractApiMessage,
  formatCostDate,
  formatCostNumber,
  getMany2oneName,
  getSoAgent,
  isAgentPaidPending,
  isProbablyUrl,
  normalizeBizCategory,
} from "./ledgerCostUtils";
import { formatDateDMY } from "utils/dateFormat";

const COST_LIST_STORAGE_KEY = "narvi_cost_list_state";

// Excel export cells that need the same labels as the list
const COST_EXPORT_OVERRIDES = {
  currency_code: (row) => row.currency_code || getMany2oneName(row.currency_id),
  biz_category: (row) => {
    const label = bizCategoryDisplay(row.biz_category, row.biz_category_label);
    return label === "-" ? "" : label;
  },
  invoice_file: (row) => readCostInvoiceFile(row)?.filename || "",
  agent_paid_pending: (row) => (isAgentPaidPending(row) ? "Yes" : ""),
};

// The list shows a pending paid date in blue; the export says so in its own column after "Paid"
const toCostExportColumns = (columns) =>
  columns.flatMap((col) =>
    col.key === "date_agent_paid"
      ? [col, { key: "agent_paid_pending", label: "Paid Pending Approval", type: "text" }]
      : [col]
  );
const LEDGER_COST_BASE = "/admin/ledger/cost";

const defaultCostListState = {
  searchValue: "",
  soNumber: "",
  agentId: "",
  agentLabel: "",
  clientId: "",
  vesselId: "",
  currencyId: "",
  agentPaidStatus: "",
  destination: "",
  bizCategory: "",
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

function readPersistedCostListState() {
  try {
    const raw = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(COST_LIST_STORAGE_KEY) : null;
    if (!raw) return { ...defaultCostListState };
    const parsed = JSON.parse(raw);
    const next = { ...defaultCostListState, ...(parsed && typeof parsed === "object" ? parsed : {}) };
    next.bizCategory = normalizeBizCategory(next.bizCategory);
    next.dateRanges = sanitizeDateRanges(next.dateRanges, COST_DATE_FILTER_FIELDS);
    if (!COST_SORT_KEYS.includes(next.sortBy) || !["asc", "desc"].includes(next.sortOrder)) {
      next.sortBy = DEFAULT_LEDGER_SORT.sortBy;
      next.sortOrder = DEFAULT_LEDGER_SORT.sortOrder;
    }
    return next;
  } catch (error) {
    return { ...defaultCostListState };
  }
}

function writePersistedCostListState(state) {
  try {
    sessionStorage.setItem(COST_LIST_STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    // Ignore storage failures (private mode / quota).
  }
}

function prettyCostDate(value) {
  const raw = formatCostDate(value);
  if (!raw || raw === "-") return "";
  const parts = raw.split("-");
  if (parts.length !== 3) return raw;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(dt.getTime())) return raw;
  return formatDateDMY(dt);
}

function isDueOverdue(row) {
  const due = formatCostDate(row.date_due_agent);
  const paid = formatCostDate(row.date_agent_paid);
  if (!due || due === "-" || (paid && paid !== "-" && !isAgentPaidPending(row))) return false;
  return due < new Date().toISOString().slice(0, 10);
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

const CHECKBOX_COL_W = "44px";

export default function LedgerCost() {
  const toast = useToast();
  const { saveWithDraft } = useSaveWithDraft();
  const history = useHistory();
  const { refreshClients, refreshVessels, refreshDestinations, refreshCurrencies } = useMasterData();
  const savedState = useRef(readPersistedCostListState()).current;
  const agentPicker = useLedgerAgentOptions({ limit: 100 });
  const bulkAgentPicker = useLedgerAgentOptions();
  const [clients, setClients] = useState(() => getCached(MASTER_KEYS.CLIENTS) ?? []);
  const [vessels, setVessels] = useState(() => getCached(MASTER_KEYS.VESSELS) ?? []);
  const [destinations, setDestinations] = useState(() => getCached(MASTER_KEYS.DESTINATIONS) ?? []);
  const [currencies, setCurrencies] = useState(() => getCached(MASTER_KEYS.CURRENCIES) ?? []);
  const [records, setRecords] = useState([]);
  const [serverColumns, setServerColumns] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [searchValue, setSearchValue] = useState(savedState.searchValue);
  const [searchQuery, setSearchQuery] = useState(String(savedState.searchValue || "").trim());
  const [soNumber, setSoNumber] = useState(savedState.soNumber);
  const [soNumberQuery, setSoNumberQuery] = useState(String(savedState.soNumber || "").trim());
  const [agentId, setAgentId] = useState(savedState.agentId);
  const [agentLabel, setAgentLabel] = useState(savedState.agentLabel);
  const [clientId, setClientId] = useState(savedState.clientId);
  const [vesselId, setVesselId] = useState(savedState.vesselId);
  const [currencyId, setCurrencyId] = useState(savedState.currencyId);
  const [agentPaidStatus, setAgentPaidStatus] = useState(
    ["paid", "unpaid"].includes(savedState.agentPaidStatus) ? savedState.agentPaidStatus : ""
  );
  const [destination, setDestination] = useState(savedState.destination);
  const [destinationQuery, setDestinationQuery] = useState(String(savedState.destination || "").trim());
  const [bizCategory, setBizCategory] = useState(savedState.bizCategory);
  const [soDoneStatus, setSoDoneStatus] = useState(savedState.soDoneStatus);
  const [clientCaseRef, setClientCaseRef] = useState(savedState.clientCaseRef);
  const [clientCaseRefQuery, setClientCaseRefQuery] = useState(String(savedState.clientCaseRef || "").trim());
  const [dateRanges, setDateRanges] = useState(savedState.dateRanges);
  const [sortBy, setSortBy] = useState(savedState.sortBy);
  const [sortOrder, setSortOrder] = useState(savedState.sortOrder);
  // Sort the server says it applied (headers show this; the request uses sortBy/sortOrder)
  const [appliedSort, setAppliedSort] = useState({ sortBy: savedState.sortBy, sortOrder: savedState.sortOrder });
  const lastGoodSortRef = useRef({ sortBy: savedState.sortBy, sortOrder: savedState.sortOrder });
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(savedState.showAdvancedFilters);
  const [page, setPage] = useState(savedState.page);
  const [pageSize, setPageSize] = useState(savedState.pageSize);
  // Fetch all: one page_size "all" request (only with a filter, see canFetchAll); remembered for the session
  const [fetchAll, setFetchAll] = useState(Boolean(savedState.fetchAll));
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkError, setBulkError] = useState("");
  const [viewRow, setViewRow] = useState(null);
  const [showCancelled, setShowCancelled] = useState(false);
  const [isBulkSaving, setIsBulkSaving] = useState(false);
  const [bulkProgress, setBulkProgress] = useState(null);
  const [listError, setListError] = useState("");
  const dateApplyPendingRef = useRef(false);

  const { isOpen: isDeleteOpen, onOpen: onDeleteOpen, onClose: onDeleteClose } = useDisclosure();
  const { isOpen: isDateOpen, onOpen: onDateOpen, onClose: onDateClose } = useDisclosure();
  const { isOpen: isBulkOpen, onOpen: onBulkOpen, onClose: onBulkClose } = useDisclosure();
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
  const labelColor = useColorModeValue("gray.700", "gray.200");

  const activeDateCount = countActiveDateRanges(dateRanges, COST_DATE_FILTER_FIELDS);
  const advancedFilterCount =
    [soNumber, agentId, clientId, vesselId, currencyId, agentPaidStatus, destination, bizCategory, soDoneStatus, clientCaseRef].filter(
      (value) => value != null && String(value).trim() !== ""
    ).length + activeDateCount;
  const hasAdvancedFilters = advancedFilterCount > 0;
  // Fetch all only counts while a filter or search is applied
  const useAll = fetchAll && (hasAdvancedFilters || searchQuery !== "");

  const loadRecords = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getLedgerCosts({
        page,
        page_size: useAll ? "all" : pageSize,
        search: searchQuery,
        so_number: soNumberQuery,
        biz_category: normalizeBizCategory(bizCategory),
        agent_id: agentId,
        client_id: clientId,
        vessel_id: vesselId,
        currency_id: currencyId,
        agent_paid_status: agentPaidStatus,
        destination: destinationQuery,
        so_done_status: soDoneStatus,
        client_case_invoice_ref: clientCaseRefQuery,
        state: showCancelled ? "all" : "active",
        sort_by: sortBy,
        sort_order: sortOrder,
        ...buildDateRangeParams(dateRanges, COST_DATE_FILTER_FIELDS),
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
      const applied =
        COST_SORT_KEYS.includes(data.sort_by) && ["asc", "desc"].includes(data.sort_order)
          ? { sortBy: data.sort_by, sortOrder: data.sort_order }
          : { sortBy, sortOrder };
      setAppliedSort(applied);
      lastGoodSortRef.current = { sortBy, sortOrder };
      setListError("");
      if (dateApplyPendingRef.current) {
        dateApplyPendingRef.current = false;
        onDateClose();
      }
    } catch (error) {
      const message = extractApiMessage(error, "Failed to load cost records.");
      toast({
        title: "Error",
        description: message,
        status: "error",
        duration: 5000,
        isClosable: true,
      });
      setListError(message);
      dateApplyPendingRef.current = false;
      if (useAll) setFetchAll(false);
      // Restore the previous sort if the sort request failed
      const good = lastGoodSortRef.current;
      if (good.sortBy !== sortBy || good.sortOrder !== sortOrder) {
        setSortBy(good.sortBy);
        setSortOrder(good.sortOrder);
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
    bizCategory,
    agentId,
    clientId,
    vesselId,
    currencyId,
    agentPaidStatus,
    destinationQuery,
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
    Promise.all([refreshClients(), refreshVessels(), refreshDestinations(), refreshCurrencies()])
      .then(([clientList, vesselList, destinationList, currencyList]) => {
        if (cancelled) return;
        setClients(Array.isArray(clientList) ? clientList : getCached(MASTER_KEYS.CLIENTS) ?? []);
        setVessels(Array.isArray(vesselList) ? vesselList : getCached(MASTER_KEYS.VESSELS) ?? []);
        setDestinations(
          Array.isArray(destinationList) ? destinationList : getCached(MASTER_KEYS.DESTINATIONS) ?? []
        );
        setCurrencies(
          Array.isArray(currencyList) ? currencyList : getCached(MASTER_KEYS.CURRENCIES) ?? []
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [refreshClients, refreshVessels, refreshDestinations, refreshCurrencies]);

  // Keep the persisted agent in the picker so its label always shows
  const { pin: pinFilterAgent } = agentPicker;
  useEffect(() => {
    if (savedState.agentId && savedState.agentLabel) {
      pinFilterAgent({ id: savedState.agentId, name: savedState.agentLabel });
    }
  }, [pinFilterAgent, savedState.agentId, savedState.agentLabel]);

  useEffect(() => {
    writePersistedCostListState({
      searchValue,
      soNumber,
      agentId,
      agentLabel,
      clientId,
      vesselId,
      currencyId,
      agentPaidStatus,
      destination,
      bizCategory,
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
    agentId,
    agentLabel,
    clientId,
    vesselId,
    currencyId,
    agentPaidStatus,
    destination,
    bizCategory,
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

  const isFirstSearchRun = useRef(true);
  useEffect(() => {
    if (isFirstSearchRun.current) {
      isFirstSearchRun.current = false;
      return;
    }
    const timer = setTimeout(() => {
      setSearchQuery(searchValue.trim());
      setSoNumberQuery(soNumber.trim());
      setDestinationQuery(destination.trim());
      setClientCaseRefQuery(clientCaseRef.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchValue, soNumber, destination, clientCaseRef]);

  // Selection is cleared on any filter, search or sort change (not on page change)
  useEffect(() => {
    setSelectedIds([]);
  }, [
    searchQuery,
    soNumberQuery,
    destinationQuery,
    clientCaseRefQuery,
    agentId,
    clientId,
    vesselId,
    currencyId,
    agentPaidStatus,
    bizCategory,
    soDoneStatus,
    dateRanges,
    showCancelled,
    sortBy,
    sortOrder,
  ]);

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
    setAgentId("");
    setAgentLabel("");
    setClientId("");
    setVesselId("");
    setCurrencyId("");
    setAgentPaidStatus("");
    setDestination("");
    setDestinationQuery("");
    setBizCategory("");
    setSoDoneStatus("");
    setClientCaseRef("");
    setClientCaseRefQuery("");
    setDateRanges({});
    setPage(1);
  };

  const handleSort = (key) => {
    const next = nextSortState({ sortBy: appliedSort.sortBy, sortOrder: appliedSort.sortOrder }, key);
    setSortBy(next.sortBy);
    setSortOrder(next.sortOrder);
    setPage(1);
  };

  const handleApplyDates = (ranges) => {
    const next = sanitizeDateRanges(ranges, COST_DATE_FILTER_FIELDS);
    if (JSON.stringify(next) === JSON.stringify(dateRanges)) {
      onDateClose();
      return;
    }
    dateApplyPendingRef.current = true;
    setListError("");
    setDateRanges(next);
    setPage(1);
  };

  // Year / month quick filter on the agent invoice date (whole year, or one month of it)
  const periodNow = rangeToPeriod(dateRanges.date_agent_invoice_from, dateRanges.date_agent_invoice_to);
  const periodYears = Array.from({ length: 8 }, (_, i) => String(new Date().getFullYear() + 1 - i));
  const handlePeriodChange = (year, month) => {
    const range = periodToRange(year, year ? month : "");
    const next = { ...dateRanges };
    delete next.date_agent_invoice_from;
    delete next.date_agent_invoice_to;
    if (range.from) {
      next.date_agent_invoice_from = range.from;
      next.date_agent_invoice_to = range.to;
    }
    setDateRanges(next);
    setPage(1);
  };

  const handleClearDates = () => {
    if (Object.keys(dateRanges).length === 0) {
      onDateClose();
      return;
    }
    dateApplyPendingRef.current = true;
    setDateRanges({});
    setPage(1);
  };

  const handleOpenCreate = () => {
    history.push("/admin/ledger/cost/form");
  };

  const handleOpenEdit = (row) => {
    history.push(buildLedgerEditPath({ base: LEDGER_COST_BASE, view: readLedgerEditView("cost"), id: row.id }));
  };

  const handleConfirmCancel = async () => {
    if (deleteId == null) return;
    setIsSaving(true);
    try {
      const res = await cancelLedgerCost(deleteId);
      toast({
        title: "Success",
        description: res?.message || res?.result?.message || "Cost cancelled successfully.",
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

  // Bulk edit
  // Cancelled records are read-only, so they cannot be bulk edited
  const pageIds = records.filter((row) => !isLedgerCancelled(row)).map((row) => row.id);
  const selectedOnPage = pageIds.filter((rowId) => selectedIds.includes(rowId));
  const allOnPageSelected = pageIds.length > 0 && selectedOnPage.length === pageIds.length;
  const someOnPageSelected = selectedOnPage.length > 0 && !allOnPageSelected;
  const selectionError = validateBulkSelection(selectedIds, LEDGER_SELECTION_MAX);
  const overBulkLimit = selectedIds.length > LEDGER_SELECTION_MAX;

  const toggleRow = (rowId) => {
    setSelectedIds((prev) => (prev.includes(rowId) ? prev.filter((x) => x !== rowId) : [...prev, rowId]));
  };
  const togglePage = () => {
    setSelectedIds((prev) =>
      allOnPageSelected
        ? prev.filter((x) => !pageIds.includes(x))
        : [...prev, ...pageIds.filter((x) => !prev.includes(x))]
    );
  };

  const editSelectionError = validateEditSelection(selectedIds);
  const overEditLimit = selectedIds.length > LEDGER_EDIT_MAX_ROWS;

  const handleEditSelected = () => {
    if (validateEditSelection(selectedIds)) return;
    history.push(
      buildLedgerEditPath({ base: LEDGER_COST_BASE, view: readLedgerEditView("cost"), ids: selectedIds })
    );
  };

  const handleOpenBulk = () => {
    setBulkError("");
    onBulkOpen();
  };

  const handleBulkSubmit = async (enabledValues) => {
    const invalid = validateBulkSelection(selectedIds, LEDGER_SELECTION_MAX);
    if (invalid) {
      setBulkError(invalid);
      return;
    }
    setIsBulkSaving(true);
    setBulkError("");
    setBulkProgress(null);
    try {
      const payload = buildBulkUpdatePayload(selectedIds, enabledValues, COST_BULK_FIELDS);
      // Retry requests: all ids in chunks of BULK_MAX_IDS, narrowed to the failed ids after a partial save.
      const draftRequests = buildChunkedBulkRetryRequests("bulkUpdateLedgerCosts", payload);
      let lastError = null;
      const result = await saveWithDraft({
        module: "ledgerCostBulk",
        mode: "update",
        recordId: ledgerBulkRecordId(payload.ids),
        label: `${payload.ids.length} cost record${payload.ids.length === 1 ? "" : "s"}`,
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
                return await bulkUpdateLedgerCosts(chunk);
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
              ...buildChunkedBulkRetryRequests("bulkUpdateLedgerCosts", payload, res.failedIds)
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
      toast({
        title: failedCount ? "Partly updated" : "Success",
        description: failedCount
          ? `Updated ${result.updated_count} records, ${failedCount} not updated${result.message ? ` (${result.message})` : ""}. Retry them from Drafts.`
          : `Updated ${result.updated_count} records (${(result.updated_fields || []).join(", ")})`,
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
      setIsBulkSaving(false);
      setBulkProgress(null);
    }
  };

  const renderBulkAgentPicker = (value, onChange, disabled) => (
    <SearchableSelect
      value={value === "" || value == null ? "" : String(value)}
      onChange={(next) => {
        const picked = bulkAgentPicker.options.find((a) => String(a.id) === String(next));
        if (picked) bulkAgentPicker.pin(picked);
        onChange(next || "");
      }}
      options={bulkAgentPicker.options.map((a) => ({ ...a, name: agentOptionLabel(a) }))}
      placeholder="Select agent..."
      serverSideSearch
      onSearchChange={bulkAgentPicker.onSearchChange}
      isLoading={bulkAgentPicker.isLoading}
      formatOption={agentOptionLabel}
      renderOption={renderAgentOption}
      isDisabled={disabled}
      size="sm"
      bg={inputBg}
    />
  );

  function renderAgentOption(option) {
    return (
      <Box>
        <Text fontSize="sm" fontWeight="600" color={labelColor}>
          {agentOptionLabel(option)}
        </Text>
        {agentOptionSecondary(option) ? (
          <Text fontSize="xs" color={mutedColor} noOfLines={1}>
            {agentOptionSecondary(option)}
          </Text>
        ) : null}
      </Box>
    );
  }

  const agentFilterOptions = agentPicker.options.map((agent) => ({
    ...agent,
    name: agentOptionLabel(agent),
  }));
  const clientOptions = (Array.isArray(clients) ? clients : []).map((client) => ({
    ...client,
    name: client.name || client.client_code || `Client ${client.id}`,
  }));
  const vesselOptions = (Array.isArray(vessels) ? vessels : []).map((vessel) => ({
    ...vessel,
    name: vessel.name || vessel.vessel_name || `Vessel ${vessel.id}`,
  }));
  const currencyFilterOptions = (Array.isArray(currencies) ? currencies : []).map((c) => ({
    ...c,
    name: c.name || c.code || `Currency ${c.id}`,
  }));
  const destinationOptions = (Array.isArray(destinations) ? destinations : []).map((item) => ({
    ...item,
    name: item.name || item.destination || `Destination ${item.id}`,
  }));

  // Same filter values the list sends; the summary endpoint takes them as its request body
  const summaryFilters = useMemo(
    () => ({
      search: searchQuery,
      so_number: soNumberQuery,
      biz_category: normalizeBizCategory(bizCategory),
      agent_id: agentId,
      client_id: clientId,
      vessel_id: vesselId,
      currency_id: currencyId,
      agent_paid_status: agentPaidStatus,
      destination: destinationQuery,
      so_done_status: soDoneStatus,
      client_case_invoice_ref: clientCaseRefQuery,
      state: showCancelled ? "all" : "active",
      ...buildDateRangeParams(dateRanges, COST_DATE_FILTER_FIELDS),
    }),
    [
      searchQuery,
      soNumberQuery,
      bizCategory,
      agentId,
      clientId,
      vesselId,
      currencyId,
      agentPaidStatus,
      destinationQuery,
      soDoneStatus,
      clientCaseRefQuery,
      showCancelled,
      dateRanges,
    ]
  );
  const isAdvancedPanelOpen = showAdvancedFilters || hasAdvancedFilters;

  // Select all N matching: loaded rows with Fetch all on, otherwise one page_size "all" request with the list filters
  const fetchAllRecords = useCallback(async () => {
    const data = await getLedgerCosts({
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
    py: 3,
    px: 4,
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
    py: 3,
    px: 4,
    borderColor: tableBorderColor,
    fontSize: "sm",
  };

  const displaySo = (row) => {
    const name = getMany2oneName(row.sale_order_id);
    if (name) return name;
    if (row.so_number) return String(row.so_number).startsWith("SO") ? row.so_number : `SO-${row.so_number}`;
    return "";
  };

  const dash = <Text color="gray.400">—</Text>;

  // Agent invoice file of one row: upload / replace / remove / download, then refresh just that row
  const showFileError = (error, fallback) =>
    toast({
      title: "Error",
      description: extractApiMessage(error, fallback),
      status: "error",
      duration: 5000,
      isClosable: true,
    });

  const refreshRowFile = async (id) => {
    const fresh = await getLedgerCostById(id);
    setRecords((prev) => prev.map((r) => (r.id === id ? { ...r, invoice_file: fresh?.invoice_file ?? null } : r)));
  };

  const handleRowFileUpload = async (row, file) => {
    const problem = validateCostInvoiceFile(file);
    if (problem) {
      showFileError(new Error(problem), problem);
      return;
    }
    try {
      await uploadLedgerCostInvoiceFile(row.id, file);
      await refreshRowFile(row.id);
    } catch (error) {
      showFileError(error, "Failed to upload the invoice file.");
    }
  };

  const handleRowFileDelete = async (row) => {
    try {
      await deleteLedgerCostInvoiceFile(row.id);
      await refreshRowFile(row.id);
    } catch (error) {
      showFileError(error, "Failed to remove the invoice file.");
    }
  };

  const handleRowFileDownload = async (row, file) => {
    try {
      saveDownloadedFile(await downloadLedgerCostInvoiceFile(file, row.id), file);
    } catch (error) {
      showFileError(error, "Failed to download the invoice file.");
    }
  };

  // Cell content for COST_COLUMNS (the SO Number column is rendered separately, it is sticky)
  const renderCell = (col, row) => {
    switch (col.key) {
      case "so_create_date":
      case "date_agent_invoice": {
        const text = prettyCostDate(row[col.key]);
        return text ? <Text whiteSpace="nowrap">{text}</Text> : dash;
      }
      case "so_done_status":
        return soDoneStatusLabel(row) === "-" ? (
          dash
        ) : (
          <Badge
            colorScheme={soDoneStatusColor(row.so_done_status)}
            fontSize="2xs"
            whiteSpace="nowrap"
            variant="subtle"
          >
            {soDoneStatusLabel(row)}
          </Badge>
        );
      case "issued_by":
        return <TruncatedText value={row.issued_by || ""} maxW="160px" />;
      case "agent":
      case "agent_label": {
        const name = ledgerAgentLabel(row) || getMany2oneName(row.agent_id) || "";
        const second = agentOptionSecondary(row.agent_detail);
        return (
          <>
            <TruncatedText value={name} maxW="280px" />
            {second && second !== name ? (
              <Text fontSize="xs" color={mutedColor} maxW="280px" title={second}>
                {second}
              </Text>
            ) : null}
          </>
        );
      }
      case "so_agent": {
        // Only the SO's agent: getSoAgent(row) alone would fall back to the cost's own agent_id
        const soAgentName =
          getSoAgent({ so_agent_id: row.so_agent_id ?? false })?.name ||
          (row.so_agent ? String(row.so_agent) : "");
        return soAgentName ? (
          <>
            <TruncatedText value={soAgentName} maxW="200px" />
            {row.so_agent_mismatch === true ? (
              <Badge colorScheme="orange" variant="subtle" fontSize="2xs" textTransform="none">
                Differs from cost agent
              </Badge>
            ) : null}
          </>
        ) : (
          dash
        );
      }
      case "client":
        return <TruncatedText value={row.client || getMany2oneName(row.client_id)} maxW="260px" />;
      case "vessel_name":
        return <TruncatedText value={row.vessel_name || getMany2oneName(row.vessel_id)} maxW="240px" />;
      case "destination":
        return <TruncatedText value={row.destination} maxW="260px" />;
      case "biz_category": {
        const bizKey = normalizeBizCategory(row.biz_category);
        const bizLabel = bizCategoryDisplay(row.biz_category, row.biz_category_label);
        return bizLabel && bizLabel !== "-" ? (
          <Badge
            colorScheme={bizKey === "bunker" ? "orange" : "purple"}
            variant="subtle"
            borderRadius="full"
            px={2.5}
            py={0.5}
            fontSize="xs"
            textTransform="none"
          >
            {bizLabel}
          </Badge>
        ) : (
          dash
        );
      }
      case "currency_code":
        return <Text>{row.currency_code || getMany2oneName(row.currency_id) || "—"}</Text>;
      case "currency_amount":
        return (
          <Text fontWeight="700" sx={{ fontVariantNumeric: "tabular-nums" }} whiteSpace="nowrap">
            {formatCostNumber(row.currency_amount)}
          </Text>
        );
      case "roe_invoice_date":
        return row.roe_invoice_date ? (
          <Flex align="center" justify="flex-end" whiteSpace="nowrap">
            <Text sx={{ fontVariantNumeric: "tabular-nums" }}>{formatCostNumber(row.roe_invoice_date, 6)}</Text>
            <LedgerAutoTag mode={row.roe_manual ? "manual" : "auto"} compact />
          </Flex>
        ) : (
          dash
        );
      case "usd_cost":
        return (
          <Text fontWeight="600" sx={{ fontVariantNumeric: "tabular-nums" }} whiteSpace="nowrap">
            {formatCostNumber(row.usd_cost)}
          </Text>
        );
      case "gst_in_amount":
        return (
          <Text sx={{ fontVariantNumeric: "tabular-nums" }} whiteSpace="nowrap">
            {formatCostNumber(row[col.key])}
          </Text>
        );
      case "date_due_agent": {
        const dueDate = prettyCostDate(row.date_due_agent);
        if (!dueDate) return dash;
        return (
          <Flex align="center" whiteSpace="nowrap">
            {isDueOverdue(row) ? (
              <Badge colorScheme="red" variant="subtle" borderRadius="full" px={2} textTransform="none">
                {dueDate}
              </Badge>
            ) : (
              dueDate
            )}
            <LedgerAutoTag mode={row.date_due_manual ? "manual" : "auto"} compact />
          </Flex>
        );
      }
      case "date_agent_paid": {
        const paidDate = prettyCostDate(row.date_agent_paid);
        const pending = isAgentPaidPending(row);
        return paidDate ? (
          <Tooltip label="Pending approval, payment not processed yet" isDisabled={!pending} hasArrow>
            <Badge
              colorScheme={pending ? "blue" : "green"}
              variant="subtle"
              borderRadius="full"
              px={2}
              textTransform="none"
            >
              {paidDate}
            </Badge>
          </Tooltip>
        ) : (
          dash
        );
      }
      case "invoice_file": {
        const file = readCostInvoiceFile(row);
        const cancelled = isLedgerCancelled(row);
        if (!file && cancelled) return dash;
        return (
          <LedgerCostFileCell
            file={file}
            inputId={`cost-invoice-file-${row.id}`}
            canEdit={!cancelled}
            onUpload={(picked) => handleRowFileUpload(row, picked)}
            onDelete={() => handleRowFileDelete(row)}
            onDownload={(f) => handleRowFileDownload(row, f)}
          />
        );
      }
      case "invoice_link": {
        const invoiceUrl =
          row.invoice_link && row.invoice_link !== false ? String(row.invoice_link) : "";
        if (!invoiceUrl) return dash;
        return isProbablyUrl(invoiceUrl) ? (
          <Button
            as="a"
            href={invoiceUrl}
            target="_blank"
            rel="noopener noreferrer"
            size="xs"
            variant="outline"
            colorScheme="blue"
            rightIcon={<Icon as={MdOpenInNew} />}
          >
            Open
          </Button>
        ) : (
          <TruncatedText value={invoiceUrl} maxW="120px" />
        );
      }
      default:
        // text / longtext (client case ref, invoice number, internal remarks)
        return <TruncatedText value={row[col.key]} maxW="200px" />;
    }
  };

  const isNumericCol = (col) => col.type === "number" || col.type === "roe";
  // Labels come from the server `columns`; the order is the client's fixed order (arrangeCostColumns).
  // SO Number stays the sticky first column
  const costColumns = arrangeCostColumns(mergeServerColumns(serverColumns, COST_COLUMNS));
  const listColumns = costColumns.filter((col) => col.key !== "so_number");
  const soColumn = costColumns.find((col) => col.key === "so_number") || COST_COLUMNS[0];
  const tableMinW = `${
    [soColumn, ...listColumns].reduce((sum, col) => sum + parseInt(col.minW, 10), 0) + 160
  }px`;

  // Show cancelled / Fetch all sit above the table, next to the selection tools
  const listToggles = (
    <HStack spacing={5} ml="auto" wrap="wrap">
            <FormControl w="auto" display="flex" alignItems="center" gap={2}>
        <Switch
          id="cost-show-cancelled"
          isChecked={showCancelled}
          onChange={(e) => {
            setShowCancelled(e.target.checked);
            setPage(1);
          }}
        />
        <FormLabel htmlFor="cost-show-cancelled" m={0} whiteSpace="nowrap" fontSize="xs" fontWeight="600">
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
              Cost DB
            </Heading>
            <Text fontSize="sm" color="gray.500">
              Agent invoice costs linked to shipping orders
            </Text>
          </Box>
          <HStack spacing={2}>
            <LedgerExportButton
              // Typed filters apply after a short delay; exporting before that would use the previous ones
              isDisabled={
                searchValue.trim() !== searchQuery ||
                soNumber.trim() !== soNumberQuery ||
                destination.trim() !== destinationQuery ||
                clientCaseRef.trim() !== clientCaseRefQuery
              }
              fetchList={getLedgerCosts}
              params={{ ...summaryFilters, sort_by: sortBy, sort_order: sortOrder }}
              selectedIds={selectedIds}
              columns={toCostExportColumns(costColumns)}
              overrides={COST_EXPORT_OVERRIDES}
              sheetName="Cost DB"
              fileName="Cost_DB"
            />
            <Button leftIcon={<Icon as={MdAdd} />} colorScheme="blue" size="sm" onClick={handleOpenCreate}>
              New Cost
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
                  placeholder="Search SO, invoice number, destination, agent, agent code, company, client, client case ref..."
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
            <Box
              mt={5}
              pt={5}
              px={{ base: 1, md: 2 }}
              borderTop="1px"
              borderColor={borderColor}
            >
              <Flex justify="space-between" align="center" mb={4} gap={3} wrap="wrap">
                <Text fontSize="sm" fontWeight="600">
                  Filter by specific fields
                </Text>
                <HStack spacing={3} wrap="wrap">
                  <Button
                    size="sm"
                    variant={activeDateCount > 0 ? "solid" : "outline"}
                    colorScheme={activeDateCount > 0 ? "blue" : "gray"}
                    leftIcon={<Icon as={MdDateRange} />}
                    onClick={onDateOpen}
                  >
                    {activeDateCount > 0 ? "Edit Date Filter" : "Filter by Dates"}
                  </Button>
                  {hasAdvancedFilters && (
                    <Button
                      size="sm"
                      variant="outline"
                      colorScheme="red"
                      onClick={handleClearAdvancedFilters}
                    >
                      Clear All
                    </Button>
                  )}
                </HStack>
              </Flex>
              <SimpleGrid
                columns={{ base: 1, md: 2, xl: 3 }}
                columnGap={{ base: 4, md: 8 }}
                rowGap={4}
              >
                <FormControl>
                  <FormLabel {...filterLabelProps}>SO Number</FormLabel>
                  <Input
                    placeholder="Filter by SO number"
                    value={soNumber}
                    onChange={(e) => setSoNumber(e.target.value)}
                    autoComplete="off"
                    name="cost-filter-so-number"
                    {...controlProps}
                  />
                </FormControl>
                <FormControl>
                  <FormLabel {...filterLabelProps}>Agent</FormLabel>
                  <SearchableSelect
                    value={agentId}
                    onChange={(value) => {
                      const picked = agentPicker.options.find((a) => String(a.id) === String(value));
                      if (picked) agentPicker.pin(picked);
                      setAgentId(value ? String(value) : "");
                      setAgentLabel(picked ? agentOptionLabel(picked) : "");
                      setPage(1);
                    }}
                    options={agentFilterOptions}
                    placeholder="All agents"
                    serverSideSearch
                    onSearchChange={agentPicker.onSearchChange}
                    isLoading={agentPicker.isLoading}
                    formatOption={agentOptionLabel}
                    renderOption={renderAgentOption}
                    fallbackDisplay={agentLabel}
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
                  <FormLabel {...filterLabelProps}>Vessel</FormLabel>
                  <SearchableSelect
                    value={vesselId}
                    onChange={(value) => {
                      setVesselId(value || "");
                      setPage(1);
                    }}
                    options={vesselOptions}
                    placeholder="All vessels"
                    {...controlProps}
                  />
                </FormControl>
                <FormControl>
                  <FormLabel {...filterLabelProps}>Currency</FormLabel>
                  <SearchableSelect
                    value={currencyId}
                    onChange={(value) => {
                      setCurrencyId(value ? String(value) : "");
                      setPage(1);
                    }}
                    options={currencyFilterOptions}
                    placeholder="All currencies"
                    {...controlProps}
                  />
                </FormControl>
                <FormControl>
                  <FormLabel {...filterLabelProps}>Agent Invoice Year</FormLabel>
                  <Select
                    value={periodNow.year}
                    onChange={(e) => handlePeriodChange(e.target.value, periodNow.month)}
                    {...controlProps}
                  >
                    <option value="">All years</option>
                    {periodYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </Select>
                </FormControl>
                <FormControl>
                  <FormLabel {...filterLabelProps}>Agent Invoice Month</FormLabel>
                  <Select
                    value={periodNow.month}
                    isDisabled={!periodNow.year}
                    onChange={(e) => handlePeriodChange(periodNow.year, e.target.value)}
                    {...controlProps}
                  >
                    <option value="">{periodNow.year ? "Whole year" : "Pick a year first"}</option>
                    {["January","February","March","April","May","June","July","August","September","October","November","December"].map((name, i) => (
                      <option key={name} value={String(i + 1)}>
                        {name}
                      </option>
                    ))}
                  </Select>
                </FormControl>
                <FormControl>
                  <FormLabel {...filterLabelProps}>Date Agent Paid</FormLabel>
                  <Select
                    value={agentPaidStatus}
                    onChange={(e) => {
                      setAgentPaidStatus(e.target.value);
                      setPage(1);
                    }}
                    {...controlProps}
                  >
                    <option value="">All</option>
                    <option value="paid">Paid</option>
                    <option value="unpaid">Unpaid</option>
                  </Select>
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
                  <FormLabel {...filterLabelProps}>Biz Category</FormLabel>
                  <Select
                    value={bizCategory}
                    onChange={(e) => {
                      setBizCategory(e.target.value);
                      setPage(1);
                    }}
                    {...controlProps}
                  >
                    <option value="">All categories</option>
                    {BIZ_CATEGORY_OPTIONS.map((option) => (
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
                    name="cost-filter-client-case-ref"
                    {...controlProps}
                  />
                </FormControl>
              </SimpleGrid>
            </Box>
          </Collapse>
        </Box>

        <Box bg={cardBg} border="1px" borderColor={borderColor} borderRadius="lg" overflow="hidden">
          {(selectedIds.length > 0 || totalCount > 0) && (
            <Flex
              px={4}
              py={3}
              gap={3}
              align="center"
              wrap="wrap"
              borderBottom="1px"
              borderColor={tableBorderColor}
            >
              <LedgerSelectAllButton totalCount={totalCount} isLoading={isSelectingAll} isDisabled={isLoading} onClick={selectAll} />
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
                isDisabled={Boolean(selectionError)}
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
              {overBulkLimit && (
                <Text fontSize="xs" color="red.500">
                  {selectionError}
                </Text>
              )}
                </>
              )}
            {listToggles}
            </Flex>
          )}
          <CostSelectionSummary
            ids={selectedIds}
            filters={summaryFilters}
            hasFilters={hasAdvancedFilters || searchQuery !== ""}
            borderColor={tableBorderColor}
          />
          {records.length === 0 && (
            <Flex px={4} py={2} borderBottom="1px" borderColor={tableBorderColor}>
              {listToggles}
            </Flex>
          )}
          {isLoading && records.length === 0 ? (
            <Flex justify="center" align="center" py={16}>
              <Spinner />
            </Flex>
          ) : records.length === 0 ? (
            <VStack spacing={3} py={16} px={6} textAlign="center">
              <Icon as={MdReceipt} boxSize={10} color="gray.400" />
              <Text fontWeight="700" color="gray.700">
                No cost records found
              </Text>
              <Text fontSize="sm" color="gray.500" maxW="360px">
                {searchQuery || hasAdvancedFilters
                  ? "Try clearing search or filters to see more results."
                  : "Create an agent invoice cost to see it listed here."}
              </Text>
              {!searchQuery && !hasAdvancedFilters && (
                <Button mt={1} size="sm" colorScheme="blue" leftIcon={<Icon as={MdAdd} />} onClick={handleOpenCreate}>
                  New Cost
                </Button>
              )}
            </VStack>
          ) : (
            <>
              <Box
                overflowX="auto"
                overflowY="auto"
                maxH="600px"
                opacity={isLoading ? 0.6 : 1}
                aria-busy={isLoading}
                sx={{
                  "&::-webkit-scrollbar": { height: "8px" },
                  "&::-webkit-scrollbar-thumb": { background: "gray.300", borderRadius: "4px" },
                }}
              >
                <Table size="sm" variant="simple" minW={tableMinW}>
                  <Thead position="sticky" top={0} zIndex={5}>
                    <Tr>
                      <Th {...thProps} position="sticky" left={0} zIndex={3} w={CHECKBOX_COL_W} minW={CHECKBOX_COL_W} px={3}>
                        <Checkbox
                          size="sm"
                          colorScheme="blue"
                          isChecked={allOnPageSelected}
                          isIndeterminate={someOnPageSelected}
                          onChange={togglePage}
                          aria-label="Select all rows on this page"
                        />
                      </Th>
                      <LedgerSortableHeader
                        {...thProps}
                        position="sticky"
                        left={CHECKBOX_COL_W}
                        zIndex={3}
                        minW={soColumn.minW}
                        label={soColumn.label}
                        sortKey={soColumn.sortKey}
                        sortBy={appliedSort.sortBy}
                        sortOrder={appliedSort.sortOrder}
                        onSort={handleSort}
                        isPending={isLoading}
                      />
                      {listColumns.map((col) =>
                        col.sortKey ? (
                          <LedgerSortableHeader
                            key={col.key}
                            {...thProps}
                            isNumeric={isNumericCol(col)}
                            minW={col.minW}
                            label={col.label}
                            sortKey={col.sortKey}
                            sortBy={appliedSort.sortBy}
                            sortOrder={appliedSort.sortOrder}
                            onSort={handleSort}
                            isPending={isLoading}
                          />
                        ) : (
                          <Th key={col.key} {...thProps} isNumeric={isNumericCol(col)} minW={col.minW}>
                            {col.label}
                          </Th>
                        )
                      )}
                      <Th {...thProps} position="sticky" right={0} zIndex={3} minW="108px" textAlign="center">
                        Actions
                      </Th>
                    </Tr>
                  </Thead>
                  <Tbody>
                    {records.map((row, index) => {
                      const rowBg = index % 2 === 0 ? tableRowBg : tableRowBgAlt;
                      const isSelected = selectedIds.includes(row.id);
                      return (
                        <Tr
                          key={row.id}
                          bg={isSelected ? hoverBg : rowBg}
                          _hover={{ bg: hoverBg }}
                          sx={{ "& td": { bg: "inherit" } }}
                        >
                          <Td
                            {...tdProps}
                            px={3}
                            position="sticky"
                            left={0}
                            zIndex={1}
                            w={CHECKBOX_COL_W}
                            minW={CHECKBOX_COL_W}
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
                          <Td
                            {...tdProps}
                            position="sticky"
                            left={CHECKBOX_COL_W}
                            zIndex={1}
                            boxShadow="inset -1px 0 0 var(--chakra-colors-gray-200)"
                          >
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
                          </Td>
                          {listColumns.map((col) => (
                            <Td key={col.key} {...tdProps} isNumeric={isNumericCol(col)}>
                              {renderCell(col, row)}
                            </Td>
                          ))}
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
                                  aria-label="View cost"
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
                                      aria-label="Edit cost"
                                      icon={<MdEdit />}
                                      size="sm"
                                      variant="outline"
                                      colorScheme="blue"
                                      onClick={() => handleOpenEdit(row)}
                                    />
                                  </Tooltip>
                                  <Tooltip label="Cancel" hasArrow>
                                    <IconButton
                                      aria-label="Cancel cost"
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
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setPage(page - 1)}
                      isDisabled={!hasPrevious}
                    >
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
        fields={COST_DATE_FILTER_FIELDS}
        value={dateRanges}
        onApply={handleApplyDates}
        onClear={handleClearDates}
        isLoading={isLoading && dateApplyPendingRef.current}
        error={isDateOpen ? listError : ""}
      />

      <LedgerRecordViewModal
        isOpen={Boolean(viewRow)}
        onClose={() => setViewRow(null)}
        title={viewRow ? `Cost ${displaySo(viewRow)}` : "Cost"}
        record={viewRow}
        columns={costColumns}
        onEdit={() => {
          const row = viewRow;
          setViewRow(null);
          handleOpenEdit(row);
        }}
      />

      <LedgerBulkEditModal
        isOpen={isBulkOpen}
        onClose={onBulkClose}
        fields={COST_BULK_FIELDS}
        count={selectedIds.length}
        maxIds={LEDGER_SELECTION_MAX}
        progress={bulkProgress}
        onSubmit={handleBulkSubmit}
        isSubmitting={isBulkSaving}
        error={bulkError}
        renderAgentPicker={renderBulkAgentPicker}
        currencyOptions={(Array.isArray(currencies) ? currencies : []).map((c) => ({
          id: c.id,
          name: c.name || c.code || `Currency ${c.id}`,
        }))}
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
            <AlertDialogHeader>Cancel cost</AlertDialogHeader>
            <AlertDialogBody>
              A submitted record is not supposed to be deleted permanently but it can be cancelled. A cancelled
              record can no longer be edited.
            </AlertDialogBody>
            <AlertDialogFooter>
              <Button ref={cancelDeleteRef} onClick={onDeleteClose} isDisabled={isSaving}>
                Keep record
              </Button>
              <Button colorScheme="red" ml={3} onClick={handleConfirmCancel} isLoading={isSaving}>
                Cancel cost
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialogOverlay>
      </AlertDialog>
    </Box>
  );
}
