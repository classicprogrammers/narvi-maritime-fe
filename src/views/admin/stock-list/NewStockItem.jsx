import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useHistory, useParams, useLocation } from "react-router-dom";
import {
    Box,
    Flex,
    Text,
    Button,
    Icon,
    HStack,
    VStack,
    useColorModeValue,
    Input,
    Select,
    Textarea,
    FormControl,
    FormLabel,
    NumberInput,
    NumberInputField,
    NumberInputStepper,
    NumberIncrementStepper,
    NumberDecrementStepper,
    useToast,
    Spinner,
    Table,
    Thead,
    Tbody,
    Tr,
    Th,
    Td,
    Card,
    IconButton,
    Badge,
    Tooltip,
    Modal,
    ModalOverlay,
    ModalContent,
    ModalHeader,
    ModalFooter,
    ModalBody,
    ModalCloseButton,
    useDisclosure,
} from "@chakra-ui/react";
import {
    MdSave,
    MdChevronLeft,
    MdAdd,
    MdContentCopy,
    MdDelete,
    MdClose,
    MdAttachFile,
    MdClose as MdRemove,
    MdVisibility,
    MdPictureAsPdf,
    MdArrowDownward,
    MdArrowUpward,
    MdUnfoldMore,
    MdTableChart,
    MdViewList,
} from "react-icons/md";
import SaveAsDraftButton from "../../../components/drafts/SaveAsDraftButton";
import { useSaveWithDraft } from "../../../hooks/useSaveWithDraft";
import { useResumeDraft } from "../../../hooks/useResumeDraft";
import { makeDraftId, makeDraftKey } from "../../../utils/drafts";
import {
    buildFailedStockFormState,
    buildStockDraftLabel,
    buildStockFormState,
    getStockDraftMode,
    isStockSaveFailure,
    narrowCreateRequestsToFailedLines,
    resolveStockDraftSource,
} from "../../../utils/stockDraft";
import { formatStockStatusLabel, normalizeStockStatusKey } from "../../../constants/stockStatus";
import { isStockT1Heading, isStockT1Marked, STOCK_T1_HEADING, STOCK_T1_MARK, STOCK_BRAND_ISSUE_HEADING } from "../../../constants/stockT1";
import { useStock } from "../../../redux/hooks/useStock";
import { useUser } from "../../../redux/hooks/useUser";
import { useMasterData } from "../../../hooks/useMasterData";
import { getCached, MASTER_KEYS } from "../../../utils/masterDataCache";
import api from "../../../api/axios";
import { createStockItemApi, updateStockItemApi } from "../../../api/stock";
import { AssignToRowsBelowMenu, CellWithAssignMenu } from "../../../components/forms/AssignToRowsBelowMenu";
import SearchableSelect from "../../../components/forms/SearchableSelect";
import { hasUnmatchedSearchText } from "../../../utils/searchableSelect";
import DocumentTypeSelect from "../../../components/forms/DocumentTypeSelect";
import { setAttachmentDocumentType } from "../../../api/attachments";
import { DEFAULT_DOCUMENT_TYPE, withFileDocumentType } from "../../../utils/documentTypes";
import StockOriginCountrySelect from "../../../components/forms/StockOriginCountrySelect";
import StockIdNameSearchableSelect from "../../../components/forms/StockIdNameSearchableSelect";
import StockValueInput from "../../../components/forms/StockValueInput";
import useStockDestinationOptions from "../../../hooks/useStockDestinationOptions";
import useStockHubOptions from "../../../hooks/useStockHubOptions";
import useStockFormRemoteSelects from "../../../hooks/useStockFormRemoteSelects";
import useStockListOptionPins from "../../../hooks/useStockListOptionPins";
import { mergeSelectedIntoOptions } from "../../../utils/stockFormSelectUtils";
import { clampIsoDateToToday, getLocalTodayIso } from "../../../components/forms/DmyDateInput";
import { buildStockCreateLinePayload, normalizeCancelTextForForm, normalizeCancelTextForSave } from "../../../utils/stockCreatePayload";
import { pickStockUpdateChangedFields, buildStockUpdateDimensionsOps, resolveDimensionsBaseline, buildStockUpdateWarehousesOps, resolveWarehousesBaseline, normalizeWarehousesFromStock, getServerWarehouses, filterNewPendingAttachments, filterNewAttachmentDeletes } from "../../../utils/stockUpdatePayload";
import StockWarehousesModal, { warehousesToText, assignWarehouseToRows } from "../../../components/stock-list/StockWarehousesModal";
import {
    filterItemsWithBulkSaveFailures,
    filterRowsWithBulkSaveFailures,
    getStockBulkSaveResultData,
    hasStockBulkSaveErrors,
    showStockBulkSaveToasts,
} from "../../../utils/stockBulkSaveResult";
import {
    cloneStockFormRow,
    createManualStockReportGenerator,
    createSaveRowBeforeStockReportPdf,
    createStockPdfRowHelpers,
} from "../../../utils/stockReportPdf";
import DateField from "components/forms/DateField";

function withUnlockedStockReport(row, patch = {}) {
    return { ...(row || {}), ...patch, stockReportLocked: false };
}
import StockReportGenerateModal from "../../../components/stock-list/StockReportGenerateModal";
import { partitionAttachmentsRow, collectRowAttachmentsForPreview } from "../../../utils/stockReportAttachmentsUi";
import StockReportHistoryModal from "../../../components/stock-list/StockReportHistoryModal";
import { useStockAttachmentsGallery } from "../../../hooks/useStockAttachmentsGallery";
import { calculateVolumeCbmFromLwhCm, formatVolumeCbm, resolveDisplayVolumeCbm, sumDimensionsWeightKg } from "../../../utils/stockVolume";
import { StockSoNumberOpenButton } from "../../../components/stock-list/StockSoNumberLink";
import {
  resolveStockSoIdForForm,
  buildStockSoIdM2O,
  buildShippingOrderSelectOptions,
  normalizeStockFormSoId,
  buildStockSoIdPayloadValue,
  getShippingOrderDisplayLabel,
} from "../../../utils/shippingOrderListState";
import { isStockOriginHubFormField, normalizeStockOriginHubText } from "../../../utils/stockOriginHubText";
import {
    buildNarviApDestinationSaveFields,
    buildNarviDestinationSaveFields,
    getStockLocationOptionName,
    mergeStockIdNameOptions,
    resolveStockLocationOptionId,
    toClearableDateValue,
    toClearableRelationId,
    toStockLocationPayloadId,
} from "../../../utils/stockLocationOptions";
import { normalizeStockValueForForm, normalizeStockValueForSave } from "../../../utils/stockValue";
import { describeMissingClientVessel, isBlankStockRelation } from "../../../utils/stockClientVessel";
import {
    getMissingStatusIssues,
    mergeStatusWaiverNote,
    STATUS_WAIVER_NOTE_PREFIX,
} from "../../../utils/stockStatusRequirements";
import StockStatusRequirementsModal from "../../../components/stock-list/StockStatusRequirementsModal";
import EditModeNotice, { useEditModeColors } from "../../../components/forms/EditModeNotice";

const STOCK_FORM_SORT_COLUMNS = [
    { label: "ID", sortKey: "stockItemId", type: "text", editOnly: true, minW: "80px" },
    { label: "Client", sortKey: "client", type: "lookup", lookup: "clients", minW: "120px", required: true },
    { label: "Vessel", sortKey: "vessel", type: "lookup", lookup: "vessels", minW: "120px", required: true },
    { label: "PIC", sortKey: "pic", type: "lookup", lookup: "pics", minW: "100px" },
    { label: "Supplier", sortKey: "supplier", type: "lookup", lookup: "suppliers", minW: "120px" },
    { label: "Req No", sortKey: "reqNo", type: "text", minW: "200px" },
    { label: "PO Number", sortKey: "poNumber", type: "text", minW: "200px" },
    { label: "Ready ex Supplier", sortKey: "expReadyInStock", type: "date", minW: "140px" },
    { label: "Warehouse ID", sortKey: "warehouseId", type: "text", minW: "200px" },
    { label: "Date on Stock", sortKey: "dateOnStock", type: "date", minW: "140px" },
    { label: "Shipped Date", sortKey: "shippedDate", type: "date", minW: "140px" },
    { label: "Delivered Date", sortKey: "deliveredDate", type: "date", minW: "140px" },
    { label: "PCS", sortKey: "item", type: "number", minW: "100px" },
    { label: "Actual weight", sortKey: "weightKgs", type: "number", minW: "100px" },
    { label: "Dimension", sortKey: "dimensions", type: "dimensions", minW: "150px" },
    { label: "LWH Text Details", sortKey: "lwhText", type: "text", minW: "200px" },
    { label: STOCK_T1_HEADING, sortKey: "t1", type: "text", minW: "80px" },
    { label: STOCK_BRAND_ISSUE_HEADING, sortKey: "brandIssue", type: "text", minW: "110px" },
    { label: "DG/UN Number", sortKey: "dgUn", type: "text", minW: "150px" },
    { label: "Value", sortKey: "value", type: "number", minW: "100px" },
    { label: "Currency", sortKey: "currency", type: "lookup", lookup: "currencies", minW: "100px" },
    { label: "Origin", sortKey: "origin_text", type: "text", minW: "120px" },
    { label: "Via HUB 1", sortKey: "narviStockViaHub1Name", type: "text", minW: "120px" },
    { label: "Via HUB 2", sortKey: "narviStockViaHub2Name", type: "text", minW: "120px" },
    { label: "AP Destination", sortKey: "narviStockApDestinationName", type: "text", minW: "140px" },
    { label: "Destination", sortKey: "destinationName", type: "text", minW: "140px" },
    { label: "Shipping Docs", sortKey: "shippingDoc", type: "text", minW: "200px" },
    { label: "Export Doc 1", sortKey: "exportDoc", type: "text", minW: "200px" },
    { label: "Export Doc 2", sortKey: "exportDoc2", type: "text", minW: "200px" },
    { label: "Warning ‼️⛔", sortKey: "warning", type: "text", minW: "200px" },
    { label: "Remarks", sortKey: "remarks", type: "text", minW: "200px" },
    { label: "Internal Remark", sortKey: "internalRemark", type: "text", minW: "200px" },
    { label: "SO", sortKey: "soId", type: "so", minW: "120px" },
    { label: "SI Number", sortKey: "siNumber", type: "text", minW: "120px" },
    { label: "SI Combined", sortKey: "siCombined", type: "text", minW: "120px" },
    { label: "DI Number", sortKey: "diNumber", type: "text", minW: "120px" },
    { label: "Client Access", sortKey: "clientAccess", type: "boolean", minW: "120px" },
    { label: "Stock Status", sortKey: "stockStatus", type: "status", minW: "120px" },
    { label: "Files", sortKey: "attachments", type: "files", minW: "120px" },
    { label: "Cancel Reason", sortKey: "cancelText", type: "text", minW: "200px" },
];

const STOCK_FORM_LAYOUT_STORAGE_KEY = "narvi_stock_form_layout";

function readStoredStockFormLayout() {
    try {
        return localStorage.getItem(STOCK_FORM_LAYOUT_STORAGE_KEY) === "list" ? "list" : "table";
    } catch {
        return "table";
    }
}

