import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Badge,
  Box,
  Button,
  Checkbox,
  Flex,
  FormControl,
  FormLabel,
  Heading,
  HStack,
  Icon,
  Input,
  Link,
  ScaleFade,
  Select,
  SimpleGrid,
  Spinner,
  IconButton,
  Text,
  Textarea,
  Tooltip,
  useColorModeValue,
  useToast,
} from "@chakra-ui/react";
import {
  MdArrowBack,
  MdCheckCircle,
  MdChevronLeft,
  MdChevronRight,
  MdCloudQueue,
  MdInfoOutline,
} from "react-icons/md";
import { useHistory, useLocation, useParams } from "react-router-dom";
import SearchableSelect from "components/forms/SearchableSelect";
import LedgerDuplicateInvoiceModal from "components/ledger/LedgerDuplicateInvoiceModal";
import LedgerCostInvoiceFileField from "components/ledger/LedgerCostInvoiceFileField";
import LedgerEditViewToggle from "components/ledger/LedgerEditViewToggle";
import { buildLedgerEditPath, parseEditIds, writeLedgerEditView } from "utils/ledgerEditNav";
import { saveDownloadedFile } from "utils/ledgerEconomy";
import { useCostFilePreview } from "hooks/useLedgerFilePreview";
import { readCostInvoiceFile, validateCostInvoiceFile } from "utils/ledgerCostInvoiceFile";
import { getShippingOrders } from "api/shippingOrders";
import {
  checkLedgerCostInvoices,
  createLedgerCost,
  deleteLedgerCostInvoiceFile,
  downloadLedgerCostInvoiceFile,
  findCostInvoicesUnderOtherAgents,
  getLedgerCostById,
  updateLedgerCost,
  uploadLedgerCostInvoiceFile,
} from "api/ledgerCost";
import { useMasterData } from "hooks/useMasterData";
import useLedgerAgentOptions from "hooks/useLedgerAgentOptions";
import useLedgerIssuerOptions from "hooks/useLedgerIssuerOptions";
import { getCached, MASTER_KEYS } from "utils/masterDataCache";
import {
  agentOptionLabel,
  agentPickerLabel,
  withAgentDbId,
  agentOptionSecondary,
  ledgerAgentLabel,
  destinationParts,
  isLedgerCancelled,
  soDoneStatusColor,
  soDoneStatusLabel,
} from "utils/ledgerDisplay";
import {
  invoiceNumbersKey,
  shouldPrecheckInvoices,
  splitInvoiceNumbers,
} from "utils/ledgerInvoiceNumbers";
import CostEntryTableView from "./CostEntryTableView";
import { CostDueField, CostRoeField } from "./CostAutoFields";
import {
  applyComputedFromRecord,
  BIZ_CATEGORY_OPTIONS,
  buildCreatePayload,
  buildUpdatePayload,
  emptyCostForm,
  extractApiMessage,
  extractLedgerCostRecord,
  fillCostFromShippingOrder,
  formatCostNumber,
  formatSoLabel,
  getMany2oneName,
  getSoAgent,
  getWritableCostSignature,
  isProbablyUrl,
  isShippingStatusOrder,
  isSoAgentMismatch,
  recordToForm,
  validateCostForm,
} from "./ledgerCostUtils";
import DateField from "components/forms/DateField";
import { getLedgerAgentOptions } from "api/ledgerShared";
import { agentCurrencyPatch } from "utils/ledgerAgentCurrency";

const SO_PAGE_SIZE = 50;
const LIST_PATH = "/admin/ledger/cost";
const FORM_PATH = "/admin/ledger/cost/form";
const AUTOSAVE_DELAY_MS = 700;

// Agent + normalised invoice numbers: a duplicate block lasts until either changes
const invoiceCheckKey = (form) =>
  `${form.agent_id}|${form.sale_order_id}|${splitInvoiceNumbers(form.invoices)
    .map((n) => n.toLowerCase())
    .sort()
    .join("|")}`;

function CostAutosaveBadge({ mode, savedCaption, pulse, blockedCaption }) {
  const palettes = {
    saved: {
      bg: useColorModeValue("green.50", "green.900"),
      color: useColorModeValue("green.700", "green.200"),
      border: useColorModeValue("green.200", "green.700"),
    },
    saving: {
      bg: useColorModeValue("blue.50", "blue.900"),
      color: useColorModeValue("blue.700", "blue.200"),
      border: useColorModeValue("blue.200", "blue.700"),
    },
    pending: {
      bg: useColorModeValue("orange.50", "orange.900"),
      color: useColorModeValue("orange.700", "orange.200"),
      border: useColorModeValue("orange.200", "orange.700"),
    },
    blocked: {
      bg: useColorModeValue("red.50", "red.900"),
      color: useColorModeValue("red.700", "red.200"),
      border: useColorModeValue("red.200", "red.700"),
    },
    idle: {
      bg: useColorModeValue("gray.100", "gray.700"),
      color: useColorModeValue("gray.600", "gray.300"),
      border: useColorModeValue("gray.200", "gray.600"),
    },
  };
  const palette = palettes[mode] || palettes.idle;
  const label =
    mode === "saved"
      ? savedCaption
      : mode === "saving"
        ? "Saving…"
        : mode === "pending"
          ? "Saving soon…"
          : mode === "blocked"
            ? blockedCaption || "Required fields missing"
            : "Fill required fields to save";

  return (
    <HStack
      spacing={2}
      px={3}
      py={1.5}
      borderRadius="full"
      border="1px solid"
      bg={palette.bg}
      color={palette.color}
      borderColor={palette.border}
      fontSize="sm"
      fontWeight="600"
      minH="32px"
      flexShrink={0}
    >
      {mode === "saved" ? (
        <ScaleFade key={pulse} in initialScale={0.6}>
          <Icon as={MdCheckCircle} boxSize={5} />
        </ScaleFade>
      ) : mode === "saving" ? (
        <Spinner size="xs" thickness="2px" />
      ) : mode === "pending" ? (
        <Icon as={MdCloudQueue} boxSize={5} />
      ) : (
        <Icon as={MdInfoOutline} boxSize={5} />
      )}
      <Text>{label}</Text>
    </HStack>
  );
}