function cssQuotedContent(value) {
    return `"${String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function lookupListName(id, list) {
    if (id == null || id === "") return "";
    const match = (list || []).find((item) => String(item.id) === String(id));
    return match?.name ? String(match.name) : String(id);
}

function getStockFormSortValue(row, column, ctx) {
    const { type, sortKey, lookup } = column;
    if (type === "lookup") {
        const id = row[sortKey];
        if (id == null || id === "") return "";
        if (lookup === "vessels") {
            const fromClient = ctx.getVesselOptionsForClient?.(row.client, row.vessel) || [];
            const match = [...fromClient, ...(ctx.vessels || [])].find((item) => String(item.id) === String(id));
            return match?.name ? String(match.name) : String(id);
        }
        return lookupListName(id, ctx[lookup]);
    }
    if (type === "so") {
        if (row.soId == null || row.soId === "") return "";
        const order = (ctx.shippingOrders || []).find((item) => String(item.id) === String(row.soId));
        return getShippingOrderDisplayLabel(order) || String(row.soId);
    }
    if (type === "status") {
        return formatStockStatusLabel(row.stockStatus);
    }
    if (type === "boolean") {
        return row[sortKey] ? 1 : 0;
    }
    if (type === "number") {
        const parsed = Number(String(row[sortKey] ?? "").replace(/,/g, "").trim());
        return Number.isFinite(parsed) ? parsed : "";
    }
    if (type === "date") {
        const value = row[sortKey];
        if (value == null || String(value).trim() === "") return "";
        const timestamp = Date.parse(value);
        return Number.isNaN(timestamp) ? "" : timestamp;
    }
    if (type === "dimensions") {
        const dims = Array.isArray(row.dimensions) ? row.dimensions : [];
        return dims.length;
    }
    if (type === "files") {
        const existing = Array.isArray(row.existingAttachments) ? row.existingAttachments.length : 0;
        const pending = Array.isArray(row.attachments) ? row.attachments.length : 0;
        return existing + pending;
    }
    const text = row[sortKey];
    return text == null ? "" : String(text).trim();
}

function compareStockSortValues(left, right, sortOrder) {
    const leftEmpty = left === "" || left == null;
    const rightEmpty = right === "" || right == null;
    if (leftEmpty && rightEmpty) return 0;
    if (leftEmpty) return 1;
    if (rightEmpty) return -1;
    if (typeof left === "number" && typeof right === "number") {
        return sortOrder === "asc" ? left - right : right - left;
    }
    const compared = String(left).localeCompare(String(right), undefined, {
        numeric: true,
        sensitivity: "base",
    });
    return sortOrder === "asc" ? compared : -compared;
}

function remapRowIndex(oldIndex, oldIndexesInNewOrder) {
    if (oldIndex == null) return oldIndex;
    const next = oldIndexesInNewOrder.indexOf(oldIndex);
    return next < 0 ? null : next;
}

function StockFormSortableHeader({ column, sort, onSort, thStyle }) {
    const isActive = sort.sortKey === column.sortKey;
    const icon = !isActive ? MdUnfoldMore : sort.sortOrder === "asc" ? MdArrowUpward : MdArrowDownward;
    const direction = isActive ? (sort.sortOrder === "asc" ? "ascending" : "descending") : "none";

    return (
        <Th
            {...thStyle}
            minW={column.minW}
            cursor="pointer"
            userSelect="none"
            tabIndex={0}
            aria-sort={direction}
            title={`Sort by ${column.label}`}
            color={isActive ? "blue.100" : "white"}
            _hover={{ bg: "gray.500" }}
            onClick={() => onSort(column.sortKey)}
            onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSort(column.sortKey);
                }
            }}
        >
            <HStack spacing="1">
                <Text as="span">
                    {column.label}
                    {column.required ? (
                        <Text as="span" color="red.300" ml="1" title="Required">*</Text>
                    ) : null}
                </Text>
                <Icon as={icon} boxSize="13px" opacity={isActive ? 1 : 0.55} />
            </HStack>
        </Th>
    );
}

export default function StockForm() {
    const history = useHistory();
    const location = useLocation();
    const { id } = useParams();
    const searchParams = new URLSearchParams(location.search);
    const bulkIds = searchParams.get('ids');
    const stateData = location.state || {};
    const selectedItemsFromState = stateData.selectedItems || [];
    const filterState = stateData.filterState || null;
    const sourcePage = stateData.sourcePage || null;
    const isEditFromList = selectedItemsFromState.length > 0;
    const isBulkEdit = !!bulkIds || (isEditFromList && (stateData.isBulkEdit || selectedItemsFromState.length > 1));
    const isEditing = !!id || isBulkEdit || isEditFromList;
    const toast = useToast();
    const { user } = useUser();
    const { updateStockItem, getStockList, updateLoading, stockList } = useStock();
    const { clients, vessels, suppliers, pics, currencies, refreshClients, refreshVessels } = useMasterData();
    const {
        destinationOptions,
        originTextOptions,
        isLoading: isLoadingDestinationOptions,
        setQDestination,
        setQOriginText,
    } = useStockDestinationOptions();
    const {
        viaHub1Options,
        viaHub2Options,
        apDestinationOptions: narviApDestinationOptions,
        isLoadingHubs,
        setQViaHub1,
        setQViaHub2,
        setQApDestination: setQNarviApDestination,
    } = useStockHubOptions();
    const { pinOption, seedOption, getOptionsForValue, findOptionById } = useStockListOptionPins();
    const {
        shippingOrders,
        isLoadingShippingOrders,
        handleShippingOrderSearchChange,
        ensureShippingOrderForSelection,
        getClientOptionsForValue,
        handleClientSearchChange,
        isLoadingClients,
        getSupplierOptionsForValue,
        handleSupplierSearchChange,
        isLoadingSuppliers,
        getVesselOptionsForClient,
        handleVesselSearchChange,
        ensureVesselsLoadedForClient,
        isLoadingVesselByClient,
        isVesselListLoading,
    } = useStockFormRemoteSelects({
        masterClients: clients,
        masterSuppliers: suppliers,
        masterVessels: vessels,
    });
    const [isLoading, setIsLoading] = useState(isEditing && !isEditFromList);
    const [selectedItems, setSelectedItems] = useState([]);
    const hasFetchedCurrenciesRef = React.useRef(false);
    const hasPatchedLegacySoIdRef = React.useRef(false);
    const hasInitializedFromListRef = useRef(false);
    const { saveWithDraft, saveManualDraft } = useSaveWithDraft();
    const draftSessionKeyRef = useRef(makeDraftId());
    const hasAppliedDraftRef = useRef(false);

    // Dimensions modal state
    const { isOpen: isDimensionsModalOpen, onOpen: onDimensionsModalOpen, onClose: onDimensionsModalClose } = useDisclosure();
    const {
        isOpen: isCancelReasonModalOpen,
        onOpen: onCancelReasonModalOpen,
        onClose: onCancelReasonModalClose,
    } = useDisclosure();
    const [cancelReasonModal, setCancelReasonModal] = useState({
        rowIndex: null,
        previousStatus: "",
        text: "",
    });
    const { isOpen: isWarehousesModalOpen, onOpen: onWarehousesModalOpen, onClose: onWarehousesModalClose } = useDisclosure();
    const [warehouseModalRowIndex, setWarehouseModalRowIndex] = useState(0);
    const [currentRowIndexForDimensions, setCurrentRowIndexForDimensions] = useState(0);
    const [dimensionsList, setDimensionsList] = useState([]);
    const [showClientVesselErrors, setShowClientVesselErrors] = useState(false);
    const [statusRequirementIssues, setStatusRequirementIssues] = useState([]);
    // true when the missing-fields modal came from Save, where "Save anyway" is allowed
    const [statusIssuesFromSave, setStatusIssuesFromSave] = useState(false);
    // status picked in the dropdown while required fields are missing (applied only via "Set status anyway")
    const [pendingStatusChange, setPendingStatusChange] = useState(null);
    const [pendingStockPreviewIndex, setPendingStockPreviewIndex] = useState(null);

    const textColor = useColorModeValue("gray.700", "white");
    const inputBg = useColorModeValue("gray.100", "gray.800");
    const readOnlyWeightBg = useColorModeValue("gray.200", "gray.700");
    const inputText = useColorModeValue("gray.700", "gray.100");
    const borderColor = useColorModeValue("gray.200", "gray.700");
    const cardBg = useColorModeValue("white", "navy.800");
    const { editModeBg, editModeBorderColor } = useEditModeColors();
    const tableBorderColor = useColorModeValue("gray.200", "whiteAlpha.200");
    const tableHeaderBg = useColorModeValue("gray.600", "gray.700");
    const tableHeaderBorderColor = useColorModeValue("gray.500", "gray.600");

    // Cell props for consistent styling
    const cellProps = {
        borderRight: "1px",
        borderColor: tableBorderColor,
        py: "8px",
        px: "8px",
        minW: "130px",
        // maxW: "200px",
    };

    const handleFormLayoutChange = useCallback((layout) => {
        setFormLayout(layout);
        try {
            localStorage.setItem(STOCK_FORM_LAYOUT_STORAGE_KEY, layout);
        } catch {
            // ignore storage errors
        }
    }, []);

    const stockFormListSx = useMemo(() => {
        const labels = [
            "",
            ...STOCK_FORM_SORT_COLUMNS
                .filter((column) => !column.editOnly || isEditing)
                .map((column) => column.label),
            "Actions",
            "Stock Report",
        ];
        const labelRules = {};
        labels.forEach((label, index) => {
            labelRules[`tbody td:nth-of-type(${index + 1})::before`] = {
                content: cssQuotedContent(label),
                textTransform: isStockT1Heading(label) ? "none" : "uppercase",
            };
        });
        return {
            display: "block !important",
            minW: "100% !important",
            width: "100%",
            thead: { display: "none !important" },
            tbody: {
                display: "flex !important",
                flexDirection: "column",
                gap: "16px",
                bg: "transparent",
            },
            "tbody tr": {
                display: "grid !important",
                gridTemplateColumns: {
                    base: "1fr",
                    md: "repeat(2, minmax(0, 1fr))",
                    xl: "repeat(3, minmax(0, 1fr))",
                },
                gap: "12px 16px",
                p: "16px",
                bg: cardBg,
                borderWidth: "1px",
                borderStyle: "solid",
                borderColor: tableBorderColor,
                borderRadius: "12px",
                boxShadow: "sm",
            },
            "tbody td": {
                display: "flex !important",
                flexDirection: "column",
                alignItems: "stretch",
                justifyContent: "flex-start",
                minW: "0 !important",
                maxW: "none !important",
                w: "100%",
                border: "0 !important",
                px: "0 !important",
                py: "4px !important",
                "&::before": {
                    display: "block",
                    mb: "6px",
                    fontSize: "11px",
                    fontWeight: "700",
                    letterSpacing: "0.04em",
                    color: "gray.500",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                },
                "& input, & textarea, & select, & .chakra-numberinput, & .chakra-select__wrapper": {
                    width: "100% !important",
                    maxWidth: "100% !important",
                },
            },
            "tbody td:nth-of-type(1)": {
                gridColumn: "1 / -1 !important",
                order: -1,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                pb: "10px !important",
                mb: "4px",
                borderBottomWidth: "1px !important",
                borderBottomStyle: "solid",
                borderBottomColor: tableBorderColor,
            },
            "tbody td:nth-of-type(1)::before": {
                display: "none !important",
            },
            "tbody td:nth-last-of-type(2)": {
                display: "none !important",
            },
            "tbody td:nth-last-of-type(1)": {
                gridColumn: "1 / -1 !important",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "flex-end",
                pt: "12px !important",
                mt: "4px",
                borderTopWidth: "1px !important",
                borderTopStyle: "solid",
                borderTopColor: tableBorderColor,
                "&::before": {
                    mb: "0 !important",
                    mr: "8px",
                },
            },
            ...labelRules,
        };
    }, [cardBg, isEditing, tableBorderColor]);

    // Auto-size helper for text inputs (Chakra `Input` supports `htmlSize`)
    // Keeps widths readable without blowing up the table.
    const getAutoHtmlSize = (value, placeholder = "", opts = {}) => {
        const {
            min = 12,      // minimum characters
            max = 80,      // maximum characters
            padding = 2,   // extra characters for breathing room
        } = opts || {};

        const valueLen = String(value ?? "").length;
        const placeholderLen = String(placeholder ?? "").length;
        const desired = Math.max(valueLen, placeholderLen) + padding;
        return Math.min(max, Math.max(min, desired));
    };

    // Auto-size helper for textarea columns (based on longest line)
    const getAutoCols = (value, placeholder = "", opts = {}) => {
        const {
            min = 24,     // minimum columns
            max = 90,     // maximum columns
            padding = 2,  // extra columns for breathing room
        } = opts || {};

        const text = String(value ?? "");
        const maxLineLen = text
            .split(/\r?\n/)
            .reduce((acc, line) => Math.max(acc, line.length), 0);
        const placeholderLen = String(placeholder ?? "").length;
        const desired = Math.max(maxLineLen, placeholderLen) + padding;
        return Math.min(max, Math.max(min, desired));
    };

    // Default empty row template – only keep fields that exist in the UI
    const getEmptyRow = () => ({
        id: Date.now() + Math.random(), // Unique ID for each row
        stockId: null, // Store the original stock ID for updates
        stockItemId: "",
        client: "",
        vessel: "",
        pic: null, // PIC ID
        stockStatus: "",
        supplier: "",
        poNumber: "", // Free text + textarea
        reqNo: "", // Free text + textarea (API: req_no)
        expReadyInStock: "", // Ready ex Supplier - date field
        warehouseId: "", // Derived display text (names, one per line) from `warehouses`
        warehouses: [], // Array of { id, name }
        dateOnStock: "", // Date field
        shippedDate: "", // Shipped date
        deliveredDate: "", // Delivered date
        item: "", // PCS - numbers
        weightKgs: "", // Weight kgs - numbers
        lengthCm: "", // Length cm - numbers
        widthCm: "", // Width cm - numbers
        heightCm: "", // Height cm - numbers
        volumeNoDim: "", // Volume no dim - numbers
        lwhText: "", // LWH Text Details - Free text + textarea
        t1: "",
        brandIssue: "",
        dgUn: "", // DG/UN Number - Free text
        value: "", // Value - numbers
        currency: null, // Currency ID
        originId: null,
        origin_text: "",
        narviStockViaHub1: null,
        narviStockViaHub1Name: "",
        narviStockViaHub2: null,
        narviStockViaHub2Name: "",
        narviStockApDestination: null,
        narviStockApDestinationName: "",
        destinationId: null,
        destinationName: "",
        shippingDoc: "", // Shipping Docs - Free text + textarea
        exportDoc: "", // Export doc 1 - Free text + textarea
        exportDoc2: "", // Export doc 2 - Free text + textarea
        warning: "",
        remarks: "", // Remarks - Free text + textarea
        internalRemark: "", // Internal Remark - Free text + textarea
        soId: null, // Shipping order M2O (so_id.id)
        soIdApiHint: null, // stock.so_id M2O or stock_so_number for API so_id lookup
        siNumber: "", // SI Number - STRING type (preserves spaces, e.g., "00021 1.1")
        siCombined: "", // SI Combined - STRING type (preserves spaces, e.g., "00021 1.1")
        diNumber: "", // DI Number - STRING type (preserves spaces, e.g., "00021 1.1")
        clientAccess: true, // Client Access - Yes or No (default Yes)
        cancelText: "", // cancel_text — reason when status is cancelled
        // Internal fields for API payload (auto-filled or calculated)
        vesselDestination: "", // Auto-filled from vessel
        vesselEta: "", // Auto-filled from vessel
        itemId: "",
        volumeCbm: "",
        blank: "", // Keep for backward compatibility
        details: "", // Keep for backward compatibility
        attachments: [], // Array of { filename, mimetype, datas } for new uploads
        attachmentsToDelete: [], // Array of attachment IDs to delete (for updates)
        existingAttachments: [], // Array of existing attachments from API { id, filename, mimetype }
        dimensions: [], // Array of dimension objects { id, length_cm, width_cm, height_cm, volume_cbm, cw_air_freight }
        stockStatusChangedBy: "",
        stockStatusPreviousForPayload: "",
    });

    // Form state - array of rows
    const [formRows, setFormRows] = useState([{ ...getEmptyRow(), _order: 0 }]);
    // Type given to the files picked next in each row (a file's type can still be changed in its own row)
    const [uploadTypes, setUploadTypes] = useState({});
    const [formLayout, setFormLayout] = useState(readStoredStockFormLayout);
    const [sort, setSort] = useState({ sortKey: null, sortOrder: null });
    const formRowsRef = useRef(formRows);
    const getPayloadRef = useRef(() => ({}));
    const [stockReportPdfLoadingRowIndex, setStockReportPdfLoadingRowIndex] = useState(null);
    const [stockReportHistoryRowIndex, setStockReportHistoryRowIndex] = useState(null);
    const [stockReportPreview, setStockReportPreview] = useState(null);
    const [stockReportPhase, setStockReportPhase] = useState("");
    const stockReportSnapshotRef = useRef(null);
    const { openGallery, galleryModal } = useStockAttachmentsGallery();

    useEffect(() => {
        formRowsRef.current = formRows;
    }, [formRows]);

    const shippingOrderOptions = useMemo(
        () => buildShippingOrderSelectOptions(shippingOrders),
        [shippingOrders]
    );

    const stockReportPdfHelpers = useMemo(
        () =>
            createStockPdfRowHelpers({
                clients,
                vessels,
                suppliers,
                pics,
                currencies,
                shippingOrders,
            }),
        [clients, vessels, suppliers, pics, currencies, shippingOrders]
    );

    const statusChangeActorName = useMemo(
        () =>
            (user?.name && String(user.name).trim()) ||
            (user?.email && String(user.email).trim()) ||
            "",
        [user?.name, user?.email]
    );

    // Load stock items for bulk edit or single edit
    const ADD_STOCK_HAS_DATA_KEY = "addStockHasData";
    const ADD_STOCK_HAS_DATA_EVENT = "addStockHasDataChange";

    const setAddStockHasDataFlag = useCallback((hasData) => {
        try {
            if (hasData) {
                sessionStorage.setItem(ADD_STOCK_HAS_DATA_KEY, "1");
            } else {
                sessionStorage.removeItem(ADD_STOCK_HAS_DATA_KEY);
            }
            window.dispatchEvent(new CustomEvent(ADD_STOCK_HAS_DATA_EVENT));
        } catch (e) {
            // ignore
        }
    }, []);

    const hasFormData = useCallback((rows) => {
        if (!Array.isArray(rows) || rows.length === 0) return false;
        const emptyRow = getEmptyRow();
        for (const row of rows) {
            for (const key of Object.keys(emptyRow)) {
                if (key === "id" || key === "attachmentsToDelete") continue;
                const v = row[key];
                const empty = emptyRow[key];
                if (v === empty) continue;
                if (Array.isArray(v) && Array.isArray(empty) && v.length === 0) continue;
                if (v != null && v !== "" && String(v).trim() !== "") return true;
                if (Array.isArray(v) && v.length > 0) return true;
            }
        }
        return false;
    }, []);

    useEffect(() => {
        if (!isEditing) {
            const hasData = hasFormData(formRows);
            setAddStockHasDataFlag(hasData);
        } else {
            setAddStockHasDataFlag(false);
        }
        return () => setAddStockHasDataFlag(false);
    }, [isEditing, formRows, hasFormData, setAddStockHasDataFlag]);

    // Load stock items for bulk edit or single edit
    const ensureStockData = useCallback(async () => {
        if (stockList && stockList.length > 0) {
            return stockList;
        }

        const response = await getStockList();
        if (response?.data?.stock_list) return response.data.stock_list;
        if (response?.stock_list) return response.stock_list;
        return [];
    }, [stockList, getStockList]);

    useEffect(() => {
        const loadStockItems = async () => {
            if (isEditFromList) return;
            if (!(isBulkEdit && bulkIds) && !(isEditing && id)) {
                return;
            }

            setIsLoading(true);
            try {
                const availableStock = await ensureStockData();

                if (isBulkEdit && bulkIds) {
                    const ids = bulkIds
                        .split(",")
                        .map((value) => value.trim())
                        .filter(Boolean);

                    const items = ids
                        .map((itemId) => {
                            const match = availableStock.find(
                                (stock) => String(stock.id) === String(itemId)
                            );
                            return match ? { ...match } : null;
                        })
                        .filter(Boolean);

                    if (items.length === 0) {
                        throw new Error("Selected stock items were not found.");
                    }

                    setSelectedItems(items);
                    // Load all selected items as separate rows for bulk edit
                    const rows = items.map((item, index) => {
                        const rowData = loadFormDataFromStock(item, true);
                        return { ...rowData, _order: index };
                    });
                    setSort({ sortKey: null, sortOrder: null });
                    setFormRows(rows.length > 0 ? rows : [{ ...getEmptyRow(), _order: 0 }]);
                } else if (isEditing && id) {
                    const match = availableStock.find(
                        (stock) => String(stock.id) === String(id)
                    );

                    if (!match) {
                        throw new Error("Stock item could not be found.");
                    }

                    loadFormDataFromStock(match);
                }
            } catch (error) {
                console.error("Failed to load stock items:", error);
                toast({
                    title: "Error",
                    description: error.message || "Failed to load stock items",
                    status: "error",
                    duration: 5000,
                    isClosable: true,
                });
                history.push("/admin/stock-list/main-db");
            } finally {
                setIsLoading(false);
            }
        };

        loadStockItems();
    }, [
        id,
        isEditing,
        isBulkEdit,
        isEditFromList,
        bulkIds,
        history,
        toast,
        ensureStockData,
    ]);

    // Currencies and PICs come from cache (useMasterData). Ensure clients/vessels cache on mount.
    useEffect(() => {
        if (hasFetchedCurrenciesRef.current) return;
        hasFetchedCurrenciesRef.current = true;
        refreshClients();
        refreshVessels();
    }, [refreshClients, refreshVessels]);

    useEffect(() => {
        formRows.forEach((row) => {
            if (!row.soId) return;
            ensureShippingOrderForSelection(row.soId, { soField: row.soIdApiHint ?? null });
        });
    }, [formRows, ensureShippingOrderForSelection]);

    useEffect(() => {
        if (!shippingOrders.length || hasPatchedLegacySoIdRef.current || !isEditing) return;
        hasPatchedLegacySoIdRef.current = true;

        setFormRows((prev) => {
            let changed = false;
            const next = prev.map((row) => {
                if (row.soId != null || !row.stockId) return row;
                const stock =
                    stockList?.find((s) => String(s.id) === String(row.stockId)) ||
                    selectedItemsFromState.find((s) => String(s.id) === String(row.stockId));
                if (!stock) return row;
                const soId = normalizeStockFormSoId(resolveStockSoIdForForm(stock, shippingOrders));
                if (!soId) return row;
                changed = true;
                return { ...row, soId };
            });
            return changed ? next : prev;
        });
    }, [shippingOrders, isEditing, stockList, selectedItemsFromState]);

    // Normalize currency values when currencies are loaded
    useEffect(() => {
        if (!currencies.length) return;
        setFormRows((prevRows) =>
            prevRows.map((row) => {
                if (!row.currency) {
                    return row;
                }
                const normalizedValue = String(row.currency);
                // Try exact ID match first
                const exactMatch = currencies.find((currency) => String(currency.id) === normalizedValue);
                if (exactMatch) {
                    return { ...row, currency: String(exactMatch.id) };
                }
                // Try fallback matching by name/code/symbol
                const fallbackMatch = currencies.find(
                    (currency) =>
                        String(currency.name)?.toLowerCase() === normalizedValue.toLowerCase() ||
                        String(currency.full_name)?.toLowerCase() === normalizedValue.toLowerCase() ||
                        String(currency.symbol)?.toLowerCase() === normalizedValue.toLowerCase() ||
                        String(currency.code)?.toLowerCase() === normalizedValue.toLowerCase()
                );
                return fallbackMatch ? { ...row, currency: String(fallbackMatch.id) } : row;
            })
        );
    }, [currencies]);

    // Sync form rows from cache (read getCached inside effect + refs to avoid infinite loop from useMasterData refs)
    const hasSyncedClientsRef = React.useRef(false);
    const hasSyncedVesselsRef = React.useRef(false);
    const hasSyncedSuppliersRef = React.useRef(false);

    const resolveOriginOptionId = useCallback((stock) => {
        const rawText = stock?.origin_text;
        if (rawText == null || rawText === false || rawText === "") return null;

        // origin_text may itself be a numeric id or an {id,name}/[id,name] value
        const asId = resolveStockLocationOptionId(rawText);
        if (asId != null) return asId;

        const text = normalizeStockOriginHubText(
            getStockLocationOptionName(rawText) || String(rawText)
        );
        if (!text) return null;

        const match = originTextOptions.find(
            (o) => normalizeStockOriginHubText(o.name || "") === text
        );
        return match ? match.id : null;
    }, [originTextOptions]);

    const resolveOriginDisplayName = useCallback((stock, originId = null) => {
        const fromField = getStockLocationOptionName(stock?.origin_text);
        if (fromField) return normalizeStockOriginHubText(fromField);

        if (
            typeof stock?.origin_text === "string" &&
            stock.origin_text &&
            !/^\d+$/.test(stock.origin_text.trim())
        ) {
            return normalizeStockOriginHubText(stock.origin_text);
        }

        if (originId != null) {
            const match = originTextOptions.find((o) => String(o.id) === String(originId));
            if (match?.name) return normalizeStockOriginHubText(match.name);
        }
        return "";
    }, [originTextOptions]);

    const seedLocationPinsFromStock = useCallback((stock, rowData) => {
        seedOption("viaHub1", rowData.narviStockViaHub1, rowData.narviStockViaHub1Name);
        seedOption("viaHub2", rowData.narviStockViaHub2, rowData.narviStockViaHub2Name);
        seedOption(
            "apDestination",
            rowData.narviStockApDestination,
            rowData.narviStockApDestinationName
        );
        seedOption("destination", rowData.destinationId, rowData.destinationName);
        seedOption(
            "origin",
            rowData.originId,
            rowData.origin_text || resolveOriginDisplayName(stock, rowData.originId)
        );
    }, [seedOption, resolveOriginDisplayName]);

    // Resolve originId / origin_text from options when they load (select is name-bound)
    useEffect(() => {
        if (!originTextOptions.length) return;
        setFormRows((prevRows) => {
            let changed = false;
            const next = prevRows.map((row) => {
                if (row.originId) {
                    const pinned = findOptionById("origin", originTextOptions, row.originId);
                    if (pinned) {
                        seedOption("origin", pinned.id, pinned.name);
                        const resolvedText = normalizeStockOriginHubText(pinned.name || "");
                        if (resolvedText && resolvedText !== normalizeStockOriginHubText(row.origin_text || "")) {
                            changed = true;
                            return { ...row, origin_text: resolvedText };
                        }
                        return row;
                    }
                    if (row.origin_text) seedOption("origin", row.originId, row.origin_text);
                    return row;
                }
                const text = normalizeStockOriginHubText(row.origin_text || "");
                if (!text) return row;
                const match = originTextOptions.find((o) => {
                    const name = normalizeStockOriginHubText(o.name || "");
                    return name === text || String(o.id) === text;
                });
                if (!match) return row;
                changed = true;
                seedOption("origin", match.id, match.name);
                return {
                    ...row,
                    originId: match.id,
                    origin_text: normalizeStockOriginHubText(match.name || text),
                };
            });
            return changed ? next : prevRows;
        });
    }, [originTextOptions, seedOption, findOptionById]);

    // Fill hub/destination display names + pins once option lists load / row location ids change
    const locationIdsKey = formRows
        .map((row) =>
            [
                row.narviStockViaHub1,
                row.narviStockViaHub2,
                row.narviStockApDestination,
                row.destinationId,
            ].join(":")
        )
        .join("|");
    useEffect(() => {
        if (
            !viaHub1Options.length &&
            !viaHub2Options.length &&
            !narviApDestinationOptions.length &&
            !destinationOptions.length
        ) {
            return;
        }
        setFormRows((prevRows) => {
            let changed = false;
            const next = prevRows.map((row) => {
                let updated = row;

                const applyName = (id, currentName, poolKey, pool, nameKey) => {
                    if (id == null || id === "") return;
                    const match = findOptionById(poolKey, pool, id);
                    const label = (match?.name || currentName || "").trim();
                    seedOption(poolKey, id, label || `#${id}`);
                    // Fill missing labels only — never blank out an existing name
                    if (match?.name && !String(currentName || "").trim()) {
                        changed = true;
                        updated = { ...updated, [nameKey]: match.name };
                    } else if (
                        match?.name &&
                        String(currentName || "").trim() &&
                        (/^#\d+$/.test(String(currentName).trim()) || /^Option \d+$/i.test(String(currentName).trim()))
                    ) {
                        changed = true;
                        updated = { ...updated, [nameKey]: match.name };
                    }
                };

                applyName(
                    updated.narviStockViaHub1,
                    updated.narviStockViaHub1Name,
                    "viaHub1",
                    viaHub1Options,
                    "narviStockViaHub1Name"
                );
                applyName(
                    updated.narviStockViaHub2,
                    updated.narviStockViaHub2Name,
                    "viaHub2",
                    viaHub2Options,
                    "narviStockViaHub2Name"
                );
                applyName(
                    updated.narviStockApDestination,
                    updated.narviStockApDestinationName,
                    "apDestination",
                    narviApDestinationOptions,
                    "narviStockApDestinationName"
                );
                applyName(
                    updated.destinationId,
                    updated.destinationName,
                    "destination",
                    destinationOptions,
                    "destinationName"
                );
                return updated;
            });
            return changed ? next : prevRows;
        });
    }, [
        locationIdsKey,
        viaHub1Options,
        viaHub2Options,
        narviApDestinationOptions,
        destinationOptions,
        findOptionById,
        seedOption,
    ]);

    useEffect(() => {
        const uniqueClientIds = [...new Set(formRows.map((row) => row.client).filter(Boolean).map((clientId) => String(clientId)))];
        uniqueClientIds.forEach((clientId) => {
            ensureVesselsLoadedForClient(clientId);
        });
    }, [formRows, ensureVesselsLoadedForClient]);

    // Normalize client IDs when formRows load
    useEffect(() => {
        if (!formRows.length) return;
        const clientsList = getCached(MASTER_KEYS.CLIENTS) ?? [];
        if (!clientsList.length || hasSyncedClientsRef.current) return;
        hasSyncedClientsRef.current = true;
        setFormRows((prevRows) =>
            prevRows.map((row) => {
                if (!row.client || row.client === "" || row.client === false) return row;
                const normalizedValue = String(row.client);
                const exactMatch = clientsList.find((client) => String(client.id) === normalizedValue);
                if (exactMatch) return { ...row, client: String(exactMatch.id) };
                const fallbackMatch = clientsList.find(
                    (client) => String(client.name)?.toLowerCase() === normalizedValue.toLowerCase()
                );
                if (fallbackMatch) return { ...row, client: String(fallbackMatch.id) };
                return row;
            })
        );
    }, [formRows]);

    // Normalize vessel IDs when formRows load and auto-fill vessel_eta (do not overwrite stock destination/hubs)
    useEffect(() => {
        if (!formRows.length) return;
        const vesselsList = getCached(MASTER_KEYS.VESSELS) ?? [];
        if (!vesselsList.length || hasSyncedVesselsRef.current) return;
        hasSyncedVesselsRef.current = true;
        setFormRows((prevRows) =>
            prevRows.map((row) => {
                if (!row.vessel || row.vessel === "" || row.vessel === false) return row;
                const normalizedValue = String(row.vessel);
                const exactMatch = vesselsList.find((vessel) => String(vessel.id) === normalizedValue);
                const fallbackMatch = !exactMatch
                    ? vesselsList.find(
                        (vessel) => String(vessel.name)?.toLowerCase() === normalizedValue.toLowerCase()
                    )
                    : null;
                const match = exactMatch || fallbackMatch;
                if (!match) return row;

                const updatedRow = { ...row, vessel: String(match.id) };
                // Only fill vessel metadata when missing — never clobber stock destination / AP destination
                if (!updatedRow.vesselDestination) {
                    const vesselDest =
                        match.destination_name ||
                        getStockLocationOptionName(match.destination_id) ||
                        getStockLocationOptionName(match.destination) ||
                        "";
                    if (vesselDest) updatedRow.vesselDestination = vesselDest;
                }
                if (!updatedRow.vesselEta && (match.eta || match.eta_date)) {
                    const etaDate = match.eta_date || match.eta;
                    updatedRow.vesselEta = etaDate instanceof Date
                        ? etaDate.toISOString().split("T")[0]
                        : (typeof etaDate === "string" ? etaDate.split(" ")[0] : "");
                }
                return updatedRow;
            })
        );
    }, [formRows]);

    // Normalize supplier IDs when formRows load
    useEffect(() => {
        if (!formRows.length) return;
        const suppliersList = getCached(MASTER_KEYS.SUPPLIERS) ?? [];
        if (!suppliersList.length || hasSyncedSuppliersRef.current) return;
        hasSyncedSuppliersRef.current = true;
        setFormRows((prevRows) =>
            prevRows.map((row) => {
                if (!row.supplier || row.supplier === "" || row.supplier === false) return row;
                const normalizedValue = String(row.supplier);
                const exactMatch = suppliersList.find((supplier) => String(supplier.id) === normalizedValue);
                if (exactMatch) return { ...row, supplier: String(exactMatch.id) };
                const fallbackMatch = suppliersList.find(
                    (supplier) => String(supplier.name)?.toLowerCase() === normalizedValue.toLowerCase()
                );
                if (fallbackMatch) return { ...row, supplier: String(fallbackMatch.id) };
                return row;
            })
        );
    }, [formRows]);

    // Helper functions to add/remove prefixes for SO NUMBER, SI NUMBER, SI COMBINED, and DI NUMBER
    // These functions preserve internal spaces (e.g., "00021 1.1" remains "00021 1.1")
    const addSOPrefix = (value) => {
        if (!value || value === "" || value === "-") return "";
        // .trim() removes leading/trailing spaces, but preserves internal spaces
        const str = String(value).trim();
        if (str === "-") return "";
        if (str.startsWith("SO-")) return str;
        const withoutPrefix = str.startsWith("SO-") ? str.substring(3) : str;
        // Preserve internal spaces when adding prefix (e.g., "00021 1.1" -> "SO-00021 1.1")
        return `SO-${withoutPrefix}`;
    };

    const removeSOPrefix = (value) => {
        if (!value || value === "" || value === "-") return "";
        const str = String(value).trim();
        if (str.startsWith("SO-")) return str.substring(3);
        return str;
    };

    const addSIPrefix = (value) => {
        if (!value || value === "" || value === "-") return "";
        // Preserve spaces in the middle of the value (e.g., "00021 1.1")
        const str = String(value).trim();
        if (str === "-") return "";
        if (str.startsWith("SI-")) return str;
        const withoutPrefix = str.startsWith("SI-") ? str.substring(3) : str;
        // Preserve internal spaces when adding prefix
        return `SI-${withoutPrefix}`;
    };

    const removeSIPrefix = (value) => {
        if (!value || value === "" || value === "-") return "";
        const str = String(value).trim();
        if (str.startsWith("SI-")) return str.substring(3);
        return str;
    };

    const addSICombinedPrefix = (value) => {
        if (!value || value === "" || value === "-") return "";
        // Preserve spaces in the middle of the value (e.g., "00021 1.1")
        const str = String(value).trim();
        if (str === "-") return "";
        if (str.startsWith("SIC-")) return str;
        let withoutPrefix = str;
        if (str.startsWith("SIC-")) {
            withoutPrefix = str.substring(4);
        } else if (str.startsWith("SI-C-")) {
            withoutPrefix = str.substring(5);
        } else if (str.startsWith("SI-")) {
            withoutPrefix = str.substring(3);
        }
        // Preserve internal spaces when adding prefix
        return `SIC-${withoutPrefix}`;
    };

    const removeSICombinedPrefix = (value) => {
        if (!value || value === "" || value === "-") return "";
        const str = String(value).trim();
        if (str.startsWith("SIC-")) return str.substring(4);
        if (str.startsWith("SI-C-")) return str.substring(5);
        if (str.startsWith("SI-")) return str.substring(3);
        return str;
    };

    const addDIPrefix = (value) => {
        if (!value || value === "" || value === "-") return "";
        // Preserve spaces in the middle of the value (e.g., "00021 1.1")
        const str = String(value).trim();
        if (str === "-") return "";
        if (str.startsWith("DI-")) return str;
        const withoutPrefix = str.startsWith("DI-") ? str.substring(3) : str;
        // Preserve internal spaces when adding prefix
        return `DI-${withoutPrefix}`;
    };

    const removeDIPrefix = (value) => {
        if (!value || value === "" || value === "-") return "";
        const str = String(value).trim();
        if (str.startsWith("DI-")) return str.substring(3);
        return str;
    };

    const toNumber = (value) => {
        if (value === "" || value === null || value === undefined) {
            return 0;
        }
        const parsed = Number(value);
        return Number.isNaN(parsed) ? 0 : parsed;
    };

    const loadFormDataFromStock = (stock, returnData = false) => {
        // Convert IDs to strings for consistent comparison, but preserve empty strings
        // Handle false, null, undefined, and empty strings as empty
        const normalizeId = (value) => {
            if (value === null || value === undefined || value === "" || value === false) return "";
            if (typeof value === "object" && value !== null) {
                if (value.id !== undefined && value.id !== null && value.id !== false && value.id !== "") {
                    return String(value.id);
                }
                return "";
            }
            return String(value);
        };

        const resolveRelationId = (...candidates) => {
            for (const candidate of candidates) {
                const id = normalizeId(candidate);
                if (id) return id;
            }
            return "";
        };

        // Helper to get field value, treating false as empty
        const getFieldValue = (value, fallback = "") => {
            if (value === null || value === undefined || value === false) return fallback;
            return value || fallback;
        };

        const rowData = {
            id: stock.id || Date.now() + Math.random(),
            stockId: stock.id || null, // Store the original stock ID for updates
            stockItemId: getFieldValue(stock.stock_item_id),
            client: resolveRelationId(stock.client_id, stock.client),
            vessel: resolveRelationId(stock.vessel_id, stock.vessel),
            pic: resolveRelationId(stock.pic_new, stock.pic_id, stock.pic) || null,
            stockStatus: normalizeStockStatusKey(getFieldValue(stock.stock_status)),
            supplier: resolveRelationId(stock.supplier_id, stock.supplier),
            poNumber: getFieldValue(stock.po_text) || "",
            reqNo: getFieldValue(stock.req_no) || "",
            expReadyInStock: getFieldValue(stock.exp_ready_in_stock) || "",
            warehouses: normalizeWarehousesFromStock(stock),
            warehouseId: warehousesToText(normalizeWarehousesFromStock(stock)),
            dateOnStock: getFieldValue(stock.date_on_stock) || "",
            shippedDate: getFieldValue(stock.shipped_date) || "",
            deliveredDate: getFieldValue(stock.delivered_date) || "",
            item: stock.item || stock.items || stock.item_id || stock.stock_items_quantity || "",
            weightKgs: getFieldValue(stock.weight_kg ?? stock.weight_kgs, ""),
            lengthCm: getFieldValue(stock.length_cm, ""),
            widthCm: getFieldValue(stock.width_cm, ""),
            heightCm: getFieldValue(stock.height_cm, ""),
            volumeNoDim: getFieldValue(stock.volume_no_dim ?? stock.volume_dim ?? stock.volume_cbm, ""),
            lwhText: getFieldValue(stock.lwh_text),
            t1: isStockT1Marked(getFieldValue(stock.t_1)) ? "x" : "",
            brandIssue: isStockT1Marked(getFieldValue(stock.brand_issue)) ? "x" : "",
            dgUn: getFieldValue(stock.dg_un) || "",
            value: normalizeStockValueForForm(getFieldValue(stock.value, "")),
            currency: resolveRelationId(stock.currency_id, stock.currency) || null,
            originId: (() => {
                const oid = resolveOriginOptionId(stock);
                return oid != null ? oid : null;
            })(),
            origin_text: (() => {
                const oid = resolveOriginOptionId(stock);
                return resolveOriginDisplayName(stock, oid);
            })(),
            narviStockViaHub1: resolveStockLocationOptionId(stock.narvi_stock_via_hub1),
            narviStockViaHub1Name: getStockLocationOptionName(stock.narvi_stock_via_hub1),
            narviStockViaHub2: resolveStockLocationOptionId(stock.narvi_stock_via_hub2),
            narviStockViaHub2Name: getStockLocationOptionName(stock.narvi_stock_via_hub2),
            narviStockApDestination: resolveStockLocationOptionId(stock.narvi_stock_ap_destination),
            narviStockApDestinationName: getStockLocationOptionName(stock.narvi_stock_ap_destination),
            destinationId: resolveStockLocationOptionId(stock.narvi_stock_destination),
            destinationName: getStockLocationOptionName(stock.narvi_stock_destination),
            shippingDoc: getFieldValue(stock.shipping_doc),
            exportDoc: getFieldValue(stock.export_doc),
            exportDoc2: getFieldValue(stock.export_doc_2),
            warning: getFieldValue(stock.warning),
            remarks: getFieldValue(stock.remarks),
            internalRemark: getFieldValue(stock.internal_remark),
            soId: normalizeStockFormSoId(resolveStockSoIdForForm(stock, shippingOrders)),
            soIdApiHint: stock.so_id ?? stock.stock_so_number ?? null,
            siNumber: addSIPrefix(getFieldValue(stock.si_number) || ""),
            siCombined: addSICombinedPrefix(stock.si_combined === false ? "" : (getFieldValue(stock.si_combined) || "")),
            diNumber: addDIPrefix(getFieldValue(stock.di_no) || ""),
            clientAccess: Boolean(stock.client_access),
            cancelText: normalizeCancelTextForForm(stock.cancel_text),
            // Internal fields for API payload (auto-filled or from data)
            vesselDestination: getFieldValue(stock.vessel_destination) || "",
            vesselEta: getFieldValue(stock.vessel_eta),
            itemId: normalizeId(stock.item_id) || "",
            volumeCbm: getFieldValue(stock.volume_cbm, ""),
            blank: getFieldValue(stock.blank, ""),
            details: getFieldValue(stock.details) || getFieldValue(stock.item_desc),
            attachments: [], // New uploads will be added here
            attachmentsToDelete: [], // IDs of attachments to delete
            stockStatusChangedBy: "",
            stockStatusPreviousForPayload: "",
            existingAttachments: Array.isArray(stock.attachments) ? stock.attachments : [], // Existing attachments from API
            dimensions: Array.isArray(stock.dimensions) ? stock.dimensions.map(dim => ({
                id: dim.id || null,
                calculation_method: dim.calculation_method || "lwh",
                length_cm: dim.length_cm || "",
                width_cm: dim.width_cm || "",
                height_cm: dim.height_cm || "",
                volume_dim: dim.volume_dim || "",
                volume_cbm: dim.volume_cbm || "",
                cw_air_freight: dim.cw_air_freight || "",
                cw_courier: dim.cw_courier || "",
                cw_road: dim.cw_road || "",
                cw_lcl: dim.cw_lcl || "",
                weight_kg: dim.weight_kg || "",
            })) : [],
        };

        seedLocationPinsFromStock(stock, rowData);

        if (returnData) {
            return rowData;
        }
        setSort({ sortKey: null, sortOrder: null });
        setFormRows([{ ...rowData, _order: 0 }]);
    };

    // Load items passed from stock list (edit via add-stock route)
    useEffect(() => {
        if (!isEditFromList) return;
        if (hasInitializedFromListRef.current) return;
        hasInitializedFromListRef.current = true;

        const rows = selectedItemsFromState.map((item, index) => ({
            ...loadFormDataFromStock(item, true),
            _order: index,
        }));
        setSelectedItems(selectedItemsFromState);
        setSort({ sortKey: null, sortOrder: null });
        setFormRows(rows.length > 0 ? rows : [{ ...getEmptyRow(), _order: 0 }]);
        setIsLoading(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isEditFromList, selectedItemsFromState]);

    // Resume from Drafts: overlay the draft rows after the form's own init/fetch (never overwritten by it)
    const { draft: resumedDraft } = useResumeDraft(["stock"], { ready: !isLoading });
    useEffect(() => {
        if (!resumedDraft || hasAppliedDraftRef.current) return;
        const draftRows = resumedDraft.formState?.formRows;
        if (!Array.isArray(draftRows) || draftRows.length === 0) return;
        hasAppliedDraftRef.current = true;
        const nextRows = draftRows.map((row, index) => ({
            ...getEmptyRow(),
            ...row,
            _order: row?._order ?? index,
        }));
        formRowsRef.current = nextRows;
        setSort({ sortKey: null, sortOrder: null });
        setFormRows(nextRows);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [resumedDraft]);

    const navigateBackFromEdit = useCallback(() => {
        if (filterState) {
            const backPath = sourcePage === "stocks"
                ? "/admin/stock-list/stocks"
                : "/admin/stock-list/main-db";
            history.push({
                pathname: backPath,
                state: { filterState, fromEdit: true },
            });
        } else {
            history.goBack();
        }
    }, [filterState, sourcePage, history]);

    // Copy value(s) to row(s) below
    const copyValueToRowsBelow = (rowIndex, fields, copyToAll = false) => {
        const fieldList = Array.isArray(fields) ? fields : [fields];

        setFormRows((prev) => {
            const newRows = [...prev];
            const sourceValues = {};
            fieldList.forEach((field) => {
                sourceValues[field] = newRows[rowIndex][field];
            });
            // Copied warehouses/dimensions are new rows on the target stock — never reuse source ids
            if (Array.isArray(sourceValues.warehouses)) {
                sourceValues.warehouses = sourceValues.warehouses.map((wh) => ({ ...(wh || {}), id: null }));
            }

            const applyCopy = (targetIndex) => {
                // Cancel reason only applies to cancelled rows (it is hidden on other statuses)
                if (
                    fieldList.includes("cancelText") &&
                    normalizeStockStatusKey(newRows[targetIndex].stockStatus) !== "cancelled"
                ) {
                    return;
                }
                newRows[targetIndex] = withUnlockedStockReport(newRows[targetIndex], sourceValues);
            };

            if (copyToAll) {
                for (let i = rowIndex + 1; i < newRows.length; i++) {
                    applyCopy(i);
                }
            } else if (rowIndex + 1 < newRows.length) {
                applyCopy(rowIndex + 1);
            }

            return newRows;
        });
    };

    const assignCell = (rowIndex, fields, children, align = "center") => (
        <CellWithAssignMenu
            rowIndex={rowIndex}
            fields={fields}
            onCopy={copyValueToRowsBelow}
            totalRows={formRows.length}
            align={align}
        >
            {children}
        </CellWithAssignMenu>
    );

    // Handle file upload for attachments
    const handleFileUpload = (rowIndex, files) => {
        const fileArray = Array.from(files || []);
        const filePromises = fileArray.map(file => new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => {
                const result = reader.result || '';
                // Extract base64 data without data URL prefix
                const base64data = typeof result === 'string' && result.includes(',') ? result.split(',')[1] : result;
                resolve({
                    filename: file.name,
                    datas: base64data,
                    mimetype: file.type || 'application/octet-stream',
                    document_type: uploadTypes[rowIndex] || DEFAULT_DOCUMENT_TYPE
                });
            };
            reader.readAsDataURL(file);
        }));

        Promise.all(filePromises).then(newAttachments => {
            setFormRows(prevRows => prevRows.map((row, idx) => {
                if (idx === rowIndex) {
                    return withUnlockedStockReport(row, {
                        attachments: [...(row.attachments || []), ...newAttachments],
                    });
                }
                return row;
            }));
        });
    };

    // Handle attachment deletion (for new uploads)
    const handleDeleteAttachment = (rowIndex, attachmentIndex) => {
        setFormRows(prevRows => prevRows.map((row, idx) => {
            if (idx === rowIndex) {
                const newAttachments = [...(row.attachments || [])];
                newAttachments.splice(attachmentIndex, 1);
                return withUnlockedStockReport(row, { attachments: newAttachments });
            }
            return row;
        }));
    };

    // Handle existing attachment deletion (marks for deletion in API)
    const handleDeleteExistingAttachment = (rowIndex, attachmentId) => {
        setFormRows(prevRows => prevRows.map((row, idx) => {
            if (idx === rowIndex) {
                const existingAttachments = [...(row.existingAttachments || [])];
                const updatedAttachments = existingAttachments.filter(att => att.id !== attachmentId);
                const attachmentsToDelete = [...(row.attachmentsToDelete || []), attachmentId];
                return withUnlockedStockReport(row, {
                    existingAttachments: updatedAttachments,
                    attachmentsToDelete: attachmentsToDelete,
                });
            }
            return row;
        }));
    };

    // Type of a file that is still waiting to be saved
    const handlePendingTypeChange = (rowIndex, attachmentIndex, value) => {
        setFormRows(prevRows => prevRows.map((row, idx) => {
            if (idx !== rowIndex) return row;
            return {
                ...row,
                attachments: (row.attachments || []).map((att, i) =>
                    i === attachmentIndex ? { ...att, document_type: value } : att
                ),
            };
        }));
    };

    // A saved file is retagged on the server right away
    const handleExistingTypeChange = async (rowIndex, attachmentId, value) => {
        try {
            await setAttachmentDocumentType(attachmentId, value);
            setFormRows(prevRows => prevRows.map((row, idx) =>
                idx === rowIndex
                    ? { ...row, existingAttachments: withFileDocumentType(row.existingAttachments, attachmentId, value) }
                    : row
            ));
        } catch (err) {
            toast({
                title: "Could not change the file type",
                description: err?.response?.data?.result?.message || err?.message || "Please try again.",
                status: "error",
                duration: 5000,
                isClosable: true,
            });
        }
    };

    const handleInputChange = (rowIndex, field, value) => {
        if (field === "vessel" && isBlankStockRelation(formRows[rowIndex]?.client)) {
            return;
        }
        if (field === "client" && value) {
            ensureVesselsLoadedForClient(value);
        }
        setFormRows(prev => {
            const newRows = [...prev];
            const oldStatus = prev[rowIndex]?.stockStatus ?? "";
            const previousClient = prev[rowIndex]?.client == null ? "" : String(prev[rowIndex].client);
            let processedValue = value;

            if (field === "dateOnStock") {
                processedValue = clampIsoDateToToday(value);
            } else if (field === "soId") {
                processedValue = normalizeStockFormSoId(value);
            } else if (field === "siNumber") {
                if (value && value !== "") {
                    // Remove existing prefix if present, then add it back (preserves spaces)
                    const withoutPrefix = value.startsWith("SI-") ? value.substring(3) : value;
                    processedValue = `SI-${withoutPrefix}`;
                } else {
                    processedValue = "";
                }
            } else if (field === "siCombined") {
                if (value && value !== "") {
                    // Remove existing prefix if present, then add it back (preserves spaces)
                    let withoutPrefix = value;
                    if (value.startsWith("SIC-")) {
                        withoutPrefix = value.substring(4);
                    } else if (value.startsWith("SI-C-")) {
                        withoutPrefix = value.substring(5);
                    } else if (value.startsWith("SI-")) {
                        withoutPrefix = value.substring(3);
                    }
                    processedValue = `SIC-${withoutPrefix}`;
                } else {
                    processedValue = "";
                }
            } else if (field === "diNumber") {
                if (value && value !== "") {
                    // Remove existing prefix if present, then add it back (preserves spaces)
                    const withoutPrefix = value.startsWith("DI-") ? value.substring(3) : value;
                    processedValue = `DI-${withoutPrefix}`;
                } else {
                    processedValue = "";
                }
            } else if (isStockOriginHubFormField(field)) {
                processedValue = normalizeStockOriginHubText(value);
            }

            const updatedRow = {
                ...newRows[rowIndex],
                [field]: processedValue,
                stockReportLocked: false,
            };

            if (field === "client") {
                const nextClient = processedValue == null ? "" : String(processedValue);
                if (previousClient !== nextClient) {
                    updatedRow.vessel = "";
                    updatedRow.destinationId = null;
                    updatedRow.destinationName = "";
                    updatedRow.vesselDestination = "";
                    updatedRow.vesselEta = "";
                    updatedRow.narviStockApDestination = null;
                    updatedRow.narviStockApDestinationName = "";
                }
            }

            // Auto-fill vessel-related fields when vessel is selected by the user
            if (field === "vessel" && value) {
                const selectedVessel =
                    getVesselOptionsForClient(updatedRow.client).find((v) => String(v.id) === String(value)) ||
                    vessels.find((v) => String(v.id) === String(value));
                if (selectedVessel) {
                    const vesselDestinationName =
                        selectedVessel.destination_name ||
                        getStockLocationOptionName(selectedVessel.destination_id) ||
                        getStockLocationOptionName(selectedVessel.destination) ||
                        "";
                    if (vesselDestinationName) {
                        updatedRow.vesselDestination = vesselDestinationName;
                    }
                    // Auto-fill vessel_eta from vessel
                    if (selectedVessel.eta || selectedVessel.eta_date) {
                        const etaDate = selectedVessel.eta_date || selectedVessel.eta;
                        updatedRow.vesselEta = etaDate instanceof Date
                            ? etaDate.toISOString().split('T')[0]
                            : (typeof etaDate === 'string' ? etaDate.split(' ')[0] : "");
                    }
                }
            }

            // Calculate volume_cbm from dimensions if available (LWH)
            if (field === "lengthCm" || field === "widthCm" || field === "heightCm") {
                const length = toNumber(updatedRow.lengthCm || 0);
                const width = toNumber(updatedRow.widthCm || 0);
                const height = toNumber(updatedRow.heightCm || 0);
                if (length > 0 && width > 0 && height > 0) {
                    // Convert cm to meters and calculate CBM: (L * W * H) / 1,000,000
                    updatedRow.volumeCbm = calculateVolumeCbmFromLwhCm(length, width, height);
                }
            }

            if (field === "stockStatus") {
                const newStatus = processedValue ?? "";
                if (String(oldStatus) !== String(newStatus) && String(newStatus).trim() !== "") {
                    updatedRow.stockStatusChangedBy = statusChangeActorName;
                    updatedRow.stockStatusPreviousForPayload = oldStatus;
                    updatedRow.statusWaived = undefined;
                    // Moving to Stock requires a generated SL (Stock) Report before saving
                    updatedRow.stockReportRequired = normalizeStockStatusKey(newStatus) === "stock";
                }
            }

            if (field === "soId") {
                const order = shippingOrders.find((o) => String(o.id) === String(processedValue));
                updatedRow.soIdApiHint = order
                    ? { id: order.id, name: order.name, so_id: order.so_id }
                    : processedValue
                        ? updatedRow.soIdApiHint
                        : null;
            }

            if (field === "warehouses") {
                updatedRow.warehouseId = warehousesToText(value);
            }

            // Stock is only valid while its requirements hold: if this edit breaks them, drop the status
            if (field !== "stockStatus" && normalizeStockStatusKey(updatedRow.stockStatus) === "stock") {
                const brokenNow = getMissingStatusIssues([updatedRow]);
                if (brokenNow.length > 0 && getMissingStatusIssues([prev[rowIndex]]).length === 0) {
                    const changedThisSession = Boolean(updatedRow.stockReportRequired);
                    updatedRow.stockStatus = changedThisSession
                        ? normalizeStockStatusKey(updatedRow.stockStatusPreviousForPayload)
                        : "";
                    updatedRow.stockReportRequired = false;
                    updatedRow.statusResetIssues = brokenNow[0].missing;
                }
            }

            newRows[rowIndex] = updatedRow;
            return newRows;
        });
    };

    // Tell the user when a status was removed because a required field was cleared
    useEffect(() => {
        const resetIndex = formRows.findIndex((row) => row.statusResetIssues);
        if (resetIndex === -1) return;
        const missing = formRows[resetIndex].statusResetIssues;
        setStatusRequirementIssues([
            { rowNumber: resetIndex + 1, status: "stock", statusLabel: "Stock status removed", missing },
        ]);
        setFormRows((prev) =>
            prev.map((row) => (row.statusResetIssues ? { ...row, statusResetIssues: undefined } : row))
        );
    }, [formRows]);

    const openCancelReasonModal = (rowIndex) => {
        const row = formRowsRef.current?.[rowIndex] || formRows[rowIndex];
        setCancelReasonModal({
            rowIndex,
            previousStatus: row?.stockStatus ?? "",
            text: normalizeCancelTextForForm(row?.cancelText),
        });
        onCancelReasonModalOpen();
    };

    const handleCancelReasonModalDismiss = () => {
        setCancelReasonModal({ rowIndex: null, previousStatus: "", text: "" });
        onCancelReasonModalClose();
    };

    const handleCancelReasonModalConfirm = () => {
        const { rowIndex, text } = cancelReasonModal;
        if (rowIndex == null) {
            handleCancelReasonModalDismiss();
            return;
        }
        const reason = normalizeCancelTextForForm(text);
        setFormRows((prev) => {
            const newRows = [...prev];
            const oldStatus = prev[rowIndex]?.stockStatus ?? "";
            const updatedRow = {
                ...prev[rowIndex],
                stockStatus: "cancelled",
                cancelText: reason,
            };
            if (String(oldStatus) !== "cancelled") {
                updatedRow.stockStatusChangedBy = statusChangeActorName;
                updatedRow.stockStatusPreviousForPayload = oldStatus;
            }
            newRows[rowIndex] = withUnlockedStockReport(updatedRow);
            return newRows;
        });
        handleCancelReasonModalDismiss();
    };

    const handleStockStatusSelectChange = (rowIndex, nextStatus) => {
        const normalized = normalizeStockStatusKey(nextStatus) || "";
        if (normalized === "cancelled") {
            openCancelReasonModal(rowIndex);
            return;
        }
        const currentRow = formRowsRef.current?.[rowIndex] ?? formRows[rowIndex];
        const alreadyStock = normalizeStockStatusKey(currentRow?.stockStatus) === "stock";
        if (normalized === "stock" && !alreadyStock && currentRow) {
            // Stock: the status is only applied once every requirement is met; otherwise list what is missing
            const issues = getMissingStatusIssues([{ ...currentRow, stockStatus: "stock" }]).map((issue) => ({
                ...issue,
                rowNumber: rowIndex + 1,
            }));
            if (issues.length > 0) {
                setStatusRequirementIssues(issues);
                return;
            }
            handleInputChange(rowIndex, "stockStatus", nextStatus);
            setPendingStockPreviewIndex(rowIndex);
            return;
        }
        if (normalized && normalized !== "stock" && currentRow && normalizeStockStatusKey(currentRow.stockStatus) !== normalized) {
            const issues = getMissingStatusIssues([{ ...currentRow, stockStatus: normalized }]).map((issue) => ({
                ...issue,
                rowNumber: rowIndex + 1,
            }));
            if (issues.length > 0) {
                // Not applied yet: the user either fills the fields or sets the status anyway with a reason
                setPendingStatusChange({ rowIndex, status: nextStatus });
                setStatusRequirementIssues(issues);
                return;
            }
        }
        handleInputChange(rowIndex, "stockStatus", nextStatus);
    };

    // Apply the picked status although required fields are missing; the reason is recorded in Warning
    const handleSetStatusAnyway = (reason) => {
        const pending = pendingStatusChange;
        const issue = statusRequirementIssues[0];
        if (!pending || !issue) return;
        const waivedStatus = normalizeStockStatusKey(pending.status);
        handleInputChange(pending.rowIndex, "stockStatus", pending.status);
        setFormRows((prev) =>
            prev.map((row, index) => {
                if (index !== pending.rowIndex) return row;
                const note = `${STATUS_WAIVER_NOTE_PREFIX} ${issue.missing.join(", ")} — ${reason}`;
                return {
                    ...row,
                    warning: mergeStatusWaiverNote(row.warning, note, row.statusWaiverNote),
                    statusWaiverNote: note,
                    statusWaived: waivedStatus,
                };
            })
        );
        setPendingStatusChange(null);
        setStatusRequirementIssues([]);
    };

    // Click on "Generate Stock Report": for Stock rows, surface missing fields before the preview
    const handleGenerateStockReportClick = (rowIndex) => {
        const row = formRowsRef.current?.[rowIndex] ?? formRows[rowIndex];
        if (row && normalizeStockStatusKey(row.stockStatus) === "stock") {
            const issues = getMissingStatusIssues([row]).map((issue) => ({ ...issue, rowNumber: rowIndex + 1 }));
            if (issues.length > 0) {
                setStatusRequirementIssues(issues);
                return;
            }
        }
        openStockReportPreview(rowIndex);
    };

    const handleColumnSort = (sortKey) => {
        const column = STOCK_FORM_SORT_COLUMNS.find((item) => item.sortKey === sortKey);
        if (!column) return;

        const nextSort =
            sort.sortKey !== sortKey
                ? { sortKey, sortOrder: "asc" }
                : sort.sortOrder === "asc"
                    ? { sortKey, sortOrder: "desc" }
                    : { sortKey: null, sortOrder: null };

        const ctx = {
            clients,
            vessels,
            pics,
            suppliers,
            currencies,
            shippingOrders,
            getVesselOptionsForClient,
        };

        const indexed = formRows.map((row, oldIndex) => ({ row, oldIndex }));
        indexed.sort((left, right) => {
            if (!nextSort.sortKey) {
                return (Number(left.row._order) || 0) - (Number(right.row._order) || 0);
            }
            const compared = compareStockSortValues(
                getStockFormSortValue(left.row, column, ctx),
                getStockFormSortValue(right.row, column, ctx),
                nextSort.sortOrder
            );
            if (compared !== 0) return compared;
            return (Number(left.row._order) || 0) - (Number(right.row._order) || 0);
        });

        const oldIndexesInNewOrder = indexed.map((item) => item.oldIndex);
        setSort(nextSort);
        setFormRows(indexed.map((item) => item.row));
        setStockReportPdfLoadingRowIndex((prev) => remapRowIndex(prev, oldIndexesInNewOrder));
        setStockReportHistoryRowIndex((prev) => remapRowIndex(prev, oldIndexesInNewOrder));
        setCancelReasonModal((prev) => {
            if (prev?.rowIndex == null) return prev;
            return { ...prev, rowIndex: remapRowIndex(prev.rowIndex, oldIndexesInNewOrder) };
        });
    };

    // Add new row
    const handleAddRow = () => {
        setFormRows((prev) => {
            const maxOrder = prev.reduce((max, row) => Math.max(max, Number(row._order) || 0), -1);
            return [...prev, { ...getEmptyRow(), _order: maxOrder + 1 }];
        });
    };

    // Copy/Repeat row
    const handleCopyRow = (rowIndex) => {
        setFormRows(prev => {
            const rowToCopy = prev[rowIndex];
            const maxOrder = prev.reduce((max, row) => Math.max(max, Number(row._order) || 0), -1);
            const newRow = {
                ...rowToCopy,
                id: Date.now() + Math.random(), // New unique ID
                stockId: null, // Clear stockId so it's treated as a new record
                stockItemId: "", // Clear stockItemId for new record
                updateBaselineRow: null,
                stockReportLocked: false,
                _order: maxOrder + 1,
                dimensions: Array.isArray(rowToCopy.dimensions)
                    ? rowToCopy.dimensions.map((dim) => ({ ...(dim || {}), id: null }))
                    : [],
                warehouses: Array.isArray(rowToCopy.warehouses)
                    ? rowToCopy.warehouses.map((wh) => ({ ...(wh || {}), id: null }))
                    : [],
            };
            const newRows = [...prev];
            newRows.splice(rowIndex + 1, 0, newRow); // Insert after current row
            return newRows;
        });
    };

    // Delete row
    const handleDeleteRow = (rowIndex) => {
        if (formRows.length > 1) {
            setFormRows(prev => prev.filter((_, index) => index !== rowIndex));
        } else {
            toast({
                title: 'Warning',
                description: 'At least one row is required',
                status: 'warning',
                duration: 3000,
                isClosable: true,
            });
        }
    };

    // Discard: clear all form data and navigate to stocklist view/edit page (add-stock only)
    const handleDiscard = () => {
        setSort({ sortKey: null, sortOrder: null });
        setFormRows([{ ...getEmptyRow(), _order: 0 }]);
        try {
            sessionStorage.removeItem(ADD_STOCK_HAS_DATA_KEY);
            window.dispatchEvent(new CustomEvent(ADD_STOCK_HAS_DATA_EVENT));
        } catch (e) {
            // ignore
        }
        history.push("/admin/stock-list/stocks");
    };

    const stockCreatePayloadContext = useMemo(
        () => ({
            clients,
            vessels,
            suppliers,
            currencies,
            pics,
            destinationOptions,
            narviApDestinationOptions,
            shippingOrders,
            normalizeStockStatusKey,
            removeSIPrefix,
            removeDIPrefix,
            removeSICombinedPrefix,
        }),
        [
            clients,
            vessels,
            suppliers,
            currencies,
            pics,
            destinationOptions,
            narviApDestinationOptions,
            shippingOrders,
        ]
    );

    const getPayload = (rowData, includeStockId = false) => {
        if (!includeStockId) {
            return buildStockCreateLinePayload(rowData, stockCreatePayloadContext);
        }

        const splitLines = (val) =>
            (val || "")
                .split(/\r?\n/)
                .map((v) => v.trim())
                .filter(Boolean);

        const poArray = splitLines(rowData.poNumber);
        const reqArray = splitLines(rowData.reqNo);
        const lwhArray = splitLines(rowData.lwhText);

        const resolveOriginTextForPayload = (row) =>
            normalizeStockOriginHubText(row.origin_text);
        // Update payload (partial/changed fields) — create uses buildStockCreateLinePayload
        const payload = {
            stock_status: normalizeStockStatusKey(rowData.stockStatus) || "",
            stock_status_changed_by: rowData.stockStatusChangedBy || "",
            stock_status_previous: rowData.stockStatusPreviousForPayload ?? "",
            client_id: toClearableRelationId(rowData.client),
            supplier_id: toClearableRelationId(rowData.supplier),
            vessel_id: toClearableRelationId(rowData.vessel),
            // PO numbers: raw text + array of lines
            po_text: rowData.poNumber || "",
            req_no: rowData.reqNo || "",
            pic_new: toClearableRelationId(rowData.pic),
            item_id: toClearableRelationId(rowData.itemId),
            stock_items_quantity: toClearableRelationId(rowData.itemId),
            item: rowData.item !== "" && rowData.item !== null && rowData.item !== undefined ? toNumber(rowData.item) || 0 : 0,
            currency_id: toClearableRelationId(rowData.currency),
            origin_text: resolveOriginTextForPayload(rowData),
            narvi_stock_via_hub1: toStockLocationPayloadId(rowData.narviStockViaHub1),
            narvi_stock_via_hub2: toStockLocationPayloadId(rowData.narviStockViaHub2),
            ...buildNarviApDestinationSaveFields(rowData.narviStockApDestination),
            client_access: Boolean(rowData.clientAccess),
            warning: rowData.warning || "",
            t_1: rowData.t1 || "",
            brand_issue: rowData.brandIssue || "",
            remarks: rowData.remarks || "",
            internal_remark: rowData.internalRemark || "",
            cancel_text: normalizeCancelTextForSave(rowData.cancelText),
            weight_kg: toNumber(rowData.weightKgs) || 0,
            width_cm: toNumber(rowData.widthCm) || 0,
            length_cm: toNumber(rowData.lengthCm) || 0,
            height_cm: toNumber(rowData.heightCm) || 0,
            volume_dim: rowData.dimensions?.[0]?.calculation_method === "volume" ? (toNumber(rowData.dimensions[0].volume_dim) || 0) : 0,
            // volume_cbm calculated by backend from dimensions
            // LWH text: raw text + array of lines
            lwh_text: rowData.lwhText || "",
            cw_air_freight_new: toNumber(rowData.cwAirfreight) || 0,
            value: normalizeStockValueForSave(rowData.value),
            shipment_type: "", // Include shipment_type as empty string
            extra: rowData.extra2 || "",
            ...buildNarviDestinationSaveFields(rowData.destinationId),
            warehouses: undefined, // filled below with create/update/delete ops
            shipping_doc: rowData.shippingDoc || "",
            export_doc: rowData.exportDoc || "",
            export_doc_2: rowData.exportDoc2 || "",
            date_on_stock: toClearableDateValue(rowData.dateOnStock),
            exp_ready_in_stock: toClearableDateValue(rowData.expReadyInStock),
            shipped_date: toClearableDateValue(rowData.shippedDate),
            delivered_date: toClearableDateValue(rowData.deliveredDate),
            details: rowData.details || "",
            dg_un: rowData.dgUn || "", // DG/UN Number - Free text
            attachments: [], // filled below — only new pending files vs baseline
            attachment_to_delete: [], // filled below
            dimensions: undefined, // filled below with create/update/delete ops
            vessel_destination: rowData.vesselDestination ? String(rowData.vesselDestination) : "", // Free text field
            vessel_eta: toClearableDateValue(rowData.vesselEta),
            so_id: buildStockSoIdPayloadValue(rowData.soId, shippingOrders),
            si_number: rowData.siNumber ? (() => {
                let value = String(rowData.siNumber);
                // Add prefix if missing (preserves spaces)
                if (value && !value.startsWith("SI-")) {
                    value = `SI-${value}`;
                }
                return String(removeSIPrefix(value));
            })() : "",
            si_combined: rowData.siCombined ? (() => {
                let value = String(rowData.siCombined);
                // Add prefix if missing (preserves spaces)
                if (value && !value.startsWith("SIC-") && !value.startsWith("SI-C-") && !value.startsWith("SI-")) {
                    value = `SIC-${value}`;
                }
                const cleaned = String(removeSICombinedPrefix(value));
                return cleaned === "" ? false : cleaned;
            })() : false, // SI Combined - Free text (STRING type, can be false if empty)
            di_no: rowData.diNumber ? (() => {
                let value = String(rowData.diNumber);
                // Add prefix if missing (preserves spaces)
                if (value && !value.startsWith("DI-")) {
                    value = `DI-${value}`;
                }
                return String(removeDIPrefix(value));
            })() : "",
            vessel_destination_text: rowData.vesselDestination || "", // Include vessel_destination_text
        };

        // Also send parsed arrays so backend can use them as needed
        payload.po_text_array = poArray;
        payload.req_no_array = reqArray;
        payload.lwh_text_array = lwhArray;

        // Only include stock_item_id if it exists (for updates)
        if (rowData.stockItemId) {
            payload.stock_item_id = rowData.stockItemId;
        }

        // Include stock_id for update operations ONLY (not id field)
        if (includeStockId && rowData.stockId) {
            payload.stock_id = rowData.stockId;
            // DO NOT include id field - only stock_id is needed for update
        }

        // Diff against original stock or post-create form baseline — API only needs stock_id + changed fields
        const originalStock =
            selectedItems.find((s) => String(s.id) === String(rowData.stockId)) ||
            selectedItemsFromState.find((s) => String(s.id) === String(rowData.stockId)) ||
            (Array.isArray(stockList)
                ? stockList.find((s) => String(s.id) === String(rowData.stockId))
                : null);

        // Prefer post-status-save snapshot when present (list items often have empty dimensions [])
        const baselineFormRow = rowData.updateBaselineRow || null;

        // Only send attachments not already uploaded in a prior status-change / save
        payload.attachments = filterNewPendingAttachments(
            rowData.attachments,
            baselineFormRow?.attachments
        );
        payload.attachment_to_delete = filterNewAttachmentDeletes(
            rowData.attachmentsToDelete,
            baselineFormRow?.attachmentsToDelete
        );

        const originalDimensions = resolveDimensionsBaseline(
            originalStock?.dimensions,
            baselineFormRow?.dimensions
        );

        // Dimensions: create / update / delete ops (never re-create unchanged existing rows)
        const dimensionOps = buildStockUpdateDimensionsOps(
            rowData.dimensions,
            originalDimensions
        );
        if (dimensionOps) {
            payload.dimensions = dimensionOps;
        } else {
            delete payload.dimensions;
        }

        const warehouseOps = buildStockUpdateWarehousesOps(
            rowData.warehouses,
            resolveWarehousesBaseline(
                originalStock ? getServerWarehouses(originalStock) : null,
                baselineFormRow?.warehouses
            )
        );
        if (warehouseOps) {
            payload.warehouses = warehouseOps;
        } else {
            delete payload.warehouses;
        }

        const baselineRow = baselineFormRow
            || (originalStock ? loadFormDataFromStock(originalStock, true) : null);

        if (!baselineRow) {
            // No baseline yet (should be rare) — never re-send full create payload / dimensions
            delete payload.dimensions;
            delete payload.warehouses;
            return {
                stock_id: payload.stock_id,
                ...(payload.stock_item_id ? { stock_item_id: payload.stock_item_id } : {}),
                stock_status: payload.stock_status,
                stock_status_changed_by: payload.stock_status_changed_by,
                stock_status_previous: payload.stock_status_previous,
                cancel_text: payload.cancel_text,
                attachments: payload.attachments,
                attachment_to_delete: payload.attachment_to_delete,
            };
        }

        const baselinePayload = {
            stock_id: originalStock?.id ?? rowData.stockId,
            stock_status: normalizeStockStatusKey(baselineRow.stockStatus) || "",
            stock_status_changed_by: originalStock ? "" : (baselineRow.stockStatusChangedBy || ""),
            stock_status_previous: originalStock ? "" : (baselineRow.stockStatusPreviousForPayload ?? ""),
            client_id: toClearableRelationId(baselineRow.client),
            supplier_id: toClearableRelationId(baselineRow.supplier),
            vessel_id: toClearableRelationId(baselineRow.vessel),
            po_text: baselineRow.poNumber || "",
            req_no: baselineRow.reqNo || "",
            pic_new: toClearableRelationId(baselineRow.pic),
            item_id: toClearableRelationId(baselineRow.itemId),
            stock_items_quantity: toClearableRelationId(baselineRow.itemId),
            item: baselineRow.item !== "" && baselineRow.item !== null && baselineRow.item !== undefined
                ? toNumber(baselineRow.item) || 0
                : 0,
            currency_id: toClearableRelationId(baselineRow.currency),
            origin_text: resolveOriginTextForPayload(baselineRow),
            narvi_stock_via_hub1: toStockLocationPayloadId(baselineRow.narviStockViaHub1),
            narvi_stock_via_hub2: toStockLocationPayloadId(baselineRow.narviStockViaHub2),
            ...buildNarviApDestinationSaveFields(baselineRow.narviStockApDestination),
            client_access: Boolean(baselineRow.clientAccess),
            warning: baselineRow.warning || "",
            t_1: baselineRow.t1 || "",
            brand_issue: baselineRow.brandIssue || "",
            remarks: baselineRow.remarks || "",
            internal_remark: baselineRow.internalRemark || "",
            cancel_text: normalizeCancelTextForSave(baselineRow.cancelText),
            weight_kg: toNumber(baselineRow.weightKgs) || 0,
            width_cm: toNumber(baselineRow.widthCm) || 0,
            length_cm: toNumber(baselineRow.lengthCm) || 0,
            height_cm: toNumber(baselineRow.heightCm) || 0,
            volume_dim: baselineRow.dimensions?.[0]?.calculation_method === "volume"
                ? (toNumber(baselineRow.dimensions[0].volume_dim) || 0)
                : 0,
            lwh_text: baselineRow.lwhText || "",
            cw_air_freight_new: toNumber(baselineRow.cwAirfreight) || 0,
            value: normalizeStockValueForSave(baselineRow.value),
            shipment_type: "",
            extra: baselineRow.extra2 || "",
            ...buildNarviDestinationSaveFields(baselineRow.destinationId),
            // No warehouse ops on baseline — candidate already holds only changed ops
            warehouses: undefined,
            shipping_doc: baselineRow.shippingDoc || "",
            export_doc: baselineRow.exportDoc || "",
            export_doc_2: baselineRow.exportDoc2 || "",
            date_on_stock: toClearableDateValue(baselineRow.dateOnStock),
            exp_ready_in_stock: toClearableDateValue(baselineRow.expReadyInStock),
            shipped_date: toClearableDateValue(baselineRow.shippedDate),
            delivered_date: toClearableDateValue(baselineRow.deliveredDate),
            details: baselineRow.details || "",
            dg_un: baselineRow.dgUn || "",
            // Candidate already filtered to new pending only — empty baseline means "send if any"
            attachments: [],
            attachment_to_delete: [],
            // No dimension ops on baseline — candidate already holds only changed ops
            dimensions: undefined,
            vessel_destination: baselineRow.vesselDestination ? String(baselineRow.vesselDestination) : "",
            vessel_eta: toClearableDateValue(baselineRow.vesselEta),
            so_id: buildStockSoIdPayloadValue(baselineRow.soId, shippingOrders),
            si_number: baselineRow.siNumber
                ? String(removeSIPrefix(
                    String(baselineRow.siNumber).startsWith("SI-")
                        ? String(baselineRow.siNumber)
                        : `SI-${baselineRow.siNumber}`
                ))
                : "",
            si_combined: baselineRow.siCombined
                ? (() => {
                    let value = String(baselineRow.siCombined);
                    if (value && !value.startsWith("SIC-") && !value.startsWith("SI-C-") && !value.startsWith("SI-")) {
                        value = `SIC-${value}`;
                    }
                    const cleaned = String(removeSICombinedPrefix(value));
                    return cleaned === "" ? false : cleaned;
                })()
                : false,
            di_no: baselineRow.diNumber
                ? String(removeDIPrefix(
                    String(baselineRow.diNumber).startsWith("DI-")
                        ? String(baselineRow.diNumber)
                        : `DI-${baselineRow.diNumber}`
                ))
                : "",
            vessel_destination_text: baselineRow.vesselDestination || "",
            po_text_array: splitLines(baselineRow.poNumber),
            req_no_array: splitLines(baselineRow.reqNo),
            lwh_text_array: splitLines(baselineRow.lwhText),
        };

        if (baselineRow.stockItemId) {
            baselinePayload.stock_item_id = baselineRow.stockItemId;
        }

        return pickStockUpdateChangedFields(payload, baselinePayload);
    };
    getPayloadRef.current = getPayload;

    const saveRowBeforeStockReportPdf = useMemo(
        () =>
            createSaveRowBeforeStockReportPdf({
                formRowsRef,
                getLinePayload: (row, { isUpdate }) => getPayloadRef.current(row, isUpdate),
            }),
        []
    );

    const generateStockReportManually = useCallback(
        createManualStockReportGenerator({
            formRowsRef,
            setFormRows,
            setStockReportPdfLoadingRowIndex,
            setStockReportPhase,
            stockReportPdfHelpers,
            statusChangeActorName,
            toast,
            shippingOrders,
            saveRowBeforePdf: saveRowBeforeStockReportPdf,
        }),
        [stockReportPdfHelpers, statusChangeActorName, toast, shippingOrders, saveRowBeforeStockReportPdf]
    );

    const openStockReportPreview = (rowIndex) => {
        const row = formRowsRef.current?.[rowIndex] ?? formRows[rowIndex];
        if (!row || row.stockReportLocked) return;
        stockReportSnapshotRef.current = cloneStockFormRow(row);
        setStockReportPreview({ rowIndex });
    };

    // Open the preview once the status change to Stock has been committed to formRows
    useEffect(() => {
        if (pendingStockPreviewIndex == null) return;
        const index = pendingStockPreviewIndex;
        setPendingStockPreviewIndex(null);
        openStockReportPreview(index);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pendingStockPreviewIndex]);

    const cancelStockReportPreview = () => {
        if (stockReportPdfLoadingRowIndex != null) return;
        const snapshot = stockReportSnapshotRef.current;
        const rowIndex = stockReportPreview?.rowIndex;
        if (snapshot && rowIndex != null) {
            setFormRows((prev) => {
                const next = prev.map((row, index) => (index === rowIndex ? snapshot : row));
                formRowsRef.current = next;
                return next;
            });
        }
        stockReportSnapshotRef.current = null;
        setStockReportPreview(null);
    };

    const confirmStockReportPreview = async () => {
        if (!stockReportPreview) return;
        formRowsRef.current = formRows;
        const rowIndex = stockReportPreview.rowIndex;
        const reportRow = formRowsRef.current?.[rowIndex];
        if (hasUnmatchedSearchText()) {
            toast({
                title: "Pick an option from the list",
                description: "A field has text with no matching option (red border). Select an option or clear the field.",
                status: "warning",
                duration: 5000,
                isClosable: true,
            });
            return;
        }
        const missingClientVessel = describeMissingClientVessel(reportRow ? [reportRow] : []);
        if (missingClientVessel.length > 0) {
            setShowClientVesselErrors(true);
            toast({
                title: "Client and Vessel are required",
                description: "Select a client first, then a vessel for that client.",
                status: "warning",
                duration: 5000,
                isClosable: true,
            });
            return;
        }
        const missingStatusIssues = getMissingStatusIssues(reportRow ? [reportRow] : []).map((issue) => ({
            ...issue,
            rowNumber: rowIndex + 1,
        }));
        if (missingStatusIssues.length > 0) {
            setStatusRequirementIssues(missingStatusIssues);
            return;
        }
        const stayOnPage = (formRowsRef.current?.length || formRows.length) > 1;
        const ok = await generateStockReportManually(rowIndex);
        if (ok) {
            stockReportSnapshotRef.current = null;
            setStockReportPreview(null);
            setFormRows((prev) => {
                const next = prev.map((row, index) =>
                    index === rowIndex ? { ...row, stockReportLocked: true } : row
                );
                formRowsRef.current = next;
                return next;
            });
            if (!stayOnPage) {
                setAddStockHasDataFlag(false);
                history.push("/admin/stock-list/stocks");
            }
        }
    };

    // Save despite missing status fields: record what was missing + the reason in Warning, then save
    const handleSaveAnywayWithReason = (reason) => {
        const issues = statusRequirementIssues;
        const currentRows =
            Array.isArray(formRowsRef.current) && formRowsRef.current.length > 0
                ? formRowsRef.current
                : formRows;
        const nextRows = currentRows.map((row, index) => {
            const issue = issues.find((item) => item.rowNumber === index + 1);
            if (!issue) return row;
            const note = `${STATUS_WAIVER_NOTE_PREFIX} ${issue.missing.join(", ")} — ${reason}`;
            return {
                ...row,
                warning: mergeStatusWaiverNote(row.warning, note, row.statusWaiverNote),
                statusWaiverNote: note,
                statusWaived: issue.status,
            };
        });
        formRowsRef.current = nextRows;
        setFormRows(nextRows);
        setStatusRequirementIssues([]);
        setStatusIssuesFromSave(false);
        handleSaveStockItem({ skipStatusCheck: true });
    };

    // Manual "Save as draft": no API call and no validation
    const handleSaveAsDraft = () => {
        const rows =
            Array.isArray(formRowsRef.current) && formRowsRef.current.length > 0
                ? formRowsRef.current
                : formRows;
        saveManualDraft({
            module: "stock",
            mode: getStockDraftMode(rows),
            draftKey:
                resumedDraft?.source === "manual"
                    ? resumedDraft.key
                    : makeDraftKey("stock", "manual", draftSessionKeyRef.current),
            label: buildStockDraftLabel(rows),
            formState: buildStockFormState({
                rows,
                selectedItems: selectedItems.length > 0 ? selectedItems : selectedItemsFromState,
                isBulkEdit,
                sourcePage,
            }),
        });
    };

    const handleSaveStockItem = async (options) => {
        const skipStatusCheck = options?.skipStatusCheck === true;
        try {
            const rowsForSave =
                Array.isArray(formRowsRef.current) && formRowsRef.current.length > 0
                    ? formRowsRef.current
                    : formRows;

            if (rowsForSave.length === 0) {
                throw new Error("No data to save");
            }

            if (hasUnmatchedSearchText()) {
                toast({
                    title: "Pick an option from the list",
                    description: "A field has text with no matching option (red border). Select an option or clear the field.",
                    status: "warning",
                    duration: 6000,
                    isClosable: true,
                });
                return;
            }

            const missingClientVessel = describeMissingClientVessel(rowsForSave);
            if (missingClientVessel.length > 0) {
                setShowClientVesselErrors(true);
                toast({
                    title: "Client and Vessel are required",
                    description: missingClientVessel.join(". "),
                    status: "warning",
                    duration: 6000,
                    isClosable: true,
                });
                return;
            }

            const missingStatusIssues = skipStatusCheck
                ? []
                : getMissingStatusIssues(rowsForSave, { requireStockReport: true });
            if (missingStatusIssues.length > 0) {
                setStatusIssuesFromSave(true);
                setStatusRequirementIssues(missingStatusIssues);
                return;
            }

            const hasExistingStockId = (row) =>
                row?.stockId != null && row.stockId !== false && String(row.stockId).trim() !== "";
            const hasExistingStockItemId = (row) =>
                row?.stockItemId != null &&
                row.stockItemId !== false &&
                String(row.stockItemId).trim() !== "";
            // Already persisted by status-change PDF create — never create again
            const isAlreadyCreated = (row) => hasExistingStockId(row) || hasExistingStockItemId(row);

            const rowsToUpdate = rowsForSave.filter(hasExistingStockId);
            const rowsToCreate = rowsForSave.filter((row) => !isAlreadyCreated(row));
            const orphanCreatedRows = rowsForSave.filter(
                (row) => !hasExistingStockId(row) && hasExistingStockItemId(row)
            );

            if (orphanCreatedRows.length > 0 && rowsToUpdate.length === 0 && rowsToCreate.length === 0) {
                throw new Error(
                    "Stock item was already created but is missing its internal id. Refresh the page and edit the record to save changes."
                );
            }

            if (rowsToUpdate.length === 0 && rowsToCreate.length === 0) {
                throw new Error("No data to save");
            }

            const draftContext = {
                selectedItems: selectedItems.length > 0 ? selectedItems : selectedItemsFromState,
                isBulkEdit,
                sourcePage,
            };
            const isListEditMode = isBulkEdit || isEditFromList || Boolean(id);
            const navigateAfterFullSuccess = () => {
                if (isEditFromList) {
                    navigateBackFromEdit();
                    return;
                }
                if (isListEditMode) {
                    history.push("/admin/stock-list/main-db");
                    return;
                }
                setAddStockHasDataFlag(false);
                history.push("/admin/stock-list/stocks");
            };

            let updateHadErrors = false;
            let createHadErrors = false;
            let failedUpdateRows = [];
            let failedCreateRows = [];

            if (rowsToUpdate.length > 0) {
                const lines = rowsToUpdate.map((row) => getPayload(row, true));
                const payload = { lines };
                const updateTargetId = id || rowsToUpdate[0].stockId;
                const result = await saveWithDraft({
                    module: "stock",
                    mode: "update",
                    recordId: rowsToUpdate.length === 1 ? rowsToUpdate[0].stockId : undefined,
                    sessionKey: draftSessionKeyRef.current,
                    label: buildStockDraftLabel(rowsToUpdate),
                    // a thrown update stops the save, so keep the not-yet-created rows too
                    formState: buildStockFormState({ ...draftContext, rows: rowsForSave }),
                    // with unsent create rows a Retry would drop them, so offer Resume only
                    requests:
                        rowsToCreate.length > 0
                            ? []
                            : [{ api: "updateStockItemApi", args: [updateTargetId, payload] }],
                    call: () => updateStockItemApi(updateTargetId, payload),
                    isFailure: isStockSaveFailure,
                    failedFormState: buildFailedStockFormState({
                        ...draftContext,
                        rows: rowsToUpdate,
                        unsentRows: rowsToCreate,
                    }),
                    ...resolveStockDraftSource(resumedDraft, "update"),
                });
                const resultData = getStockBulkSaveResultData(result);

                if (resultData?.status === "success") {
                    showStockBulkSaveToasts(resultData, toast, {
                        fallbackSummary: `${lines.length} stock item(s) updated successfully`,
                    });
                    if (hasStockBulkSaveErrors(resultData)) {
                        updateHadErrors = true;
                        failedUpdateRows = filterRowsWithBulkSaveFailures(rowsToUpdate, resultData);
                        const sourceItems = selectedItems.length > 0 ? selectedItems : selectedItemsFromState;
                        const failedItems = filterItemsWithBulkSaveFailures(sourceItems, resultData);
                        if (failedItems.length > 0) {
                            setSelectedItems(failedItems);
                        }
                    }
                } else {
                    throw new Error(resultData?.message || result?.message || "Failed to update stock items");
                }
            }

            if (rowsToCreate.length > 0) {
                try {
                    const lines = rowsToCreate.map((row) => getPayload(row));
                    const payload = { lines };
                    const createRequests = [{ api: "createStockItemApi", args: [payload] }];
                    const result = await saveWithDraft({
                        module: "stock",
                        mode: "create",
                        sessionKey: draftSessionKeyRef.current,
                        label: buildStockDraftLabel(rowsToCreate),
                        formState: buildStockFormState({ ...draftContext, rows: rowsToCreate }),
                        requests: createRequests,
                        call: async () => {
                            const response = await createStockItemApi(payload);
                            narrowCreateRequestsToFailedLines(createRequests, response);
                            return response;
                        },
                        isFailure: isStockSaveFailure,
                        failedFormState: buildFailedStockFormState({
                            ...draftContext,
                            rows: rowsToCreate,
                            getRowId: () => null,
                        }),
                        ...resolveStockDraftSource(resumedDraft, "create"),
                    });

                    if (result && result.result) {
                        const resultData = result.result;

                        if (resultData.status === "success") {
                            showStockBulkSaveToasts(resultData, toast, {
                                fallbackSummary: `${lines.length} stock item(s) created successfully`,
                            });
                            if (hasStockBulkSaveErrors(resultData)) {
                                createHadErrors = true;
                                failedCreateRows = filterRowsWithBulkSaveFailures(rowsToCreate, resultData, {
                                    getRowId: () => null,
                                });
                            }
                        } else {
                            createHadErrors = true;
                            failedCreateRows = rowsToCreate;
                            throw new Error(resultData.message || result?.message || "Failed to create stock items");
                        }
                    } else {
                        createHadErrors = true;
                        failedCreateRows = rowsToCreate;
                        throw new Error(result?.result?.message || result?.message || "Failed to create stock items");
                    }
                } catch (createError) {
                    createHadErrors = true;
                    if (failedCreateRows.length === 0) {
                        failedCreateRows = rowsToCreate;
                    }
                    if (rowsToUpdate.length === 0) {
                        throw createError;
                    }
                    toast({
                        title: "Error",
                        description: createError.message || "Failed to create stock items",
                        status: "error",
                        duration: 5000,
                        isClosable: true,
                    });
                }
            }

            if (!updateHadErrors && !createHadErrors) {
                navigateAfterFullSuccess();
            } else {
                const remainingRows = [...failedUpdateRows, ...failedCreateRows];
                if (remainingRows.length > 0) {
                    setFormRows(remainingRows);
                }
            }
        } catch (error) {
            toast({
                title: "Error",
                description: error.message || "Failed to save stock item",
                status: "error",
                duration: 5000,
                isClosable: true,
            });
        }
    };


    if (isLoading) {
        return (
            <Box pt={{ base: "130px", md: "80px", xl: "80px" }} p="6">
                <Flex justify="center" align="center" h="200px">
                    <VStack spacing="4">
                        <Spinner size="xl" color="#1c4a95" />
                        <Text>Loading stock item...</Text>
                    </VStack>
                </Flex>
            </Box>
        );
    }

    const stockEditName = !isEditing
        ? ""
        : isBulkEdit || formRows.length > 1
            ? `${formRows.length} stock items`
            : (formRows[0]?.stockItemId || "Stock item");

    return (
        <Box
            pt={{ base: "130px", md: "80px", xl: "80px" }}
            overflow="hidden"
            position="relative"
            zIndex="122222"
            bg={isEditing ? editModeBg : undefined}
            border={isEditing ? `3px solid ${editModeBorderColor}` : undefined}
        >
            {isEditing && <EditModeNotice entity="stock item" name={stockEditName} />}
            {/* Header */}
            <Flex
                bg={isEditing ? editModeBg : cardBg}
                px={{ base: "4", md: "6" }}
                py="3"
                align="center"
                gap="3"
                borderBottom="1px"
                borderColor={borderColor}
                display="grid"
                gridTemplateColumns={{ base: "1fr", md: "1fr auto 1fr" }}
            >
                <HStack spacing="4">
                    {isEditFromList && (
                        <IconButton
                            icon={<Icon as={MdChevronLeft} />}
                            size="sm"
                            variant="ghost"
                            aria-label="Back"
                            onClick={navigateBackFromEdit}
                        />
                    )}
                    <Text fontSize={{ base: "sm", md: "md" }} fontWeight="bold" color={textColor}>
                        {isBulkEdit
                            ? `Bulk Edit Stock Items (${selectedItems.length || formRows.length})`
                            : isEditing
                                ? isEditFromList
                                    ? `Edit Stock Item${formRows.length > 1 ? `s (${formRows.length})` : ""}`
                                    : "Edit Stock Item"
                                : "Create New Stock Item"}
                    </Text>
                </HStack>

                <HStack spacing="2" justifySelf="center">
                    <Button
                        size="sm"
                        leftIcon={<Icon as={MdTableChart} />}
                        onClick={() => handleFormLayoutChange("table")}
                        colorScheme={formLayout === "table" ? "blue" : "gray"}
                        variant={formLayout === "table" ? "solid" : "outline"}
                        aria-pressed={formLayout === "table"}
                    >
                        Table view
                    </Button>
                    <Button
                        size="sm"
                        leftIcon={<Icon as={MdViewList} />}
                        onClick={() => handleFormLayoutChange("list")}
                        colorScheme={formLayout === "list" ? "blue" : "gray"}
                        variant={formLayout === "list" ? "solid" : "outline"}
                        aria-pressed={formLayout === "list"}
                    >
                        Form view
                    </Button>
                </HStack>

                <HStack spacing="3" flexWrap="wrap" justify="flex-end">
                    <Button
                        leftIcon={<Icon as={MdAdd} />}
                        colorScheme="blue"
                        size="sm"
                        onClick={handleAddRow}
                    >
                        Add Row
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleDiscard}
                    >
                        Discard
                    </Button>
                    <SaveAsDraftButton onClick={handleSaveAsDraft} isDisabled={updateLoading} />
                    <Button
                        leftIcon={<Icon as={MdSave} />}
                        colorScheme={isEditing || isBulkEdit || isEditFromList ? "green" : "blue"}
                        size="sm"
                        onClick={handleSaveStockItem}
                        isLoading={updateLoading}
                        loadingText={isEditing || isBulkEdit || isEditFromList ? "Updating..." : "Creating..."}
                    >
                        {isBulkEdit || isEditFromList
                            ? `Update All (${formRows.length} items)`
                            : isEditing
                                ? "Update Stock Item"
                                : `Save ${formRows.length} Item(s)`}
                    </Button>
                </HStack>
            </Flex>

            {/* Main Content Area - Horizontal Table Form / stacked list form */}
            <Box
                bg={formLayout === "list" ? "transparent" : (isEditing ? editModeBg : cardBg)}
                p={{ base: "4", md: "6" }}
                overflowX={formLayout === "table" ? "auto" : "hidden"}
            >
                {/* Make table body scrollable with frozen header (Excel-style) */}
                <Card
                    w="100%"
                    p="0"
                    overflow={formLayout === "table" ? "hidden" : "visible"}
                    bg={formLayout === "list" ? "transparent" : undefined}
                    boxShadow={formLayout === "list" ? "none" : undefined}
                >
                    <Box
                        maxH="70vh"
                        overflowY="auto"
                        overflowX={formLayout === "table" ? "auto" : "hidden"}
                        px={formLayout === "list" ? { base: "1", md: "2" } : undefined}
                        py={formLayout === "list" ? "1" : undefined}
                    >
                        <Table
                            variant={formLayout === "table" ? "striped" : "simple"}
                            size="sm"
                            colorScheme="gray"
                            minW={formLayout === "table" ? "5000px" : "100%"}
                            sx={formLayout === "list" ? stockFormListSx : undefined}
                        >
                            <Thead position="sticky" top={0} zIndex={444}>
                                <Tr>
                                    {STOCK_FORM_SORT_COLUMNS.filter((column) => !column.editOnly || isEditing).map((column) => (
                                        <StockFormSortableHeader
                                            key={column.sortKey}
                                            column={column}
                                            sort={sort}
                                            onSort={handleColumnSort}
                                            thStyle={{
                                                bg: tableHeaderBg,
                                                color: "white",
                                                borderRight: "1px",
                                                borderColor: tableHeaderBorderColor,
                                                px: "8px",
                                                py: "12px",
                                                fontSize: "11px",
                                                fontWeight: "600",
                                                textTransform: isStockT1Heading(column.label) ? "none" : "uppercase",
                                            }}
                                        />
                                    ))}
                                    <Th bg={tableHeaderBg} color="white" borderRight="1px" borderColor={tableHeaderBorderColor} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Actions</Th>
                                    <Th bg={tableHeaderBg} color="white" minW="200px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase" textAlign="center">Stock Report</Th>
                                </Tr>
                            </Thead>
                            <Tbody>
                                {formRows.map((row, rowIndex) => (
                                    <Tr key={row.id}>
                                        {formLayout === "list" && (
                                            <Td>
                                                <Flex
                                                    w="100%"
                                                    align="center"
                                                    justify="space-between"
                                                    gap="3"
                                                    flexWrap="wrap"
                                                >
                                                    <Text fontSize="sm" fontWeight="700" color={textColor}>
                                                        {`Item ${rowIndex + 1}${formRows.length > 1 ? ` of ${formRows.length}` : ""}`}
                                                        {row.stockItemId ? ` · ${row.stockItemId}` : ""}
                                                    </Text>
                                                    <HStack spacing="2">
                                                        <IconButton
                                                            icon={<Icon as={MdContentCopy} />}
                                                            size="sm"
                                                            colorScheme="green"
                                                            variant="ghost"
                                                            onClick={() => handleCopyRow(rowIndex)}
                                                            aria-label="Copy row"
                                                            title="Copy/Repeat row"
                                                        />
                                                        <IconButton
                                                            icon={<Icon as={MdDelete} />}
                                                            size="sm"
                                                            colorScheme="red"
                                                            variant="ghost"
                                                            onClick={() => handleDeleteRow(rowIndex)}
                                                            aria-label="Delete row"
                                                            title="Delete row"
                                                            isDisabled={formRows.length === 1}
                                                        />
                                                    </HStack>
                                                </Flex>
                                            </Td>
                                        )}
                                        {isEditing && (
                                            <Td {...cellProps}>
                                                <Input
                                                    value={row.stockItemId || ""}
                                                    isReadOnly
                                                    size="sm"
                                                    w="auto"
                                                    htmlSize={getAutoHtmlSize(row.stockItemId, "", { min: 12, max: 40 })}
                                                    bg={useColorModeValue("gray.100", "gray.700")}
                                                    color={inputText}
                                                    title={row.stockItemId ? String(row.stockItemId) : undefined}
                                                />
                                            </Td>
                                        )}
                                        <Td {...cellProps} overflow="visible" position="relative" zIndex={1}>
                                            {assignCell(rowIndex, "client",
                                                <SearchableSelect
                                                    value={row.client}
                                                    onChange={(value) => handleInputChange(rowIndex, "client", value)}
                                                    options={getClientOptionsForValue(row.client)}
                                                    placeholder="Select Client *"
                                                    displayKey="name"
                                                    valueKey="id"
                                                    formatOption={(option) => option.name || `Client ${option.id}`}
                                                    isLoading={isLoadingClients}
                                                    onSearchChange={handleClientSearchChange}
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={showClientVesselErrors && isBlankStockRelation(row.client) ? "red.400" : borderColor}
                                                    autoWidth
                                                    autoWidthMin={18}
                                                    autoWidthMax={50}
                                                    title="Required"
                                                />
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible" position="relative" zIndex={1}>
                                            {assignCell(rowIndex, "vessel",
                                                <Tooltip
                                                    label="Select a client first. Vessel depends on the client."
                                                    isDisabled={!isBlankStockRelation(row.client)}
                                                    hasArrow
                                                    placement="top"
                                                    openDelay={200}
                                                    zIndex={1300000}
                                                >
                                                    <Box w="100%">
                                                        <SearchableSelect
                                                            value={row.vessel}
                                                            onChange={(value) => handleInputChange(rowIndex, "vessel", value)}
                                                            options={isBlankStockRelation(row.client) ? [] : getVesselOptionsForClient(row.client, row.vessel)}
                                                            placeholder={isBlankStockRelation(row.client) ? "Select client first" : "Select Vessel *"}
                                                            displayKey="name"
                                                            valueKey="id"
                                                            formatOption={(option) => option.name || String(option.id ?? "")}
                                                            isDisabled={isBlankStockRelation(row.client)}
                                                            isLoading={isBlankStockRelation(row.client) ? false : isVesselListLoading(row.client)}
                                                            onSearchChange={(q) => handleVesselSearchChange(row.client, q)}
                                                            bg={isBlankStockRelation(row.client) ? readOnlyWeightBg : inputBg}
                                                            color={inputText}
                                                            borderColor={showClientVesselErrors && isBlankStockRelation(row.vessel) ? "red.400" : borderColor}
                                                            autoWidth
                                                            autoWidthMin={18}
                                                            autoWidthMax={50}
                                                            title={isBlankStockRelation(row.client) ? "Select a client first" : "Required. Vessels are listed for the selected client."}
                                                        />
                                                    </Box>
                                                </Tooltip>
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible" position="relative" zIndex={1}>
                                            {assignCell(rowIndex, "pic",
                                                <SearchableSelect
                                                    value={row.pic ? String(row.pic) : null}
                                                    onChange={(value) => {
                                                        handleInputChange(rowIndex, "pic", value ? String(value) : null);
                                                    }}
                                                    options={pics}
                                                    placeholder="Select PIC"
                                                    displayKey="name"
                                                    valueKey="id"
                                                    formatOption={(option) => option.name || `PIC ${option.id}`}
                                                    isLoading={false}
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    size="sm"
                                                    autoWidth
                                                    autoWidthMin={16}
                                                    autoWidthMax={40}
                                                />
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible" position="relative" zIndex={1}>
                                            {assignCell(rowIndex, "supplier",
                                                <SearchableSelect
                                                    value={row.supplier}
                                                    onChange={(value) => handleInputChange(rowIndex, "supplier", value)}
                                                    options={getSupplierOptionsForValue(row.supplier)}
                                                    placeholder="Select Supplier"
                                                    displayKey="name"
                                                    valueKey="id"
                                                    formatOption={(option) => option.name || `Supplier ${option.id}`}
                                                    isLoading={isLoadingSuppliers}
                                                    onSearchChange={handleSupplierSearchChange}
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    autoWidth
                                                    autoWidthMin={18}
                                                    autoWidthMax={55}
                                                />
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible">
                                            {assignCell(rowIndex, "reqNo",
                                                <Textarea
                                                    value={row.reqNo || ""}
                                                    onChange={(e) => handleInputChange(rowIndex, "reqNo", e.target.value)}
                                                    placeholder="Enter Req No(s) - one per line"
                                                    size="sm"
                                                    rows={3}
                                                    w="auto"
                                                    minW="24ch"
                                                    maxW="90ch"
                                                    cols={getAutoCols(row.reqNo, "Enter Req No(s) - one per line", { min: 24, max: 90 })}
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    title={row.reqNo ? String(row.reqNo) : undefined}
                                                    />
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible">
                                            {assignCell(rowIndex, "poNumber",
                                                <Textarea
                                                    value={row.poNumber || ""}
                                                    onChange={(e) => handleInputChange(rowIndex, "poNumber", e.target.value)}
                                                    placeholder="Enter PO Number(s) - one per line"
                                                    size="sm"
                                                    rows={3}
                                                    w="auto"
                                                    minW="24ch"
                                                    maxW="90ch"
                                                    cols={getAutoCols(row.poNumber, "Enter PO Number(s) - one per line", { min: 24, max: 90 })}
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    title={row.poNumber ? String(row.poNumber) : undefined}
                                                    />
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible">
                                            {assignCell(rowIndex, "expReadyInStock",
                                                <DateField
                                                    value={row.expReadyInStock || ""}
                                                    onChange={(e) => handleInputChange(rowIndex, "expReadyInStock", e.target.value)}
                                                    size="sm"
                                                    w="auto"
                                                    htmlSize={getAutoHtmlSize(row.expReadyInStock, "", { min: 12, max: 12 })}
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    title={row.expReadyInStock ? String(row.expReadyInStock) : undefined}
                                                    />
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible">
                                                <Button
                                                    size="sm"
                                                    leftIcon={<Icon as={MdAdd} />}
                                                    onClick={() => {
                                                        setWarehouseModalRowIndex(rowIndex);
                                                        onWarehousesModalOpen();
                                                    }}
                                                    colorScheme="blue"
                                                    variant="outline"
                                                    title={row.warehouseId ? String(row.warehouseId) : undefined}
                                                >
                                                    Warehouses ({row.warehouses?.length || 0})
                                                </Button>
                                        </Td>
                                        <Td {...cellProps} overflow="visible">
                                            {assignCell(rowIndex, "dateOnStock",
                                                <DateField
                                                    value={row.dateOnStock || ""}
                                                    max={getLocalTodayIso()}
                                                    onChange={(e) => handleInputChange(rowIndex, "dateOnStock", e.target.value)}
                                                    size="sm"
                                                    w="auto"
                                                    htmlSize={getAutoHtmlSize(row.dateOnStock, "", { min: 12, max: 12 })}
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    title={row.dateOnStock ? String(row.dateOnStock) : undefined}
                                                    />
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible">
                                            {assignCell(rowIndex, "shippedDate",
                                                <DateField
                                                    value={row.shippedDate || ""}
                                                    onChange={(e) => handleInputChange(rowIndex, "shippedDate", e.target.value)}
                                                    size="sm"
                                                    w="auto"
                                                    htmlSize={getAutoHtmlSize(row.shippedDate, "", { min: 12, max: 12 })}
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    title={row.shippedDate ? String(row.shippedDate) : undefined}
                                                    />
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible">
                                            {assignCell(rowIndex, "deliveredDate",
                                                <DateField
                                                    value={row.deliveredDate || ""}
                                                    onChange={(e) => handleInputChange(rowIndex, "deliveredDate", e.target.value)}
                                                    size="sm"
                                                    w="auto"
                                                    htmlSize={getAutoHtmlSize(row.deliveredDate, "", { min: 12, max: 12 })}
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    title={row.deliveredDate ? String(row.deliveredDate) : undefined}
                                                    />
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible">
                                            {assignCell(rowIndex, "item",
                                                <NumberInput
                                                    value={row.item || ""}
                                                    onChange={(value) => handleInputChange(rowIndex, "item", value)}
                                                    min={0}
                                                    precision={0}
                                                    size="sm"
                                                    minW="200px"
                                                    w="100%"
                                                >
                                                    <NumberInputField bg={inputBg} color={inputText} borderColor={borderColor} />
                                                </NumberInput>
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible">
                                            {assignCell(rowIndex, "weightKgs",
                                                <NumberInput
                                                    value={row.weightKgs}
                                                    isReadOnly={sumDimensionsWeightKg(row.dimensions) > 0}
                                                    onChange={(value) => handleInputChange(rowIndex, "weightKgs", value)}
                                                    min={0}
                                                    precision={2}
                                                    size="sm"
                                                    minW="200px"
                                                    w="100%"
                                                >
                                                    <NumberInputField bg={inputBg} color={inputText} borderColor={borderColor} />
                                                </NumberInput>
                                            )}
                                        </Td>
                                        <Td {...cellProps}>
                                            <HStack spacing={2}>
                                                <Button
                                                    size="sm"
                                                    leftIcon={<Icon as={MdAdd} />}
                                                    onClick={() => {
                                                        setCurrentRowIndexForDimensions(rowIndex);
                                                        setDimensionsList(row.dimensions || []);
                                                        onDimensionsModalOpen();
                                                    }}
                                                    colorScheme="blue"
                                                    variant="outline"
                                                >
                                                    Dimensions ({row.dimensions?.length || 0})
                                                </Button>
                                            </HStack>
                                        </Td>
                                        <Td {...cellProps} overflow="visible">
                                            {assignCell(rowIndex, "lwhText",
                                                <Textarea
                                                    value={row.lwhText}
                                                    onChange={(e) => handleInputChange(rowIndex, "lwhText", e.target.value)}
                                                    placeholder="LWH Text (one set per line)"
                                                    size="sm"
                                                    rows={3}
                                                    w="auto"
                                                    minW="24ch"
                                                    maxW="90ch"
                                                    cols={getAutoCols(row.lwhText, "LWH Text (one set per line)", { min: 24, max: 90 })}
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    title={row.lwhText ? String(row.lwhText) : undefined}
                                                    />
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible">
                                            {assignCell(rowIndex, "t1",
                                                <Select
                                                    value={isStockT1Marked(row.t1) ? "x" : ""}
                                                    onChange={(e) => handleInputChange(rowIndex, "t1", e.target.value)}
                                                    size="sm"
                                                    minW="90px"
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                >
                                                    <option value="">Select</option>
                                                    <option value="x">{STOCK_T1_MARK}</option>
                                                </Select>
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible">
                                            {assignCell(rowIndex, "brandIssue",
                                                <Select
                                                    value={isStockT1Marked(row.brandIssue) ? "x" : ""}
                                                    onChange={(e) => handleInputChange(rowIndex, "brandIssue", e.target.value)}
                                                    size="sm"
                                                    minW="90px"
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                >
                                                    <option value="">Select</option>
                                                    <option value="x">{STOCK_T1_MARK}</option>
                                                </Select>
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible">
                                            {assignCell(rowIndex, "dgUn",
                                                <Textarea
                                                    value={row.dgUn || ""}
                                                    onChange={(e) => handleInputChange(rowIndex, "dgUn", e.target.value)}
                                                    placeholder="Enter DG/UN Number"
                                                    size="sm"
                                                    rows={3}
                                                    w="auto"
                                                    minW="24ch"
                                                    maxW="60ch"
                                                    cols={getAutoCols(row.dgUn, "Enter DG/UN Number", { min: 24, max: 60 })}
                                                    resize="vertical"
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    title={row.dgUn ? String(row.dgUn) : undefined}
                                                    />
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible">
                                            {assignCell(rowIndex, "value",
                                                <StockValueInput
                                                    value={row.value}
                                                    onChange={(value) => handleInputChange(rowIndex, "value", value)}
                                                    minW="200px"
                                                    w="100%"
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                />
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible" position="relative" zIndex={1}>
                                            {assignCell(rowIndex, "currency",
                                                <SearchableSelect
                                                    value={row.currency}
                                                    onChange={(value) => handleInputChange(rowIndex, "currency", value)}
                                                    options={currencies}
                                                    placeholder="Select Currency"
                                                    displayKey="name"
                                                    valueKey="id"
                                                    formatOption={(option) => {
                                                        const code = option.name || option.code || option.symbol || "";
                                                        const fullName = option.full_name || option.description || "";
                                                        return [code, fullName].filter(Boolean).join(" - ") || `Currency ${option.id}`;
                                                    }}
                                                    isLoading={false}
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    autoWidth
                                                    autoWidthMin={16}
                                                    autoWidthMax={55}
                                                />
                                            )}
                                        </Td>
                                        <Td {...cellProps} position="relative" overflow="visible">
                                            {assignCell(rowIndex, ["originId", "origin_text"],
                                                <StockOriginCountrySelect
                                                    value={row.origin_text || ""}
                                                    selectedId={row.originId}
                                                    onChange={(name, option) => {
                                                        const text = normalizeStockOriginHubText(name || "");
                                                        const match =
                                                            (option?.id != null && !String(option.id).startsWith("legacy-")
                                                                ? option
                                                                : null) ||
                                                            originTextOptions.find(
                                                                (o) =>
                                                                    normalizeStockOriginHubText(o.name || "") === text
                                                            );
                                                        const nextId =
                                                            match?.id != null && !String(match.id).startsWith("legacy-")
                                                                ? match.id
                                                                : null;
                                                        if (nextId != null) pinOption("origin", match);
                                                        // Single state update so origin_text is not lost to a stale overwrite
                                                        setFormRows((prev) => {
                                                            const next = [...prev];
                                                            const current = next[rowIndex] || {};
                                                            next[rowIndex] = withUnlockedStockReport(current, {
                                                                origin_text: text,
                                                                originId: nextId,
                                                            });
                                                            return next;
                                                        });
                                                    }}
                                                    options={getOptionsForValue(
                                                        "origin",
                                                        mergeStockIdNameOptions(
                                                            originTextOptions,
                                                            row.originId,
                                                            row.origin_text
                                                        ),
                                                        row.originId
                                                    )}
                                                    onSearchChange={setQOriginText}
                                                    isLoading={isLoadingDestinationOptions}
                                                    placeholder="Select or type origin..."
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    autoWidth
                                                    autoWidthMin={18}
                                                    autoWidthMax={50}
                                                />
                                            )}
                                        </Td>
                                        <Td {...cellProps} position="relative" overflow="visible">
                                            {assignCell(rowIndex, ["narviStockViaHub1", "narviStockViaHub1Name"],
                                                <StockIdNameSearchableSelect
                                                    value={row.narviStockViaHub1}
                                                    selectedName={row.narviStockViaHub1Name}
                                                    onChange={(id, name) => {
                                                        if (id != null && name) {
                                                            pinOption("viaHub1", { id, name });
                                                        }
                                                        setFormRows((prev) => {
                                                            const next = [...prev];
                                                            next[rowIndex] = withUnlockedStockReport(next[rowIndex], {
                                                                narviStockViaHub1: id,
                                                                narviStockViaHub1Name: name || "",
                                                            });
                                                            return next;
                                                        });
                                                    }}
                                                    onSearchChange={setQViaHub1}
                                                    options={getOptionsForValue(
                                                        "viaHub1",
                                                        mergeStockIdNameOptions(
                                                            viaHub1Options,
                                                            row.narviStockViaHub1,
                                                            row.narviStockViaHub1Name
                                                        ),
                                                        row.narviStockViaHub1
                                                    )}
                                                    placeholder="Select Via HUB 1..."
                                                    isLoading={isLoadingHubs}
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    autoWidth
                                                    autoWidthMin={18}
                                                    autoWidthMax={50}
                                                />
                                            )}
                                        </Td>
                                        <Td {...cellProps} position="relative" overflow="visible">
                                            {assignCell(rowIndex, ["narviStockViaHub2", "narviStockViaHub2Name"],
                                                <StockIdNameSearchableSelect
                                                    value={row.narviStockViaHub2}
                                                    selectedName={row.narviStockViaHub2Name}
                                                    onChange={(id, name) => {
                                                        if (id != null && name) {
                                                            pinOption("viaHub2", { id, name });
                                                        }
                                                        setFormRows((prev) => {
                                                            const next = [...prev];
                                                            next[rowIndex] = withUnlockedStockReport(next[rowIndex], {
                                                                narviStockViaHub2: id,
                                                                narviStockViaHub2Name: name || "",
                                                            });
                                                            return next;
                                                        });
                                                    }}
                                                    onSearchChange={setQViaHub2}
                                                    options={getOptionsForValue(
                                                        "viaHub2",
                                                        mergeStockIdNameOptions(
                                                            viaHub2Options,
                                                            row.narviStockViaHub2,
                                                            row.narviStockViaHub2Name
                                                        ),
                                                        row.narviStockViaHub2
                                                    )}
                                                    placeholder="Select Via HUB 2..."
                                                    isLoading={isLoadingHubs}
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    autoWidth
                                                    autoWidthMin={18}
                                                    autoWidthMax={50}
                                                />
                                            )}
                                        </Td>
                                        <Td {...cellProps} position="relative" overflow="visible" zIndex={1}>
                                            {assignCell(rowIndex, ["narviStockApDestination", "narviStockApDestinationName"],
                                                <StockIdNameSearchableSelect
                                                    value={row.narviStockApDestination}
                                                    selectedName={row.narviStockApDestinationName}
                                                    onChange={(id, name) => {
                                                        if (id != null && name) {
                                                            pinOption("apDestination", { id, name });
                                                        }
                                                        setFormRows((prev) => {
                                                            const next = [...prev];
                                                            next[rowIndex] = withUnlockedStockReport(next[rowIndex], {
                                                                narviStockApDestination: id,
                                                                narviStockApDestinationName: name || "",
                                                            });
                                                            return next;
                                                        });
                                                    }}
                                                    onSearchChange={setQNarviApDestination}
                                                    options={getOptionsForValue(
                                                        "apDestination",
                                                        mergeStockIdNameOptions(
                                                            narviApDestinationOptions,
                                                            row.narviStockApDestination,
                                                            row.narviStockApDestinationName
                                                        ),
                                                        row.narviStockApDestination
                                                    )}
                                                    placeholder="Select AP destination..."
                                                    isLoading={isLoadingHubs}
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    autoWidth
                                                    autoWidthMin={18}
                                                    autoWidthMax={50}
                                                />
                                            )}
                                        </Td>
                                        <Td {...cellProps} position="relative" overflow="visible" zIndex={1}>
                                            {assignCell(rowIndex, ["destinationId", "destinationName"],
                                                <StockIdNameSearchableSelect
                                                    value={row.destinationId}
                                                    selectedName={row.destinationName}
                                                    onChange={(id, name) => {
                                                        if (id != null && name) {
                                                            pinOption("destination", { id, name });
                                                        }
                                                        setFormRows((prev) => {
                                                            const next = [...prev];
                                                            next[rowIndex] = withUnlockedStockReport(next[rowIndex], {
                                                                destinationId: id,
                                                                destinationName: name || "",
                                                            });
                                                            return next;
                                                        });
                                                    }}
                                                    onSearchChange={setQDestination}
                                                    options={getOptionsForValue(
                                                        "destination",
                                                        mergeStockIdNameOptions(
                                                            destinationOptions,
                                                            row.destinationId,
                                                            row.destinationName
                                                        ),
                                                        row.destinationId
                                                    )}
                                                    placeholder="Select destination..."
                                                    isLoading={isLoadingDestinationOptions}
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    autoWidth
                                                    autoWidthMin={18}
                                                    autoWidthMax={50}
                                                />
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible">
                                            {assignCell(rowIndex, "shippingDoc",
                                                <Textarea
                                                    value={row.shippingDoc || ""}
                                                    onChange={(e) => handleInputChange(rowIndex, "shippingDoc", e.target.value)}
                                                    placeholder="Enter Shipping Docs"
                                                    size="sm"
                                                    rows={3}
                                                    w="auto"
                                                    minW="24ch"
                                                    maxW="90ch"
                                                    cols={getAutoCols(row.shippingDoc, "Enter Shipping Docs", { min: 24, max: 90 })}
                                                    resize="vertical"
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    title={row.shippingDoc ? String(row.shippingDoc) : undefined}
                                                    />
                                            )}
                                        </Td>
                                        <Td {...cellProps} position="relative" overflow="visible">
                                            {assignCell(rowIndex, "exportDoc",
                                                <Textarea
                                                    value={row.exportDoc || ""}
                                                    onChange={(e) => handleInputChange(rowIndex, "exportDoc", e.target.value)}
                                                    placeholder="Enter Export docs"
                                                    size="sm"
                                                    rows={3}
                                                    w="auto"
                                                    minW="24ch"
                                                    maxW="90ch"
                                                    cols={getAutoCols(row.exportDoc, "Enter Export docs", { min: 24, max: 90 })}
                                                    resize="vertical"
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    flex="0 0 auto"
                                                    title={row.exportDoc ? String(row.exportDoc) : undefined}
                                                />
                                            )}
                                        </Td>
                                        <Td {...cellProps} position="relative" overflow="visible">
                                            {assignCell(rowIndex, "exportDoc2",
                                                <Textarea
                                                    value={row.exportDoc2 || ""}
                                                    onChange={(e) => handleInputChange(rowIndex, "exportDoc2", e.target.value)}
                                                    placeholder="Enter Export Doc 2"
                                                    size="sm"
                                                    rows={3}
                                                    w="auto"
                                                    minW="24ch"
                                                    maxW="90ch"
                                                    cols={getAutoCols(row.exportDoc2, "Enter Export Doc 2", { min: 24, max: 90 })}
                                                    resize="vertical"
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    flex="0 0 auto"
                                                    title={row.exportDoc2 ? String(row.exportDoc2) : undefined}
                                                />
                                            )}
                                        </Td>
                                        <Td {...cellProps} position="relative" overflow="visible">
                                            {assignCell(rowIndex, "warning",
                                                <Textarea
                                                    value={row.warning || ""}
                                                    onChange={(e) => handleInputChange(rowIndex, "warning", e.target.value)}
                                                    placeholder="Enter Warning"
                                                    size="sm"
                                                    rows={3}
                                                    w="auto"
                                                    minW="24ch"
                                                    maxW="90ch"
                                                    cols={getAutoCols(row.warning, "Enter Warning", { min: 24, max: 90 })}
                                                    resize="vertical"
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    title={row.warning ? String(row.warning) : undefined}
                                                />
                                            )}
                                        </Td>
                                        <Td {...cellProps} position="relative" overflow="visible">
                                            {assignCell(rowIndex, "remarks",
                                                <Textarea
                                                    value={row.remarks || ""}
                                                    onChange={(e) => handleInputChange(rowIndex, "remarks", e.target.value)}
                                                    placeholder="Enter Remarks"
                                                    size="sm"
                                                    rows={3}
                                                    w="auto"
                                                    minW="24ch"
                                                    maxW="90ch"
                                                    cols={getAutoCols(row.remarks, "Enter Remarks", { min: 24, max: 90 })}
                                                    resize="vertical"
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    flex="0 0 auto"
                                                    title={row.remarks ? String(row.remarks) : undefined}
                                                />
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible">
                                            {assignCell(rowIndex, "internalRemark",
                                                <Textarea
                                                    value={row.internalRemark || ""}
                                                    onChange={(e) => handleInputChange(rowIndex, "internalRemark", e.target.value)}
                                                    placeholder="Enter Internal Remark"
                                                    size="sm"
                                                    rows={3}
                                                    w="auto"
                                                    minW="24ch"
                                                    maxW="90ch"
                                                    cols={getAutoCols(row.internalRemark, "Enter Internal Remark", { min: 24, max: 90 })}
                                                    resize="vertical"
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    title={row.internalRemark ? String(row.internalRemark) : undefined}
                                                    />
                                            )}
                                        </Td>
                                        <Td {...cellProps} position="relative" overflow="visible">
                                            <Flex gap="1" align="center" w="100%">
                                                <Box flex="1" minW="0">
                                                    <SearchableSelect
                                                        value={row.soId || null}
                                                        onChange={(val) => handleInputChange(rowIndex, "soId", val)}
                                                        options={shippingOrderOptions}
                                                        placeholder={
                                                            isLoadingShippingOrders
                                                                ? "Loading SO numbers..."
                                                                : "Search SO number..."
                                                        }
                                                        displayKey="name"
                                                        valueKey="id"
                                                        isLoading={isLoadingShippingOrders}
                                                        onSearchChange={handleShippingOrderSearchChange}
                                                        bg={inputBg}
                                                        color={inputText}
                                                        borderColor={borderColor}
                                                        autoWidth
                                                        autoWidthMin={18}
                                                        autoWidthMax={50}
                                                    />
                                                </Box>
                                                <StockSoNumberOpenButton
                                                    item={{
                                                        so_id: buildStockSoIdM2O(row.soId, shippingOrders),
                                                    }}
                                                />
                                                <AssignToRowsBelowMenu
                                                    rowIndex={rowIndex}
                                                    fields="soId"
                                                    onCopy={copyValueToRowsBelow}
                                                    totalRows={formRows.length}
                                                />
                                            </Flex>
                                        </Td>
                                        <Td {...cellProps} position="relative" overflow="visible">
                                            {assignCell(rowIndex, "siNumber",
                                                <Input
                                                    type="text"
                                                    inputMode="text"
                                                    value={row.siNumber || ""}
                                                    onChange={(e) => handleInputChange(rowIndex, "siNumber", e.target.value)}
                                                    placeholder="Enter SI Number (e.g., SI-00021 1.1)"
                                                    size="sm"
                                                    w="auto"
                                                    flex="0 0 auto"
                                                    htmlSize={getAutoHtmlSize(row.siNumber, "Enter SI Number (e.g., SI-00021 1.1)", { min: 20, max: 60 })}
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    title={row.siNumber ? String(row.siNumber) : undefined}
                                                    />
                                            )}
                                        </Td>
                                        <Td {...cellProps} position="relative" overflow="visible">
                                            {assignCell(rowIndex, "siCombined",
                                                <Input
                                                    type="text"
                                                    inputMode="text"
                                                    value={row.siCombined || ""}
                                                    onChange={(e) => handleInputChange(rowIndex, "siCombined", e.target.value)}
                                                    placeholder="Enter SI Combined (e.g., SIC-00021 1.1)"
                                                    size="sm"
                                                    w="auto"
                                                    flex="0 0 auto"
                                                    htmlSize={getAutoHtmlSize(row.siCombined, "Enter SI Combined (e.g., SIC-00021 1.1)", { min: 22, max: 60 })}
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    title={row.siCombined ? String(row.siCombined) : undefined}
                                                    />
                                            )}
                                        </Td>
                                        <Td {...cellProps} position="relative" overflow="visible">
                                            {assignCell(rowIndex, "diNumber",
                                                <Input
                                                    type="text"
                                                    inputMode="text"
                                                    value={row.diNumber || ""}
                                                    onChange={(e) => handleInputChange(rowIndex, "diNumber", e.target.value)}
                                                    placeholder="Enter DI Number (e.g., DI-00021 1.1)"
                                                    size="sm"
                                                    w="auto"
                                                    flex="0 0 auto"
                                                    htmlSize={getAutoHtmlSize(row.diNumber, "Enter DI Number (e.g., DI-00021 1.1)", { min: 20, max: 60 })}
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    title={row.diNumber ? String(row.diNumber) : undefined}
                                                    />
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible">
                                            {assignCell(rowIndex, "clientAccess",
                                                <Select
                                                    value={row.clientAccess ? "true" : "false"}
                                                    onChange={(e) => handleInputChange(rowIndex, "clientAccess", e.target.value === "true")}
                                                    size="sm"
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                >
                                                    <option value="false">No</option>
                                                    <option value="true">Yes</option>
                                                </Select>
                                            )}
                                        </Td>
                                        <Td {...cellProps} overflow="visible">
                                            {assignCell(rowIndex, "stockStatus",
                                                <Select
                                                    value={row.stockStatus}
                                                    onChange={(e) => handleStockStatusSelectChange(rowIndex, e.target.value)}
                                                    size="sm"
                                                    minW="200px"
                                                    w="100%"
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                >
                                                    <option value="">Select</option>
                                                    <option value="released">Released</option>
                                                    <option value="pending">Pending</option>
                                                    <option value="stock">Stock</option>
                                                    <option value="on_shipping">On Shipping Instr</option>
                                                    <option value="on_delivery">On Delivery Instr</option>
                                                    <option value="in_transit">In Transit</option>
                                                    <option value="arrived">Arrived Dest</option>
                                                    <option value="shipped">Shipped</option>
                                                    <option value="delivered">Delivered</option>
                                                    <option value="irregular">Irregularities</option>
                                                    <option value="cancelled">Cancelled</option>
                                                </Select>
                                            )}
                                        </Td>
                                        {/* Files - Upload button */}
                                        <Td {...cellProps}>
                                            <VStack spacing={2} align="stretch">
                                                {/* File Upload Input */}
                                                <Input
                                                    type="file"
                                                    multiple
                                                    size="sm"
                                                    onChange={(e) => handleFileUpload(rowIndex, e.target.files)}
                                                    accept="application/pdf,image/*,.doc,.docx"
                                                    display="none"
                                                    id={`file-upload-${rowIndex}`}
                                                    style={{ display: 'none' }}
                                                />
                                                <DocumentTypeSelect
                                                    value={uploadTypes[rowIndex]}
                                                    onChange={(value) => setUploadTypes(prev => ({ ...prev, [rowIndex]: value }))}
                                                    ariaLabel="Type for new files"
                                                />
                                                <label htmlFor={`file-upload-${rowIndex}`}>
                                                    <Button
                                                        as="span"
                                                        size="xs"
                                                        variant="outline"
                                                        colorScheme="blue"
                                                        leftIcon={<Icon as={MdAttachFile} />}
                                                        cursor="pointer"
                                                        w="100%"
                                                    >
                                                        Upload Files
                                                    </Button>
                                                </label>

                                                {(() => {
                                                    const { nonReportExisting, nonReportPending, reportEntries } =
                                                        partitionAttachmentsRow(row);
                                                    const latestReport = reportEntries[0];
                                                    const olderReports = reportEntries.slice(1);
                                                    const previewAttachments = collectRowAttachmentsForPreview(row);
                                                    return (
                                                        <>
                                                            {previewAttachments.length > 0 && (
                                                                <Button
                                                                    size="xs"
                                                                    variant="outline"
                                                                    colorScheme="blue"
                                                                    leftIcon={<Icon as={MdVisibility} />}
                                                                    w="100%"
                                                                    onClick={() =>
                                                                        openGallery(
                                                                            previewAttachments,
                                                                            row.stockId ?? null,
                                                                            0
                                                                        )
                                                                    }
                                                                >
                                                                    View all documents ({previewAttachments.length})
                                                                </Button>
                                                            )}
                                                            {nonReportExisting.map((att, attIdx) => (
                                                                <Flex
                                                                    key={`existing-${att.id || attIdx}`}
                                                                    align="center"
                                                                    justify="space-between"
                                                                    fontSize="xs"
                                                                    flexWrap="wrap"
                                                                >
                                                                    <Text isTruncated flex={1} title={att.filename}>
                                                                        {att.filename}
                                                                    </Text>
                                                                    <DocumentTypeSelect
                                                                        value={att.document_type}
                                                                        onChange={(value) =>
                                                                            handleExistingTypeChange(rowIndex, att.id, value)
                                                                        }
                                                                        w="100%"
                                                                        order={3}
                                                                        flexShrink={0}
                                                                        ariaLabel={`Type of ${att.filename}`}
                                                                    />
                                                                    <IconButton
                                                                        aria-label="Delete attachment"
                                                                        icon={<MdRemove />}
                                                                        size="xs"
                                                                        variant="ghost"
                                                                        colorScheme="red"
                                                                        onClick={() =>
                                                                            handleDeleteExistingAttachment(
                                                                                rowIndex,
                                                                                att.id
                                                                            )
                                                                        }
                                                                    />
                                                                </Flex>
                                                            ))}
                                                            {latestReport && (
                                                                <Flex
                                                                    key={`latest-report-${
                                                                        latestReport.source === "existing"
                                                                            ? latestReport.id
                                                                            : `new-${latestReport.newIndex}`
                                                                    }`}
                                                                    align="center"
                                                                    justify="space-between"
                                                                    fontSize="xs"
                                                                >
                                                                    <Text
                                                                        isTruncated
                                                                        flex={1}
                                                                        title={latestReport.att.filename}
                                                                    >
                                                                        {latestReport.att.filename}
                                                                    </Text>
                                                                    <IconButton
                                                                        aria-label="Delete latest status report"
                                                                        icon={<MdRemove />}
                                                                        size="xs"
                                                                        variant="ghost"
                                                                        colorScheme="red"
                                                                        onClick={() =>
                                                                            latestReport.source === "existing"
                                                                                ? handleDeleteExistingAttachment(
                                                                                      rowIndex,
                                                                                      latestReport.id
                                                                                  )
                                                                                : handleDeleteAttachment(
                                                                                      rowIndex,
                                                                                      latestReport.newIndex
                                                                                  )
                                                                        }
                                                                    />
                                                                </Flex>
                                                            )}
                                                            {olderReports.length > 0 && (
                                                                <Button
                                                                    size="xs"
                                                                    variant="link"
                                                                    colorScheme="blue"
                                                                    fontWeight="normal"
                                                                    onClick={() =>
                                                                        setStockReportHistoryRowIndex(rowIndex)
                                                                    }
                                                                >
                                                                    Previous status reports ({olderReports.length})
                                                                </Button>
                                                            )}
                                                            {nonReportPending.map(({ att, newIndex }) => (
                                                                <Flex
                                                                    key={`new-${newIndex}`}
                                                                    align="center"
                                                                    justify="space-between"
                                                                    fontSize="xs"
                                                                    flexWrap="wrap"
                                                                >
                                                                    <Text isTruncated flex={1} title={att.filename}>
                                                                        {att.filename}
                                                                    </Text>
                                                                    <DocumentTypeSelect
                                                                        value={att.document_type}
                                                                        onChange={(value) =>
                                                                            handlePendingTypeChange(rowIndex, newIndex, value)
                                                                        }
                                                                        w="100%"
                                                                        order={3}
                                                                        flexShrink={0}
                                                                        ariaLabel={`Type of ${att.filename}`}
                                                                    />
                                                                    <IconButton
                                                                        aria-label="Remove attachment"
                                                                        icon={<MdRemove />}
                                                                        size="xs"
                                                                        variant="ghost"
                                                                        colorScheme="red"
                                                                        onClick={() =>
                                                                            handleDeleteAttachment(rowIndex, newIndex)
                                                                        }
                                                                    />
                                                                </Flex>
                                                            ))}
                                                        </>
                                                    );
                                                })()}
                                            </VStack>
                                        </Td>
                                        {/* Cancel reason (cancel_text) */}
                                        <Td {...cellProps}>
                                            {normalizeStockStatusKey(row.stockStatus) === "cancelled" ? assignCell(rowIndex, "cancelText",
                                                <Textarea
                                                    value={row.cancelText || ""}
                                                    onChange={(e) => handleInputChange(rowIndex, "cancelText", e.target.value)}
                                                    onClick={() => openCancelReasonModal(rowIndex)}
                                                    size="sm"
                                                    rows={2}
                                                    minW="180px"
                                                    bg={inputBg}
                                                    color={inputText}
                                                    borderColor={borderColor}
                                                    placeholder="Cancel reason..."
                                                    readOnly
                                                    cursor="pointer"
                                                    title="Click to edit cancel reason"
                                                />
                                            ) : (
                                                <Text fontSize="sm" color="gray.500">-</Text>
                                            )}
                                        </Td>
                                        <Td px="8px" py="8px">
                                            <HStack spacing="2">
                                                <IconButton
                                                    icon={<Icon as={MdContentCopy} />}
                                                    size="sm"
                                                    colorScheme="green"
                                                    variant="ghost"
                                                    onClick={() => handleCopyRow(rowIndex)}
                                                    aria-label="Copy row"
                                                    title="Copy/Repeat row"
                                                />
                                                <IconButton
                                                    icon={<Icon as={MdDelete} />}
                                                    size="sm"
                                                    colorScheme="red"
                                                    variant="ghost"
                                                    onClick={() => handleDeleteRow(rowIndex)}
                                                    aria-label="Delete row"
                                                    title="Delete row"
                                                    isDisabled={formRows.length === 1}
                                                />
                                            </HStack>
                                        </Td>
                                        <Td px="12px" py="8px" textAlign="center">
                                            <Tooltip
                                                label="Change this item to generate a new stock report"
                                                isDisabled={!row.stockReportLocked}
                                                hasArrow
                                            >
                                                <Box display="inline-block">
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        colorScheme="blue"
                                                        whiteSpace="nowrap"
                                                        leftIcon={<Icon as={MdPictureAsPdf} boxSize={4} />}
                                                        onClick={() => handleGenerateStockReportClick(rowIndex)}
                                                        isLoading={stockReportPdfLoadingRowIndex === rowIndex}
                                                        isDisabled={Boolean(row.stockReportLocked)}
                                                        loadingText="Generating..."
                                                    >
                                                        Generate Stock Report
                                                    </Button>
                                                </Box>
                                            </Tooltip>
                                        </Td>
                                    </Tr>
                                ))}
                            </Tbody>
                        </Table>
                    </Box>
                </Card>
            </Box>
            <StockReportGenerateModal
                isOpen={!!stockReportPreview}
                onClose={cancelStockReportPreview}
                onConfirm={confirmStockReportPreview}
                isSubmitting={stockReportPdfLoadingRowIndex != null}
                phase={stockReportPhase}
                row={stockReportPreview != null ? formRows[stockReportPreview.rowIndex] : null}
                onFieldChange={(field, value) => {
                    if (stockReportPreview == null) return;
                    if (field === "stockStatus") {
                        handleStockStatusSelectChange(stockReportPreview.rowIndex, value);
                        return;
                    }
                    handleInputChange(stockReportPreview.rowIndex, field, value);
                }}
                onOriginChange={(name, option) => {
                    if (stockReportPreview == null) return;
                    const rowIndex = stockReportPreview.rowIndex;
                    const text = normalizeStockOriginHubText(name || "");
                    const match =
                        (option?.id != null && !String(option.id).startsWith("legacy-") ? option : null) ||
                        originTextOptions.find((o) => normalizeStockOriginHubText(o.name || "") === text);
                    const nextId = match?.id != null && !String(match.id).startsWith("legacy-") ? match.id : null;
                    if (nextId != null) pinOption("origin", match);
                    setFormRows((prev) => {
                        const next = [...prev];
                        next[rowIndex] = withUnlockedStockReport(next[rowIndex], {
                            origin_text: text,
                            originId: nextId,
                        });
                        return next;
                    });
                }}
                onHub1Change={(id, name) => {
                    if (stockReportPreview == null) return;
                    const rowIndex = stockReportPreview.rowIndex;
                    if (id != null && name) pinOption("viaHub1", { id, name });
                    setFormRows((prev) => {
                        const next = [...prev];
                        next[rowIndex] = withUnlockedStockReport(next[rowIndex], {
                            narviStockViaHub1: id,
                            narviStockViaHub1Name: name || "",
                        });
                        return next;
                    });
                }}
                onLocationChange={(patch) => {
                    if (stockReportPreview == null) return;
                    const rowIndex = stockReportPreview.rowIndex;
                    if (patch.narviStockViaHub1 != null && patch.narviStockViaHub1Name) {
                        pinOption("viaHub1", { id: patch.narviStockViaHub1, name: patch.narviStockViaHub1Name });
                    }
                    if (patch.narviStockViaHub2 != null && patch.narviStockViaHub2Name) {
                        pinOption("viaHub2", { id: patch.narviStockViaHub2, name: patch.narviStockViaHub2Name });
                    }
                    if (patch.narviStockApDestination != null && patch.narviStockApDestinationName) {
                        pinOption("apDestination", { id: patch.narviStockApDestination, name: patch.narviStockApDestinationName });
                    }
                    if (patch.destinationId != null && patch.destinationName) {
                        pinOption("destination", { id: patch.destinationId, name: patch.destinationName });
                    }
                    setFormRows((prev) => {
                        const next = [...prev];
                        next[rowIndex] = withUnlockedStockReport(next[rowIndex], patch);
                        return next;
                    });
                }}
                clients={stockReportPreview != null ? getClientOptionsForValue(formRows[stockReportPreview.rowIndex]?.client) : clients}
                vesselOptions={
                    stockReportPreview != null
                        ? getVesselOptionsForClient(
                            formRows[stockReportPreview.rowIndex]?.client,
                            formRows[stockReportPreview.rowIndex]?.vessel
                        )
                        : vessels
                }
                supplierOptions={
                    stockReportPreview != null
                        ? getSupplierOptionsForValue(formRows[stockReportPreview.rowIndex]?.supplier)
                        : suppliers
                }
                currencies={currencies}
                picOptions={pics}
                originOptions={originTextOptions}
                hubOptions={viaHub1Options}
                hub2Options={viaHub2Options}
                apDestinationOptions={narviApDestinationOptions}
                destinationOptions={destinationOptions}
                soOptions={shippingOrderOptions}
                onOriginSearch={setQOriginText}
                onHubSearch={setQViaHub1}
                onHub2Search={setQViaHub2}
                onApDestinationSearch={setQNarviApDestination}
                onDestinationSearch={setQDestination}
                onClientSearch={handleClientSearchChange}
                onSupplierSearch={handleSupplierSearchChange}
                onSoSearch={handleShippingOrderSearchChange}
                onVesselSearch={(q) =>
                    stockReportPreview != null &&
                    handleVesselSearchChange(formRows[stockReportPreview.rowIndex]?.client, q)
                }
                isLoadingLocations={isLoadingDestinationOptions || isLoadingHubs}
                pcsField="item"
                dgField="dgUn"
                dateField="dateOnStock"
                statusActorName={statusChangeActorName}
            />

            <StockWarehousesModal
                isOpen={isWarehousesModalOpen}
                onClose={onWarehousesModalClose}
                warehouses={formRows[warehouseModalRowIndex]?.warehouses}
                rowsBelow={formRows.length - warehouseModalRowIndex - 1}
                onAssign={(src, toAll) => setFormRows((prev) => assignWarehouseToRows(prev, warehouseModalRowIndex, src, toAll))}
                onSave={(list) => {
                    setFormRows((prev) =>
                        prev.map((r, i) =>
                            i === warehouseModalRowIndex
                                ? { ...r, warehouses: list, warehouseId: warehousesToText(list) }
                                : r
                        )
                    );
                }}
            />

            {/* Dimensions Modal */}
            <Modal isOpen={isDimensionsModalOpen} onClose={onDimensionsModalClose} size="xl">
                <ModalOverlay />
                <ModalContent>
                    <ModalHeader>Manage Dimensions</ModalHeader>
                    <ModalCloseButton />
                    <ModalBody>
                        <VStack spacing={4} align="stretch">
                            {dimensionsList.map((dim, index) => (
                                <Box key={dim.id || index} p={4} border="1px" borderColor={borderColor} borderRadius="md">
                                    <Flex justify="space-between" align="center" mb={3}>
                                        <Text fontWeight="600">Dimension {index + 1}</Text>
                                        <HStack spacing={1}>
                                            <IconButton
                                                aria-label="Duplicate dimension"
                                                title="Duplicate this dimension"
                                                icon={<Icon as={MdContentCopy} />}
                                                size="sm"
                                                colorScheme="blue"
                                                variant="ghost"
                                                onClick={() => {
                                                    const source = dimensionsList[index] || {};
                                                    const duplicate = {
                                                        ...source,
                                                        id: null,
                                                    };
                                                    const updated = [...dimensionsList];
                                                    updated.splice(index + 1, 0, duplicate);
                                                    setDimensionsList(updated);
                                                }}
                                            />
                                            <IconButton
                                                aria-label="Remove dimension"
                                                icon={<Icon as={MdDelete} />}
                                                size="sm"
                                                colorScheme="red"
                                                variant="ghost"
                                                onClick={() => {
                                                    const updated = dimensionsList.filter((_, i) => i !== index);
                                                    setDimensionsList(updated);
                                                }}
                                            />
                                        </HStack>
                                    </Flex>
                                    {/* Calculation Method Selector */}
                                    <FormControl mb={3}>
                                        <FormLabel fontSize="sm" fontWeight="600">Calculation Method</FormLabel>
                                        <Select
                                            value={dim.calculation_method || "lwh"}
                                            onChange={(e) => {
                                                const updated = [...dimensionsList];
                                                // Strict conditions: clear irrelevant fields when switching methods
                                                if (e.target.value === "lwh") {
                                                    updated[index] = {
                                                        ...updated[index],
                                                        calculation_method: "lwh",
                                                        volume_dim: "", // Clear volume_dim when switching to lwh
                                                    };
                                                } else {
                                                    // Switching to "volume"
                                                    updated[index] = {
                                                        ...updated[index],
                                                        calculation_method: "volume",
                                                        length_cm: "", // Clear LWH fields when switching to volume
                                                        width_cm: "",
                                                        height_cm: "",
                                                    };
                                                }
                                                setDimensionsList(updated);
                                            }}
                                            size="sm"
                                            bg={inputBg}
                                            color={inputText}
                                            borderColor={borderColor}
                                        >
                                            <option value="lwh">LWH (Length × Width × Height)</option>
                                            <option value="volume">Volume</option>
                                        </Select>
                                    </FormControl>
                                    {/* Conditional Fields based on calculation_method */}
                                    {dim.calculation_method === "lwh" || !dim.calculation_method ? (
                                        <Flex gap={3} wrap="wrap">
                                            <FormControl flex="1" minW="150px">
                                                <FormLabel fontSize="sm">Length (cm)</FormLabel>
                                                <NumberInput
                                                    value={dim.length_cm || ""}
                                                    onChange={(value) => {
                                                        const updated = [...dimensionsList];
                                                        updated[index] = {
                                                            ...updated[index],
                                                            calculation_method: "lwh",
                                                            length_cm: value,
                                                            volume_dim: "", // Ensure volume_dim is cleared
                                                        };
                                                        setDimensionsList(updated);
                                                    }}
                                                    min={0}
                                                    precision={2}
                                                    size="sm"
                                                >
                                                    <NumberInputField bg={inputBg} color={inputText} borderColor={borderColor} />
                                                </NumberInput>
                                            </FormControl>
                                            <FormControl flex="1" minW="150px">
                                                <FormLabel fontSize="sm">Width (cm)</FormLabel>
                                                <NumberInput
                                                    value={dim.width_cm || ""}
                                                    onChange={(value) => {
                                                        const updated = [...dimensionsList];
                                                        updated[index] = {
                                                            ...updated[index],
                                                            calculation_method: "lwh",
                                                            width_cm: value,
                                                            volume_dim: "", // Ensure volume_dim is cleared
                                                        };
                                                        setDimensionsList(updated);
                                                    }}
                                                    min={0}
                                                    precision={2}
                                                    size="sm"
                                                >
                                                    <NumberInputField bg={inputBg} color={inputText} borderColor={borderColor} />
                                                </NumberInput>
                                            </FormControl>
                                            <FormControl flex="1" minW="150px">
                                                <FormLabel fontSize="sm">Height (cm)</FormLabel>
                                                <NumberInput
                                                    value={dim.height_cm || ""}
                                                    onChange={(value) => {
                                                        const updated = [...dimensionsList];
                                                        updated[index] = {
                                                            ...updated[index],
                                                            calculation_method: "lwh",
                                                            height_cm: value,
                                                            volume_dim: "", // Ensure volume_dim is cleared
                                                        };
                                                        setDimensionsList(updated);
                                                    }}
                                                    min={0}
                                                    precision={2}
                                                    size="sm"
                                                >
                                                    <NumberInputField bg={inputBg} color={inputText} borderColor={borderColor} />
                                                </NumberInput>
                                            </FormControl>
                                        </Flex>
                                    ) : (
                                        <FormControl>
                                            <FormLabel fontSize="sm">Volume Dimension</FormLabel>
                                            <NumberInput
                                                value={dim.volume_dim || ""}
                                                onChange={(value) => {
                                                    const updated = [...dimensionsList];
                                                    updated[index] = {
                                                        ...updated[index],
                                                        calculation_method: "volume",
                                                        volume_dim: value,
                                                        length_cm: "", // Ensure LWH fields are cleared
                                                        width_cm: "",
                                                        height_cm: "",
                                                    };
                                                    setDimensionsList(updated);
                                                }}
                                                min={0}
                                                precision={2}
                                                size="sm"
                                            >
                                                <NumberInputField bg={inputBg} color={inputText} borderColor={borderColor} />
                                            </NumberInput>
                                        </FormControl>
                                    )}
                                    {/* Additional fields that are always visible */}
                                    <Flex gap={3} wrap="wrap" mt={3}>
                                        <FormControl flex="1" minW="150px">
                                            <FormLabel fontSize="sm">Volume CBM</FormLabel>
                                            <Text fontSize="sm" color={inputText} py={2}>
                                                {resolveDisplayVolumeCbm(dim)}
                                            </Text>
                                        </FormControl>
                                        <FormControl flex="1" minW="150px">
                                            <FormLabel fontSize="sm">Actual weight (kg)</FormLabel>
                                            <NumberInput
                                                value={dim.weight_kg || ""}
                                                onChange={(value) => {
                                                    const updated = [...dimensionsList];
                                                    updated[index] = {
                                                        ...updated[index],
                                                        weight_kg: value,
                                                    };
                                                    setDimensionsList(updated);
                                                }}
                                                min={0}
                                                precision={2}
                                                size="sm"
                                            >
                                                <NumberInputField bg={inputBg} color={inputText} borderColor={borderColor} />
                                            </NumberInput>
                                        </FormControl>
                                    </Flex>
                                    <Box mt={3} p={3} borderRadius="md" border="1px" borderColor={borderColor}>
                                        <Text fontSize="xs" fontWeight="bold" textTransform="uppercase" color="gray.500" mb={2}>
                                            Chargeable Weight (kg) - calculated on save
                                        </Text>
                                        <Flex gap={3} wrap="wrap">
                                            <Box w="calc(50% - 6px)">
                                                <Text fontSize="xs" color="gray.500" mb={0.5}>Air Freight</Text>
                                                <Text fontSize="md" fontWeight="semibold" color={inputText}>
                                                    {dim.cw_air_freight || "-"}
                                                </Text>
                                            </Box>
                                            <Box w="calc(50% - 6px)">
                                                <Text fontSize="xs" color="gray.500" mb={0.5}>Courier</Text>
                                                <Text fontSize="md" fontWeight="semibold" color={inputText}>
                                                    {dim.cw_courier || "-"}
                                                </Text>
                                            </Box>
                                            <Box w="calc(50% - 6px)">
                                                <Text fontSize="xs" color="gray.500" mb={0.5}>Road</Text>
                                                <Text fontSize="md" fontWeight="semibold" color={inputText}>
                                                    {dim.cw_road || "-"}
                                                </Text>
                                            </Box>
                                            <Box w="calc(50% - 6px)">
                                                <Text fontSize="xs" color="gray.500" mb={0.5}>LCL Ocean</Text>
                                                <Text fontSize="md" fontWeight="semibold" color={inputText}>
                                                    {dim.cw_lcl || "-"}
                                                </Text>
                                            </Box>
                                        </Flex>
                                    </Box>
                                </Box>
                            ))}
                            <Button
                                leftIcon={<Icon as={MdAdd} />}
                                onClick={() => {
                                    setDimensionsList([...dimensionsList, {
                                        id: null,
                                        calculation_method: "lwh",
                                        length_cm: "",
                                        width_cm: "",
                                        height_cm: "",
                                        volume_dim: "",
                                        volume_cbm: 0.0,
                                        cw_air_freight: 0.0,
                                        weight_kg: 0.0,
                                    }]);
                                }}
                                colorScheme="blue"
                                variant="outline"
                            >
                                Add Dimension
                            </Button>
                            {sumDimensionsWeightKg(dimensionsList) > 0 ? (
                                <Text fontSize="sm" color={inputText}>
                                    Total actual weight: <b>{sumDimensionsWeightKg(dimensionsList).toFixed(2)} kg</b> (applied to Actual weight on save)
                                </Text>
                            ) : null}
                        </VStack>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="ghost" mr={3} onClick={onDimensionsModalClose}>
                            Cancel
                        </Button>
                        <Button
                            colorScheme="blue"
                            onClick={() => {
                                const updatedRows = [...formRows];
                                const previousWeightSum = sumDimensionsWeightKg(updatedRows[currentRowIndexForDimensions]?.dimensions);
                                const nextWeightSum = sumDimensionsWeightKg(dimensionsList);
                                updatedRows[currentRowIndexForDimensions] = {
                                    ...updatedRows[currentRowIndexForDimensions],
                                    dimensions: dimensionsList,
                                };
                                // Piece weights drive Weight kgs; with none entered, the typed value is kept.
                                if (nextWeightSum > 0) {
                                    updatedRows[currentRowIndexForDimensions].weightKgs = String(Number(nextWeightSum.toFixed(2)));
                                } else if (previousWeightSum > 0) {
                                    updatedRows[currentRowIndexForDimensions].weightKgs = "";
                                }
                                // Recalculate volume_cbm if needed
                                if (dimensionsList.length > 0 && dimensionsList[0]) {
                                    const dim = dimensionsList[0];
                                    if (dim.calculation_method === "lwh") {
                                        const length = parseFloat(dim.length_cm || 0);
                                        const width = parseFloat(dim.width_cm || 0);
                                        const height = parseFloat(dim.height_cm || 0);
                                            if (length > 0 && width > 0 && height > 0) {
                                                const calculatedCbm = calculateVolumeCbmFromLwhCm(length, width, height);
                                                updatedRows[currentRowIndexForDimensions].volumeCbm = calculatedCbm;
                                            }
                                        } else if (dim.calculation_method === "volume" && dim.volume_dim) {
                                            updatedRows[currentRowIndexForDimensions].volumeCbm = Number(Number(dim.volume_dim).toFixed(3)) || 0;
                                    }
                                }
                                setFormRows(updatedRows);
                                onDimensionsModalClose();
                            }}
                        >
                            Save Dimensions
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
            <StockStatusRequirementsModal
                issues={statusRequirementIssues}
                onClose={() => {
                    setStatusRequirementIssues([]);
                    setStatusIssuesFromSave(false);
                    setPendingStatusChange(null);
                }}
                onSaveAnyway={
                    pendingStatusChange
                        ? handleSetStatusAnyway
                        : statusIssuesFromSave
                            ? handleSaveAnywayWithReason
                            : undefined
                }
                overrideLabel={
                    pendingStatusChange
                        ? "Set status anyway — these fields are not available (e.g. sub-item of a combined shipment)"
                        : undefined
                }
                confirmLabel={pendingStatusChange ? "Set status anyway" : undefined}
            />
            <Modal
                isOpen={isCancelReasonModalOpen}
                onClose={handleCancelReasonModalDismiss}
                size="lg"
                isCentered
            >
                <ModalOverlay zIndex={2099999} />
                <ModalContent containerProps={{ zIndex: 2100000 }}>
                    <ModalHeader>Cancel reason</ModalHeader>
                    <ModalCloseButton />
                    <ModalBody>
                        <Text fontSize="sm" mb={3} color="gray.600">
                            Please enter the reason for changing status to Cancelled.
                        </Text>
                        <Textarea
                            value={cancelReasonModal.text}
                            onChange={(e) =>
                                setCancelReasonModal((prev) => ({ ...prev, text: e.target.value }))
                            }
                            placeholder="Cancel reason..."
                            rows={6}
                            resize="vertical"
                            autoFocus
                        />
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="ghost" mr={3} onClick={handleCancelReasonModalDismiss}>
                            Cancel
                        </Button>
                        <Button colorScheme="blue" onClick={handleCancelReasonModalConfirm}>
                            Confirm
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
            <StockReportHistoryModal
                isOpen={stockReportHistoryRowIndex !== null}
                onClose={() => setStockReportHistoryRowIndex(null)}
                entries={
                    stockReportHistoryRowIndex !== null
                        ? partitionAttachmentsRow(formRows[stockReportHistoryRowIndex]).reportEntries.slice(1)
                        : []
                }
                rowIndex={stockReportHistoryRowIndex ?? 0}
                stockItemId={
                    stockReportHistoryRowIndex !== null
                        ? formRows[stockReportHistoryRowIndex]?.stockId ?? null
                        : null
                }
                showFileActions
                onPreviewAll={openGallery}
                onDeleteExisting={handleDeleteExistingAttachment}
                onDeletePending={handleDeleteAttachment}
            />
            {galleryModal}
        </Box>
    );
} 