export default function CostFormPage() {
  const { id } = useParams();
  const history = useHistory();
  const location = useLocation();
  const toast = useToast();
  const isEditRoute = Boolean(id);

  const { refreshCurrencies } = useMasterData();
  const agents = useLedgerAgentOptions({ costDbOnly: true });
  const { pin: pinAgent } = agents;
  // The SO's agent when it is not ticked "Use in Cost DB": not pre-filled, not offered
  const [untickedSoAgent, setUntickedSoAgent] = useState(null);
  const issuers = useLedgerIssuerOptions();
  const { pin: pinIssuer } = issuers;
  const [duplicateKey, setDuplicateKey] = useState("");
  const [duplicates, setDuplicates] = useState([]);
  const [isDuplicateOpen, setIsDuplicateOpen] = useState(false);
  // Same agent + invoice number already booked on OTHER shipping orders: allowed after the operator confirms
  const [soWarnings, setSoWarnings] = useState([]);
  const [soWarningPendingKey, setSoWarningPendingKey] = useState("");
  const [isSoWarningOpen, setIsSoWarningOpen] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [precheckFailed, setPrecheckFailed] = useState(false);
  // Invoice numbers already booked under another agent: a warning the operator can accept
  const [otherAgentDuplicates, setOtherAgentDuplicates] = useState([]);
  const [isOtherAgentOpen, setIsOtherAgentOpen] = useState(false);
  const [otherAgentPendingKey, setOtherAgentPendingKey] = useState("");
  const otherAgentCheckedKeyRef = useRef("");
  const invoicesRef = useRef(null);
  const checkedOkKeyRef = useRef("");
  const [currencies, setCurrencies] = useState(() => getCached(MASTER_KEYS.CURRENCIES) ?? []);
  const [editingRecord, setEditingRecord] = useState(null);
  const [isLoadingRecord, setIsLoadingRecord] = useState(isEditRoute);
  const [isSaving, setIsSaving] = useState(false);
  const [savePulse, setSavePulse] = useState(0);
  const [savedCaption, setSavedCaption] = useState("All changes saved");

  const [form, setForm] = useState(emptyCostForm());
  const [originalForm, setOriginalForm] = useState(emptyCostForm());
  const [shippingOrders, setShippingOrders] = useState([]);
  const [isLoadingSo, setIsLoadingSo] = useState(false);
  const pinnedSoRef = useRef(null);
  const soRequestGenRef = useRef(0);
  const soSearchTimerRef = useRef(null);
  const recordIdRef = useRef(null);
  const originalFormRef = useRef(originalForm);
  const lastSavedSignatureRef = useRef("");
  const skipAutosaveRef = useRef(true);
  const createInFlightRef = useRef(false);
  const lastValidationErrorRef = useRef(null);
  const firstSaveToastShownRef = useRef(false);

  const hasSavedRecord = Boolean(id || editingRecord?.id);
  // The table view is switched off in the Master Ledger; only the form view is offered
  const isTableView = false;

  const { ids: editIds } = useMemo(() => parseEditIds(location.search), [location.search]);
  const editIndex = id ? editIds.indexOf(Number(id)) : -1;
  const showNavigator = isEditRoute && editIds.length > 1 && editIndex >= 0;

  const pageBg =useColorModeValue("gray.50", "gray.900");
  const cardBg = useColorModeValue("white", "gray.800");
  const borderColor = useColorModeValue("gray.200", "gray.700");
  const inputBg = useColorModeValue("white", "gray.700");
  const readonlyBg = useColorModeValue("gray.50", "gray.700");
  const labelColor = useColorModeValue("gray.700", "gray.200");

  originalFormRef.current = originalForm;

  const markSaved = useCallback(() => {
    setSavePulse((n) => n + 1);
    setSavedCaption("Saved just now");
    if (!firstSaveToastShownRef.current) {
      firstSaveToastShownRef.current = true;
      toast({
        id: "cost-autosave",
        title: "Saved",
        description: "Your changes are stored. We'll keep saving automatically.",
        status: "success",
        duration: 2500,
        isClosable: true,
        position: "bottom-right",
        variant: "subtle",
      });
    }
  }, [toast]);

  useEffect(() => {
    if (!savePulse) return undefined;
    const timer = setTimeout(() => setSavedCaption("All changes saved"), 2800);
    return () => clearTimeout(timer);
  }, [savePulse]);

  const goBackToList = useCallback(() => {
    history.push(LIST_PATH);
  }, [history]);

  const setField = useCallback((field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "sale_order_id") {
        Object.assign(next, fillCostFromShippingOrder(null));
      }
      if (field === "currency_id") {
        next.currency_code = "";
      }
      if (field === "currency_amount") {
        next.usd_cost = "";
      }
      return next;
    });
  }, []);

  const fetchShippingOrders = useCallback(async (search = "") => {
    const gen = ++soRequestGenRef.current;
    setIsLoadingSo(true);
    try {
      const response = await getShippingOrders({
        page: 1,
        page_size: SO_PAGE_SIZE,
        search: String(search || "").trim(),
      });
      if (gen !== soRequestGenRef.current) return;
      const list = (Array.isArray(response?.orders) ? response.orders : []).filter(
        isShippingStatusOrder
      );
      const pinned = pinnedSoRef.current;
      const merged =
        pinned && !list.some((order) => String(order.id) === String(pinned.id))
          ? [pinned, ...list]
          : list;
      setShippingOrders(merged);
    } catch (error) {
      if (gen !== soRequestGenRef.current) return;
      console.error("Failed to load shipping orders for Cost DB:", error);
      setShippingOrders(pinnedSoRef.current ? [pinnedSoRef.current] : []);
    } finally {
      if (gen === soRequestGenRef.current) {
        setIsLoadingSo(false);
      }
    }
  }, []);

  const hydrateForm = useCallback(
    (record) => {
      const nextForm = recordToForm(record);
      setForm(nextForm);
      setOriginalForm(nextForm);
      originalFormRef.current = nextForm;
      lastSavedSignatureRef.current = getWritableCostSignature(nextForm);
      const soId = nextForm.sale_order_id;
      if (soId && record) {
        pinnedSoRef.current = {
          id: soId,
          so_id: record.so_number,
          so_number: record.so_number,
          name: getMany2oneName(record.sale_order_id),
          // Keeps the SO agent known for the mismatch warning
          agent_id: record.so_agent_id,
        };
      } else {
        pinnedSoRef.current = null;
      }
      if (record && nextForm.agent_id !== "") {
        const detail = record.agent_detail || {};
        pinAgent({
          id: nextForm.agent_id,
          label: ledgerAgentLabel(record) || getMany2oneName(record.agent_id),
          agent_code: detail.agent_code,
        });
      }
      if (record && nextForm.issued_by_id !== "" && nextForm.issued_by) {
        pinIssuer({ id: nextForm.issued_by_id, name: nextForm.issued_by });
      }
      fetchShippingOrders("");
    },
    [fetchShippingOrders, pinAgent, pinIssuer]
  );

  useEffect(() => {
    let cancelled = false;
    refreshCurrencies()
      .then((currencyList) => {
        if (cancelled) return;
        setCurrencies(
          Array.isArray(currencyList) ? currencyList : getCached(MASTER_KEYS.CURRENCIES) ?? []
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [refreshCurrencies]);

  useEffect(() => {
    skipAutosaveRef.current = true;
    if (!id) {
      recordIdRef.current = null;
      setEditingRecord(null);
      hydrateForm(null);
      setIsLoadingRecord(false);
      skipAutosaveRef.current = false;
      return;
    }

    if (id && String(recordIdRef.current) === String(id)) {
      skipAutosaveRef.current = false;
      setIsLoadingRecord(false);
      return;
    }

    // New record: drop per-record check state so a warning accepted elsewhere cannot skip it
    setDuplicateKey("");
    setSoWarningPendingKey("");
    setOtherAgentPendingKey("");
    setPrecheckFailed(false);
    otherAgentCheckedKeyRef.current = "";
    checkedOkKeyRef.current = "";
    lastValidationErrorRef.current = null;
    pinnedSoRef.current = null;
    setShippingOrders([]);
    setEditingRecord(null);

    let cancelled = false;
    setIsLoadingRecord(true);
    getLedgerCostById(id)
      .then((record) => {
        if (cancelled) return;
        if (isLedgerCancelled(record)) {
          toast({
            title: "Cancelled record",
            description: "A cancelled record cannot be edited.",
            status: "info",
            duration: 4000,
            isClosable: true,
          });
          history.replace(LIST_PATH);
          return;
        }
        recordIdRef.current = record.id;
        setEditingRecord(record);
        hydrateForm(record);
        skipAutosaveRef.current = false;
      })
      .catch((error) => {
        if (cancelled) return;
        toast({
          title: "Error",
          description: extractApiMessage(error, "Failed to load cost record."),
          status: "error",
          duration: 5000,
          isClosable: true,
        });
        history.replace(LIST_PATH);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingRecord(false);
      });

    return () => {
      cancelled = true;
    };
    // Load once per route id; skip when autosave just created this record.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    return () => {
      if (soSearchTimerRef.current) clearTimeout(soSearchTimerRef.current);
    };
  }, []);

  const handleSoSearchChange = useCallback(
    (query) => {
      if (soSearchTimerRef.current) clearTimeout(soSearchTimerRef.current);
      soSearchTimerRef.current = setTimeout(() => {
        fetchShippingOrders(query);
      }, 400);
    },
    [fetchShippingOrders]
  );

  const handleSoChange = useCallback(
    (value) => {
      if (value == null || value === "") {
        pinnedSoRef.current = null;
        setField("sale_order_id", "");
        return;
      }
      const order = shippingOrders.find((item) => String(item.id) === String(value));
      if (order) {
        pinnedSoRef.current = order;
      }
      setField("sale_order_id", value);
      // Show the SO-derived read-only fields right away (the server refreshes them after save)
      setUntickedSoAgent(null);
      if (order) {
        // Pre-fill the cost agent from the SO's agent only when it is still empty
        const soAgentOfOrder = getSoAgent(order);
        if (soAgentOfOrder) pinAgent({ id: soAgentOfOrder.id, label: soAgentOfOrder.name });
        setForm((prev) => ({
          ...prev,
          ...fillCostFromShippingOrder(order),
          ...(soAgentOfOrder && prev.agent_id === "" ? { agent_id: soAgentOfOrder.id } : null),
        }));
        // The SO carries no currency: look the agent up to fill it
        if (soAgentOfOrder && form.agent_id === "") {
          getLedgerAgentOptions({ q: soAgentOfOrder.name })
            .then((list) => {
              const agent = list.find((a) => String(a.id) === String(soAgentOfOrder.id));
              const unticked = agent?.use_in_cost_db === false;
              if (unticked) setUntickedSoAgent(soAgentOfOrder);
              setForm((prev) => {
                if (String(prev.agent_id) !== String(soAgentOfOrder.id)) return prev;
                if (unticked) return { ...prev, agent_id: "" };
                return { ...prev, ...agentCurrencyPatch(prev, agent) };
              });
            })
            .catch(() => {});
        }
      }
    },
    [setField, shippingOrders, pinAgent, form.agent_id]
  );

  const handleCurrencyChange = useCallback((value) => {
    setField("currency_id", value || "");
    setForm((prev) => ({ ...prev, currency_auto_id: "" }));
  }, [setField]);

  const patchForm = useCallback((patch) => {
    setForm((prev) => ({ ...prev, ...patch }));
  }, []);

  // Duplicate invoice pre-check. Returns true when saving must be blocked.
  const runInvoicePrecheck = useCallback(
    async (snapshot) => {
      const recordId = recordIdRef.current;
      if (!shouldPrecheckInvoices(snapshot, recordId ? originalFormRef.current : null)) return false;
      const key = invoiceCheckKey(snapshot);
      if (checkedOkKeyRef.current === key) return false;
      setIsChecking(true);
      setPrecheckFailed(false);
      try {
        const result = await checkLedgerCostInvoices({
          agent_id: Number(snapshot.agent_id),
          sale_order_id: snapshot.sale_order_id,
          invoices: snapshot.invoices,
          exclude_id: recordId || undefined,
        });
        if (result.has_duplicates) {
          setDuplicates(result.duplicates);
          setDuplicateKey(key);
          setIsDuplicateOpen(true);
          return true;
        }
        if (result.warnings.length > 0) {
          setSoWarnings(result.warnings);
          setSoWarningPendingKey(key);
          setIsSoWarningOpen(true);
          return true;
        }
        checkedOkKeyRef.current = key;
        return false;
      } catch (error) {
        // The server is the gate when the pre-check itself fails
        setPrecheckFailed(true);
        return false;
      } finally {
        setIsChecking(false);
      }
    },
    []
  );

  // Looks the invoice numbers up across all agents, as soon as they are typed (no agent needed).
  // Returns true while the operator still has to answer the warning.
  const runOtherAgentCheck = useCallback(async (snapshot) => {
    if (splitInvoiceNumbers(snapshot.invoices).length === 0) return false;
    const recordId = recordIdRef.current;
    const original = recordId ? originalFormRef.current : null;
    const key = invoiceNumbersKey(snapshot.invoices);
    if (original && key === invoiceNumbersKey(original.invoices)) return false;
    if (otherAgentCheckedKeyRef.current === key) return false;
    try {
      const found = await findCostInvoicesUnderOtherAgents({
        invoices: snapshot.invoices,
        agent_id: snapshot.agent_id ? Number(snapshot.agent_id) : undefined,
        exclude_id: recordId || undefined,
      });
      if (found.length === 0) {
        otherAgentCheckedKeyRef.current = key;
        return false;
      }
      setOtherAgentDuplicates(found);
      setOtherAgentPendingKey(key);
      setIsOtherAgentOpen(true);
      return true;
    } catch (error) {
      // The server only checks the same agent; without this lookup we simply do not warn
      return false;
    }
  }, []);

  const handleIssuerChange = useCallback(
    (value) => {
      if (!value) {
        setForm((prev) => ({ ...prev, issued_by_id: "", issued_by: "" }));
        return;
      }
      const option = issuers.options.find((item) => String(item.id) === String(value));
      if (option) pinIssuer(option);
      setForm((prev) => ({ ...prev, issued_by_id: value, issued_by: option?.name || "" }));
    },
    [issuers.options, pinIssuer]
  );

  const handleAgentChange = useCallback(
    (value) => {
      const picked = agents.options.find((a) => String(a.id) === String(value));
      if (picked) pinAgent(picked);
      setField("agent_id", value || "");
      setForm((prev) => ({ ...prev, ...agentCurrencyPatch(prev, picked) }));
      // The duplicate check needs the agent, so run it as soon as the agent is picked
      const next = { ...form, agent_id: value || "" };
      if (duplicateKey !== invoiceCheckKey(next)) runInvoicePrecheck(next);
    },
    [agents.options, pinAgent, setField, form, duplicateKey, runInvoicePrecheck]
  );

  // The modals hand the focus to the Invoices field themselves (finalFocusRef)
  const closeDuplicateModal = useCallback(() => {
    setIsDuplicateOpen(false);
  }, []);

  // "Edit invoice number": saving stays paused until the numbers change or the warning is accepted
  const closeOtherAgentModal = useCallback(() => {
    setIsOtherAgentOpen(false);
  }, []);

  const closeSoWarningModal = useCallback(() => {
    setIsSoWarningOpen(false);
  }, []);

  // Confirmed: the check passes for these numbers, so saving carries on
  const acceptSoWarning = useCallback(() => {
    checkedOkKeyRef.current = soWarningPendingKey;
    setSoWarningPendingKey("");
    setIsSoWarningOpen(false);
  }, [soWarningPendingKey]);

  const acceptOtherAgentInvoices = useCallback(() => {
    otherAgentCheckedKeyRef.current = otherAgentPendingKey;
    setOtherAgentPendingKey("");
    setIsOtherAgentOpen(false);
  }, [otherAgentPendingKey]);

  const soOptions = useMemo(
    () =>
      shippingOrders.map((order) => ({
        id: order.id,
        name: formatSoLabel(order),
      })),
    [shippingOrders]
  );

  const agentOptions = useMemo(
    () =>
      agents.options
        .filter((agent) => String(agent.id) !== String(untickedSoAgent?.id))
        .map((agent) => ({ ...agent, name: agentOptionLabel(agent) })),
    [agents.options, untickedSoAgent]
  );

  // The selected SO's agent; the cost agent should normally match it (warning only, the server accepts both)
  const soAgent = useMemo(() => {
    const order = shippingOrders.find((item) => String(item.id) === String(form.sale_order_id));
    return getSoAgent(order);
  }, [shippingOrders, form.sale_order_id]);
  const soAgentMismatch = isSoAgentMismatch(soAgent, form.agent_id);

  const selectedSoFallback = editingRecord
    ? getMany2oneName(editingRecord.sale_order_id) ||
      (editingRecord.so_number ? `SO-${editingRecord.so_number}` : "")
    : "";
  const selectedAgentFallback = editingRecord
    ? withAgentDbId(ledgerAgentLabel(editingRecord) || getMany2oneName(editingRecord.agent_id), form.agent_id)
    : "";
  const selectedCurrencyFallback = editingRecord
    ? getMany2oneName(editingRecord.currency_id) || editingRecord.currency_code || ""
    : "";

  const showError = useCallback(
    (description) => {
      if (!description) return;
      toast({
        title: "Error",
        description,
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    },
    [toast]
  );

  // Agent invoice file: sent on its own once the cost exists; the record is reloaded to show it
  const reloadCostRecord = useCallback(async () => {
    const record = await getLedgerCostById(recordIdRef.current);
    setEditingRecord(record);
  }, []);

  const { openGallery, galleryModal } = useCostFilePreview();

  const handleInvoiceFileUpload = useCallback(
    async (file) => {
      if (!recordIdRef.current) return;
      const problem = validateCostInvoiceFile(file);
      if (problem) {
        showError(problem);
        return;
      }
      try {
        await uploadLedgerCostInvoiceFile(recordIdRef.current, file);
        await reloadCostRecord();
      } catch (error) {
        showError(extractApiMessage(error, "Failed to upload the invoice file."));
      }
    },
    [reloadCostRecord, showError]
  );

  const handleInvoiceFileDelete = useCallback(async () => {
    try {
      await deleteLedgerCostInvoiceFile(recordIdRef.current);
      await reloadCostRecord();
    } catch (error) {
      showError(extractApiMessage(error, "Failed to remove the invoice file."));
    }
  }, [reloadCostRecord, showError]);

  const handleInvoiceFileDownload = useCallback(
    async (file) => {
      try {
        saveDownloadedFile(await downloadLedgerCostInvoiceFile(file, recordIdRef.current), file);
      } catch (error) {
        showError(extractApiMessage(error, "Failed to download the invoice file."));
      }
    },
    [showError]
  );

  useEffect(() => {
    if (isLoadingRecord || skipAutosaveRef.current || isTableView) return;
    // Blocked by a duplicate invoice number until invoices or agent change
    if (duplicateKey && duplicateKey === invoiceCheckKey(form)) return;
    // Waiting for the operator to answer the "already booked on another SO" warning
    if (soWarningPendingKey && soWarningPendingKey === invoiceCheckKey(form)) return;
    // Waiting for the operator to answer the "already used by another agent" warning
    if (otherAgentPendingKey && otherAgentPendingKey === invoiceNumbersKey(form.invoices)) return;

    const signature = getWritableCostSignature(form);
    if (signature === lastSavedSignatureRef.current) return;

    const requiredError = validateCostForm(form);
    const recordId = recordIdRef.current;

    if (!recordId && requiredError) {
      lastValidationErrorRef.current = null;
      return;
    }

    if (recordId && requiredError) {
      if (lastValidationErrorRef.current !== requiredError) {
        lastValidationErrorRef.current = requiredError;
        showError(requiredError);
      }
      return;
    }
    lastValidationErrorRef.current = null;

    const timer = setTimeout(async () => {
      const snapshot = form;
      let ownsCreate = false;
      let started = false;
      try {
        if (await runInvoicePrecheck(snapshot)) return;
        if (await runOtherAgentCheck(snapshot)) return;
        if (!recordIdRef.current) {
          if (createInFlightRef.current) return;
          createInFlightRef.current = true;
          ownsCreate = true;
          started = true;
          setIsSaving(true);
          const response = await createLedgerCost(buildCreatePayload(snapshot));
          const created = extractLedgerCostRecord(response);
          const newId = created?.id;
          if (newId == null) {
            showError("Cost was created but no record id was returned.");
            return;
          }
          recordIdRef.current = newId;
          lastSavedSignatureRef.current = getWritableCostSignature(snapshot);
          let record = created;
          try {
            record = await getLedgerCostById(newId);
          } catch {
            record = created;
          }
          setEditingRecord(record);
          setForm((prev) => applyComputedFromRecord(prev, record));
          const savedBaseline = applyComputedFromRecord(snapshot, record);
          setOriginalForm(savedBaseline);
          originalFormRef.current = savedBaseline;
          markSaved();
          history.replace(`${FORM_PATH}/${newId}`);
          return;
        }

        const payload = buildUpdatePayload(snapshot, originalFormRef.current, recordIdRef.current);
        if (Object.keys(payload).length <= 1) {
          lastSavedSignatureRef.current = getWritableCostSignature(snapshot);
          return;
        }
        started = true;
        setIsSaving(true);
        const response = await updateLedgerCost(payload);
        let record = extractLedgerCostRecord(response);
        try {
          record = await getLedgerCostById(recordIdRef.current);
        } catch {
          // Keep update response if refetch fails.
        }
        lastSavedSignatureRef.current = getWritableCostSignature(snapshot);
        if (record) setEditingRecord(record);
        setForm((prev) => (record ? applyComputedFromRecord(prev, record) : prev));
        const savedBaseline = record ? applyComputedFromRecord(snapshot, record) : snapshot;
        setOriginalForm(savedBaseline);
        originalFormRef.current = savedBaseline;
        markSaved();
      } catch (error) {
        showError(
          extractApiMessage(error, recordIdRef.current ? "Failed to update cost." : "Failed to create cost.")
        );
      } finally {
        if (ownsCreate) createInFlightRef.current = false;
        if (started) setIsSaving(false);
      }
    }, AUTOSAVE_DELAY_MS);

    return () => clearTimeout(timer);
  }, [
    form,
    isLoadingRecord,
    isTableView,
    duplicateKey,
    soWarningPendingKey,
    otherAgentPendingKey,
    history,
    showError,
    markSaved,
    runInvoicePrecheck,
    runOtherAgentCheck,
  ]);

  const requiredError = validateCostForm(form);
  const isDirty = getWritableCostSignature(form) !== lastSavedSignatureRef.current;
  const isDuplicateBlocked = Boolean(duplicateKey) && duplicateKey === invoiceCheckKey(form);
  const isSoWarningPending = Boolean(soWarningPendingKey) && soWarningPendingKey === invoiceCheckKey(form);
  const isOtherAgentPending =
    Boolean(otherAgentPendingKey) && otherAgentPendingKey === invoiceNumbersKey(form.invoices);
  const saveMode = isSaving
    ? "saving"
    : isDuplicateBlocked || isOtherAgentPending || isSoWarningPending
      ? "blocked"
      : !hasSavedRecord && requiredError
      ? "idle"
      : isDirty && requiredError
        ? "blocked"
        : isDirty
          ? "pending"
          : hasSavedRecord
            ? "saved"
            : "idle";

  const mutedColor = useColorModeValue("gray.500", "gray.400");
  const navBarBg = useColorModeValue("gray.50", "gray.800");
  const isSaveLocked = isSaving || saveMode === "saving" || saveMode === "pending";
  const isNavBlocked = saveMode === "blocked";
  const isNavLocked = isSaveLocked || isNavBlocked;
  const navLockLabel = isNavBlocked && !isSaveLocked ? "Fix the highlighted fields first" : "Saving...";

  const goToEditView = (view, targetId) => {
    if (view === "table") writeLedgerEditView("cost", "table");
    history.push(buildLedgerEditPath({ base: LIST_PATH, view, ids: editIds, id: targetId }));
  };
  const handleViewToggle = (view) => {
    if (view === "form") {
      // Already on the form: remember the choice, do not push the same URL
      writeLedgerEditView("cost", "form");
      return;
    }
    goToEditView(view, id);
  };
  const destinationInfo = destinationParts(form);
  const soStatusText = soDoneStatusLabel(form);
  const selectedCurrencyLabel =
    (currencies || []).find((c) => String(c.id) === String(form.currency_id))?.name ||
    form.currency_code ||
    "";
  const selectedAgentLabel = (() => {
    const match = agents.options.find((a) => String(a.id) === String(form.agent_id));
    return match ? agentPickerLabel(match) : selectedAgentFallback;
  })();

  const fieldLabelProps = {
    fontSize: "sm",
    fontWeight: "600",
    color: labelColor,
    mb: 1,
    lineHeight: "1.25",
  };
  const controlProps = {
    size: "md",
    h: "40px",
    bg: inputBg,
  };
  const selectControlProps = {
    ...controlProps,
    bg: inputBg,
  };

  return (
    <Box pt={{ base: "130px", md: "80px", xl: "80px" }} bg={pageBg} minH="100vh">
      <Box px="25px" pb={8}>
        <Flex justify="space-between" align={{ base: "flex-start", md: "center" }} mb={6} gap={4} wrap="wrap">
          <Flex align="center" gap={3}>
            <Button leftIcon={<Icon as={MdArrowBack} />} variant="ghost" onClick={goBackToList}>
              Back
            </Button>
            <Box>
              <Heading size="lg" mb={1}>
                {hasSavedRecord ? "Edit Cost" : "New Cost"}
              </Heading>
              <Text fontSize="sm" color="gray.500">
                {isTableView
                  ? "Fill the rows, then Save all to create each cost"
                  : "Changes save automatically after required fields are filled"}
              </Text>
            </Box>
          </Flex>
          {isEditRoute && (
            <Tooltip label={navLockLabel} isDisabled={!isNavLocked} hasArrow>
              <Box>
                <LedgerEditViewToggle
                  view="form"
                  onChange={handleViewToggle}
                  isDisabled={isNavLocked}
                />
              </Box>
            </Tooltip>
          )}
          {!isLoadingRecord && !isTableView && (
            <CostAutosaveBadge
              mode={saveMode}
              savedCaption={savedCaption}
              pulse={savePulse}
              blockedCaption={
                isDuplicateBlocked
                  ? "Duplicate invoice number"
                  : isOtherAgentPending
                    ? "Invoice number used by another agent"
                    : undefined
              }
            />
          )}
        </Flex>

        {showNavigator && (
          <Flex
            align="center"
            wrap="wrap"
            gap={3}
            mb={4}
            px={4}
            py={2}
            bg={navBarBg}
            border="1px"
            borderColor={borderColor}
            borderRadius="lg"
          >
            <HStack spacing={2}>
              <Tooltip label={navLockLabel} isDisabled={!isNavLocked} hasArrow>
                <Box>
                  <IconButton
                    size="sm"
                    variant="outline"
                    icon={<Icon as={MdChevronLeft} />}
                    aria-label="Previous record"
                    isDisabled={isNavLocked || editIndex <= 0}
                    onClick={() => goToEditView("form", editIds[editIndex - 1])}
                  />
                </Box>
              </Tooltip>
              <Text fontWeight="600">
                Record {editIndex + 1} of {editIds.length}
              </Text>
              <Tooltip label={navLockLabel} isDisabled={!isNavLocked} hasArrow>
                <Box>
                  <IconButton
                    size="sm"
                    variant="outline"
                    icon={<Icon as={MdChevronRight} />}
                    aria-label="Next record"
                    isDisabled={isNavLocked || editIndex >= editIds.length - 1}
                    onClick={() => goToEditView("form", editIds[editIndex + 1])}
                  />
                </Box>
              </Tooltip>
            </HStack>
            {editingRecord?.so_number ? (
              <Text fontSize="sm" color={mutedColor}>
                SO {editingRecord.so_number}
              </Text>
            ) : null}
          </Flex>
        )}

        {isTableView ? (
          <CostEntryTableView currencies={currencies} />
        ) : (
        <Box bg={cardBg} border="1px" borderColor={borderColor} borderRadius="lg" p={{ base: 4, md: 6 }}>
          {isLoadingRecord ? (
            <Flex justify="center" align="center" py={16}>
              <Spinner />
            </Flex>
          ) : (
            <>
              <SimpleGrid
                columns={{ base: 1, md: 2, xl: 12 }}
                columnGap={{ base: 0, md: 5 }}
                rowGap={3}
                alignItems="start"
              >
                <FormControl gridColumn={{ xl: "span 4" }}>
                  <FormLabel {...fieldLabelProps}>Invoice Number</FormLabel>
                  <Input
                    ref={invoicesRef}
                    value={form.invoices}
                    onChange={(e) => setField("invoices", e.target.value)}
                    onBlur={async () => {
                      if (isDuplicateBlocked) return;
                      if (await runInvoicePrecheck(form)) return;
                      // Still pending: ask again, so the operator can accept it ("Use it anyway")
                      if (isOtherAgentPending) setIsOtherAgentOpen(true);
                      else runOtherAgentCheck(form);
                    }}
                    {...controlProps}
                  />
                  {isChecking ? (
                    <Flex align="center" gap={2} mt={1}>
                      <Spinner size="xs" />
                      <Text fontSize="xs" color={mutedColor}>
                        Checking invoice numbers...
                      </Text>
                    </Flex>
                  ) : precheckFailed ? (
                    <Text fontSize="xs" color={mutedColor} mt={1}>
                      Could not check for duplicates. The server will check when you save.
                    </Text>
                  ) : null}
                </FormControl>

                <FormControl gridColumn={{ xl: "span 4" }}>
                  <FormLabel {...fieldLabelProps}>Issued By</FormLabel>
                  <SearchableSelect
                    value={form.issued_by_id === "" ? "" : String(form.issued_by_id)}
                    onChange={handleIssuerChange}
                    options={issuers.options}
                    placeholder="Select issuer..."
                    serverSideSearch
                    onSearchChange={issuers.onSearchChange}
                    isLoading={issuers.isLoading}
                    fallbackDisplay={form.issued_by}
                    {...selectControlProps}
                  />
                  {issuers.error ? (
                    <Text fontSize="xs" color="red.500" mt={1}>
                      Could not load issuers.{" "}
                      <Button variant="link" size="xs" colorScheme="blue" onClick={issuers.retry}>
                        Retry
                      </Button>
                    </Text>
                  ) : null}
                </FormControl>

                <FormControl gridColumn={{ xl: "span 4" }} isRequired>
                  <FormLabel {...fieldLabelProps}>Agent</FormLabel>
                  <SearchableSelect
                    value={form.agent_id === "" ? "" : String(form.agent_id)}
                    onChange={handleAgentChange}
                    options={agentOptions}
                    placeholder="Select agent..."
                    serverSideSearch
                    onSearchChange={agents.onSearchChange}
                    isLoading={agents.isLoading}
                    formatOption={agentPickerLabel}
                    renderOption={(option) => (
                      <Box>
                        <Text fontSize="sm" fontWeight="600" color={labelColor}>
                          {agentPickerLabel(option)}
                        </Text>
                        {agentOptionSecondary(option) ? (
                          <Text fontSize="xs" color={mutedColor} noOfLines={1}>
                            {agentOptionSecondary(option)}
                          </Text>
                        ) : null}
                      </Box>
                    )}
                    fallbackDisplay={selectedAgentFallback}
                    {...selectControlProps}
                  />
                  <Text fontSize="xs" color={mutedColor} mt={1}>
                    Type the start of the Agent ID or name.
                  </Text>
                  {untickedSoAgent && form.agent_id === "" ? (
                    <Text fontSize="xs" color="orange.500" mt={1}>
                      This shipping order's agent {untickedSoAgent.name} is not ticked for the Cost
                      DB. Select another agent.
                    </Text>
                  ) : null}
                  {soAgentMismatch ? (
                    <Text fontSize="xs" color="orange.500" mt={1}>
                      This shipping order's agent is {soAgent.name || `Agent ${soAgent.id}`}, which
                      differs from the selected agent.{" "}
                      {String(soAgent.id) !== String(untickedSoAgent?.id) ? (
                        <Button
                          variant="link"
                          size="xs"
                          colorScheme="blue"
                          onClick={() => {
                            pinAgent({ id: soAgent.id, label: soAgent.name });
                            handleAgentChange(String(soAgent.id));
                          }}
                        >
                          Use SO agent
                        </Button>
                      ) : null}
                    </Text>
                  ) : null}
                  {agents.error ? (
                    <Text fontSize="xs" color="red.500" mt={1}>
                      Could not load agents.{" "}
                      <Button variant="link" size="xs" colorScheme="blue" onClick={agents.retry}>
                        Retry
                      </Button>
                    </Text>
                  ) : null}
                </FormControl>

                <FormControl gridColumn={{ xl: "span 4" }}>
                  <FormLabel {...fieldLabelProps}>SO Number</FormLabel>
                  <SearchableSelect
                    value={form.sale_order_id === "" ? "" : String(form.sale_order_id)}
                    onChange={handleSoChange}
                    options={soOptions}
                    placeholder="Select shipping order..."
                    onSearchChange={handleSoSearchChange}
                    isLoading={isLoadingSo}
                    fallbackDisplay={selectedSoFallback}
                    {...selectControlProps}
                  />
                </FormControl>

                <FormControl gridColumn={{ xl: "span 4" }}>
                  <FormLabel {...fieldLabelProps}>SO Create Date</FormLabel>
                  <Input
                    isReadOnly
                    value={form.so_create_date}
                    placeholder="Filled by server"
                    {...controlProps}
                    bg={readonlyBg}
                  />
                </FormControl>

                <FormControl gridColumn={{ xl: "span 4" }}>
                  <FormLabel {...fieldLabelProps}>SO Status</FormLabel>
                  <Flex align="center" h="40px">
                    {soStatusText === "-" ? (
                      <Text color={mutedColor}>-</Text>
                    ) : (
                      <Badge colorScheme={soDoneStatusColor(form.so_done_status)} whiteSpace="nowrap">
                        {soStatusText}
                      </Badge>
                    )}
                  </Flex>
                </FormControl>

                <FormControl gridColumn={{ xl: "span 4" }}>
                  <FormLabel {...fieldLabelProps}>Client</FormLabel>
                  <Input
                    isReadOnly
                    value={form.client}
                    placeholder="Filled by server"
                    {...controlProps}
                    bg={readonlyBg}
                  />
                </FormControl>

                <FormControl gridColumn={{ xl: "span 3" }}>
                  <FormLabel {...fieldLabelProps}>Vessel</FormLabel>
                  <Input
                    isReadOnly
                    value={form.vessel_name}
                    placeholder="Filled by server"
                    {...controlProps}
                    bg={readonlyBg}
                  />
                </FormControl>

                <FormControl gridColumn={{ xl: "span 3" }}>
                  <FormLabel {...fieldLabelProps}>Destination Type</FormLabel>
                  <Input
                    isReadOnly
                    value={destinationInfo.type}
                    placeholder="-"
                    title={destinationInfo.type}
                    {...controlProps}
                    bg={readonlyBg}
                  />
                </FormControl>

                <FormControl gridColumn={{ xl: "span 3" }}>
                  <FormLabel {...fieldLabelProps}>Destination</FormLabel>
                  <Input
                    isReadOnly
                    value={destinationInfo.name || form.destination}
                    placeholder="Filled by server"
                    title={destinationInfo.name || form.destination}
                    {...controlProps}
                    bg={readonlyBg}
                  />
                </FormControl>

                <FormControl gridColumn={{ xl: "span 3" }}>
                  <FormLabel {...fieldLabelProps}>Country</FormLabel>
                  <Input
                    isReadOnly
                    value={destinationInfo.country}
                    placeholder="-"
                    title={destinationInfo.country}
                    {...controlProps}
                    bg={readonlyBg}
                  />
                </FormControl>

                <FormControl gridColumn={{ xl: "span 3" }}>
                  <FormLabel {...fieldLabelProps}>Biz Category</FormLabel>
                  <Select
                    value={form.biz_category}
                    onChange={(e) => setField("biz_category", e.target.value)}
                    placeholder="Select category"
                    {...controlProps}
                  >
                    {BIZ_CATEGORY_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </FormControl>

                <FormControl gridColumn={{ xl: "span 3" }}>
                  <FormLabel {...fieldLabelProps}>Currency</FormLabel>
                  <SearchableSelect
                    value={form.currency_id === "" ? "" : String(form.currency_id)}
                    onChange={handleCurrencyChange}
                    options={currencies}
                    placeholder="Select currency..."
                    fallbackDisplay={selectedCurrencyFallback}
                    {...selectControlProps}
                  />
                </FormControl>

                <FormControl gridColumn={{ xl: "span 3" }}>
                  <FormLabel {...fieldLabelProps}>Currency Code</FormLabel>
                  <Input
                    isReadOnly
                    value={form.currency_code}
                    placeholder="Filled by server"
                    {...controlProps}
                    bg={readonlyBg}
                  />
                </FormControl>

                <FormControl gridColumn={{ xl: "span 3" }} isRequired>
                  <FormLabel {...fieldLabelProps}>Currency Amount</FormLabel>
                  <Input
                    type="number"
                    step="any"
                    value={form.currency_amount}
                    onChange={(e) => setField("currency_amount", e.target.value)}
                    {...controlProps}
                  />
                </FormControl>

                <FormControl gridColumn={{ xl: "span 3" }}>
                  <FormLabel {...fieldLabelProps}>GST in Amount</FormLabel>
                  <Input
                    type="number"
                    step="any"
                    value={form.gst_in_amount}
                    onChange={(e) => setField("gst_in_amount", e.target.value)}
                    placeholder="Only if applicable"
                    {...controlProps}
                  />
                </FormControl>

                <FormControl gridColumn={{ xl: "span 3" }}>
                  <CostRoeField
                    values={form}
                    onPatch={patchForm}
                    currencyLabel={selectedCurrencyLabel}
                    label="Rate of Exchange on Invoice Date"
                    labelProps={fieldLabelProps}
                    controlProps={controlProps}
                  />
                </FormControl>

                <FormControl gridColumn={{ xl: "span 3" }}>
                  <FormLabel {...fieldLabelProps}>USD Cost</FormLabel>
                  <Input
                    isReadOnly
                    value={form.usd_cost === "" ? "" : formatCostNumber(form.usd_cost)}
                    placeholder="Filled by server"
                    {...controlProps}
                    bg={readonlyBg}
                  />
                </FormControl>

                <FormControl gridColumn={{ xl: "span 3" }}>
                  <FormLabel {...fieldLabelProps}>Date Agent Invoice</FormLabel>
                  <DateField
                    value={form.date_agent_invoice}
                    onChange={(e) => setField("date_agent_invoice", e.target.value)}
                    {...controlProps}
                  />
                </FormControl>

                <FormControl gridColumn={{ xl: "span 4" }}>
                  <CostDueField
                    values={form}
                    onPatch={patchForm}
                    label="Date Due Agent"
                    labelProps={fieldLabelProps}
                    controlProps={controlProps}
                  />
                </FormControl>

                <FormControl gridColumn={{ xl: "span 4" }}>
                  <FormLabel {...fieldLabelProps}>Date Agent Paid</FormLabel>
                  <DateField
                    value={form.date_agent_paid}
                    onChange={(e) => {
                      const next = e.target.value;
                      setField("date_agent_paid", next);
                      if (!next) setField("agent_paid_pending", false);
                    }}
                    {...controlProps}
                  />
                  {form.date_agent_paid ? (
                    <Checkbox
                      mt={2}
                      size="sm"
                      isChecked={Boolean(form.agent_paid_pending)}
                      onChange={(e) => setField("agent_paid_pending", e.target.checked)}
                    >
                      Pending approval (payment not processed yet)
                    </Checkbox>
                  ) : null}
                </FormControl>

                <LedgerCostInvoiceFileField
                  gridColumn={{ md: "span 2", xl: "span 8" }}
                  labelProps={fieldLabelProps}
                  file={readCostInvoiceFile(editingRecord)}
                  canUpload={hasSavedRecord && !isLedgerCancelled(editingRecord)}
                  hint={
                    hasSavedRecord
                      ? undefined
                      : "The cost saves automatically once the required fields are filled. Then you can add the file."
                  }
                  onUpload={handleInvoiceFileUpload}
                  onDelete={handleInvoiceFileDelete}
                  onDownload={handleInvoiceFileDownload}
                  onPreview={(file) => openGallery([file], recordIdRef.current)}
                />

                <FormControl gridColumn={{ md: "span 2", xl: "span 8" }}>
                  <FormLabel {...fieldLabelProps}>Invoice Link</FormLabel>
                  <Flex gap={2} align="center">
                    <Input
                      value={form.invoice_link}
                      onChange={(e) => setField("invoice_link", e.target.value)}
                      placeholder="https://..."
                      {...controlProps}
                    />
                    {isProbablyUrl(form.invoice_link) && (
                      <Link href={form.invoice_link.trim()} isExternal flexShrink={0} color="blue.500">
                        Open
                      </Link>
                    )}
                  </Flex>
                </FormControl>

                <FormControl gridColumn={{ md: "span 2", xl: "span 12" }}>
                  <FormLabel {...fieldLabelProps}>Internal Remarks</FormLabel>
                  <Textarea
                    value={form.internal_remarks}
                    onChange={(e) => setField("internal_remarks", e.target.value)}
                    bg={inputBg}
                    minH="120px"
                    rows={5}
                  />
                </FormControl>
              </SimpleGrid>

              <Text fontSize="xs" color="gray.500" mt={5}>
                Required to create: SO Number, Agent and Currency Amount. The rate of exchange and due date
                are filled automatically unless you type them. After that, changes save automatically. USD
                Cost, client, vessel, destination, SO dates/status, and currency code are
                filled by the server after save.
              </Text>
            </>
          )}
        </Box>
        )}
      </Box>
      <LedgerDuplicateInvoiceModal
        isOpen={isDuplicateOpen}
        onClose={closeDuplicateModal}
        duplicates={duplicates}
        agentLabel={selectedAgentLabel}
        finalFocusRef={invoicesRef}
      />
      <LedgerDuplicateInvoiceModal
        isOpen={isSoWarningOpen}
        onClose={closeSoWarningModal}
        onUseAnyway={acceptSoWarning}
        otherSo
        duplicates={soWarnings}
        agentLabel={selectedAgentLabel}
        finalFocusRef={invoicesRef}
      />
      <LedgerDuplicateInvoiceModal
        isOpen={isOtherAgentOpen}
        onClose={closeOtherAgentModal}
        onUseAnyway={acceptOtherAgentInvoices}
        duplicates={otherAgentDuplicates}
        finalFocusRef={invoicesRef}
      />
      {galleryModal}
    </Box>
  );
}
