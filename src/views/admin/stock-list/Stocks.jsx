import useStockHubOptions from "../../../hooks/useStockHubOptions";
import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { getWarehouseDisplayText } from "../../../utils/stockUpdatePayload";
import {
    Box,
    Flex,
    Text,
    Button,
    Table,
    Thead,
    Tbody,
    Tr,
    Th,
    Td,
    Badge,
    Icon,
    HStack,
    IconButton,
    useColorModeValue,
    Spinner,
    Alert,
    AlertIcon,
    AlertTitle,
    AlertDescription,
    Card,
    VStack,
    useToast,
    Checkbox,
    Center,
    Tabs,
    TabList,
    TabPanels,
    Tab,
    TabPanel,
    Input,
    InputGroup,
    InputLeftElement,
    InputRightElement,
    FormControl,
    FormLabel,
    Select,
    Textarea,
    Divider,
    Menu,
    MenuButton,
    MenuList,
    MenuItem,
    Collapse,
    Modal,
    ModalOverlay,
    ModalContent,
    ModalHeader,
    ModalFooter,
    ModalBody,
    ModalCloseButton,
    useDisclosure,
    Tooltip,
    Grid,
    Switch,
} from "@chakra-ui/react";
import { ChevronLeftIcon, ChevronRightIcon } from "@chakra-ui/icons";
import { MdRefresh, MdEdit, MdAdd, MdClose, MdCheck, MdCancel, MdVisibility, MdFilterList, MdSearch, MdNumbers, MdSort, MdCheckBox, MdCheckBoxOutlineBlank, MdDownload, MdViewModule, MdViewList, MdContentCopy, MdPrint, MdPictureAsPdf, MdInventory2, MdDateRange } from "react-icons/md";
import { useStock } from "../../../redux/hooks/useStock";
import { useSaveWithDraft } from "../../../hooks/useSaveWithDraft";
import { isStockSaveFailure, narrowRequestsToFailedLines } from "../../../utils/stockDraft";
import { updateStockItemApi, downloadStockItemAttachmentApi, getStockListApi } from "../../../api/stock";
import {
    STOCK_LIST_IDS_FILTER_ENABLED,
    STOCK_SELECTION_MAX,
    addToSelection,
    classifySelectedItems,
    formatSelectionLabel,
    getStockRowKey,
    refreshSnapshots,
    removeFromSelection,
    resolveSelectedItems,
    validateEditSelection,
} from "../../../utils/stockSelection";
import {
    clearStockSelection,
    getStockSelectionScope,
    readStockSelection,
    writeStockSelection,
} from "../../../utils/stockSelectionStore";
import { describeStockLoadErrors, loadStockItemsByIds } from "../../../utils/stockSelectionLoad";
import {
    getStockBulkSaveResultData,
    showStockBulkSaveToasts,
} from "../../../utils/stockBulkSaveResult";
import { useHistory, useLocation } from "react-router-dom";
import StockMergePdfModal from "../../../components/stock-list/StockMergePdfModal";
import { validateMergeIds } from "../../../utils/mergePdf";
import api from "../../../api/axios";
import {
    buildStockSoIdM2O,
    resolveStockSoIdForForm,
    buildStockSoIdPayloadValue,
    stockSoIdPayloadValuesEqual,
    normalizeStockFormSoId,
} from "../../../utils/shippingOrderListState";
import { isStockOriginHubBackendField, normalizeStockOriginHubText } from "../../../utils/stockOriginHubText";
import StockHubSortMenuItems from "../../../components/stock-list/StockHubSortMenuItems";
import { isStockHubSortOption, normalizeStockHubSortOption } from "../../../constants/stockHubSort";
import {
    getClientStockSortButtonLabel,
    getStockSortButtonLabel,
    getStockSortDescription,
    isApiDrivenStockSortOption,
    mapStockSortOptionToApiSortBy,
} from "../../../utils/stockSortOptions";
import { useClientVesselFilterOptions } from "../../../hooks/useClientVesselFilterOptions";
import { formatDateDMY, formatDateTimeDMYFull } from "utils/dateFormat";
import DateField from "components/forms/DateField";

function mapStockSoFieldToOrder(soField) {
    if (!soField || typeof soField !== "object" || soField.id == null) return null;
    const businessNumber = soField.name ?? soField.so_id ?? soField.so_number;
    return {
        id: soField.id,
        so_id: businessNumber,
        name: businessNumber,
        so_number: businessNumber,
    };
}

function collectShippingOrdersFromStockItems(items = []) {
    const map = new Map();
    items.forEach((item) => {
        const order = mapStockSoFieldToOrder(item?.so_id);
        if (order) map.set(String(order.id), order);
    });
    return Array.from(map.values());
}
import { useMasterData } from "../../../hooks/useMasterData";
import SearchableSelect from "../../../components/forms/SearchableSelect";
import { clampIsoDateToToday, getLocalTodayIso } from "../../../components/forms/DmyDateInput";
import StockOriginCountrySelect from "../../../components/forms/StockOriginCountrySelect";
import { CellWithAssignMenu } from "../../../components/forms/AssignToRowsBelowMenu";
import StockValueInput from "../../../components/forms/StockValueInput";
import useStockDestinationOptions from "../../../hooks/useStockDestinationOptions";
import useStockListOptionPins from "../../../hooks/useStockListOptionPins";
import { stockUpdateValuesEqual } from "../../../utils/stockUpdatePayload";
import {
    formatStockDestinationDisplay,
} from "../../../utils/stockDestinationOptions";
import {
    buildNarviApDestinationSaveFields,
    buildNarviDestinationSaveFields,
    getStockLocationOptionName,
    getStockApDestinationSortValue,
    getStockDestinationDisplay,
    getStockEffectiveHubSortValue,
    getStockViaHub1Display,
    getStockViaHub1SortValue,
    getStockViaHub2Display,
    getStockViaHub2SortValue,
    mergeStockIdNameOptions,
    resolveStockLocationOptionId,
    toStockLocationPayloadId,
} from "../../../utils/stockLocationOptions";
import {
    formatStockValueDisplay,
    normalizeStockValueForForm,
    normalizeStockValueForSave,
    sumStockValuesByCurrency,
} from "../../../utils/stockValue";
import narviLetterheadPrint from "../../../assets/letterHead/NarviLetterhead.jpeg";
import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import { autoTableCjk as autoTable } from "utils/pdfCjkText"; // autoTable that can print Chinese/Japanese/Korean text
import {
    ARCHIVE_STOCK_STATUSES,
    getStatusOptionsForActiveFilter,
    isArchiveStockStatus,
    normalizeStockStatusKey,
    resolveStockListActiveParam,
} from "../../../constants/stockStatus";
import { formatStockT1Display, isStockT1Heading, STOCK_T1_HEADING, STOCK_BRAND_ISSUE_HEADING, STOCK_WARNING_HEADING } from "../../../constants/stockT1";
import { withPdfEmojiCells } from "../../../utils/stockPdfEmoji";
import { mergeStockEmptyFilters, readStockEmptyFilters, stockListHasSearchFilters, withStockListFetchMode } from "../../../utils/stockListFetchParams";
import StockListAttachmentsCell from "../../../components/stock-list/StockListAttachmentsCell";
import StockCellText from "../../../components/stock-list/StockCellText";
import StockSoNumberLink from "../../../components/stock-list/StockSoNumberLink";
import StockReportHistoryModal from "../../../components/stock-list/StockReportHistoryModal";
import { useStockAttachmentsGallery } from "../../../hooks/useStockAttachmentsGallery";
import { getInlineAttachmentDisplayNames } from "../../../utils/stockReportAttachmentsUi";
import { formatVolumeCbm, sumDimensionsVolumeCbm } from "../../../utils/stockVolume";
import DebouncedTextFilterInput from "./DebouncedTextFilterInput";
import {
    STATUS_CONFIG,
    STATUS_VARIATIONS,
    STOCK_CELL_TEXT_PROPS,
    StockStatusBadge,
    StockViewDataTable,
    ClientViewDataTable,
    getColoredStatusRowSx,
    getStockRowStatusStyle,
} from "./stockListMemoRows";

function useEventCallback(fn) {
    const ref = useRef(fn);
    ref.current = fn;
    return useCallback((...args) => ref.current(...args), []);
}
const CLIENT_VIEW_TABLE_COLUMNS = {
    filter1: [
        { key: "client", label: "CLIENT", uiOnly: true },
        { key: "vessel", label: "VESSEL" },
        { key: "warning", label: "Warning ‼️⛔", type: "multiline" },
        { key: "narvi_stock_via_hub1", label: "HUB 1" },
        { key: "supplier", label: "SUPPLIER" },
        { key: "req_no", label: "REQ NO", type: "req_no" },
        { key: "po", label: "PO #", type: "po" },
        { key: "stock_status", label: "STOCK STATUS", type: "status" },
        { key: "boxes", label: "BOXES" },
        { key: "kg", label: "KG" },
        { key: "lwh_text", label: "LWH TEXT", type: "multiline" },
        { key: "t_1", label: STOCK_T1_HEADING },
        { key: "brand_issue", label: STOCK_BRAND_ISSUE_HEADING },
        { key: "dg_un", label: "DG/UN" },
    ],
    filter2: [
        { key: "client", label: "CLIENT" },
        { key: "vessel", label: "VESSEL" },
        { key: "warning", label: "Warning ‼️⛔", type: "multiline" },
        { key: "supplier", label: "SUPPLIER" },
        { key: "req_no", label: "REQ NO", type: "req_no" },
        { key: "po", label: "PO #", type: "po" },
        { key: "so_number", label: "SO NUMBER" },
        { key: "destination", label: "DESTINATION" },
        { key: "warehouse_id", label: "WAREHOUSE ID" },
        { key: "shipping_docs", label: "SHIPPING DOCS" },
        { key: "export_doc_1", label: "EXPORT DOCS 1" },
        { key: "export_doc_2", label: "EXPORT DOCS 2" },
        { key: "boxes", label: "BOXES" },
        { key: "kg", label: "KG" },
        { key: "lwh_text", label: "LWH TEXT", type: "multiline" },
        { key: "t_1", label: STOCK_T1_HEADING },
        { key: "brand_issue", label: STOCK_BRAND_ISSUE_HEADING },
    ],
    filter3: [
        { key: "client", label: "CLIENT" },
        { key: "vessel", label: "VESSEL" },
        { key: "warning", label: "Warning ‼️⛔", type: "multiline" },
        { key: "supplier", label: "SUPPLIER" },
        { key: "req_no", label: "REQ NO", type: "req_no" },
        { key: "po", label: "PO #", type: "po" },
        { key: "stock_status", label: "STOCK STATUS", type: "status" },
        { key: "cur", label: "CUR" },
        { key: "value", label: "VALUE" },
        { key: "date_on_stock", label: "DATE ON STOCK" },
        { key: "boxes", label: "BOXES" },
        { key: "kg", label: "KG" },
        { key: "lwh_text", label: "LWH TEXT", type: "multiline" },
        { key: "t_1", label: STOCK_T1_HEADING },
        { key: "brand_issue", label: STOCK_BRAND_ISSUE_HEADING },
        { key: "origin", label: "ORIGIN" },
        { key: "narvi_stock_via_hub1", label: "HUB1" },
        { key: "narvi_stock_via_hub2", label: "HUB2" },
        { key: "narvi_stock_ap_destination", label: "AP DESTINATION" },
        { key: "destination", label: "DESTINATION" },
        { key: "shipping_docs", label: "SHIPPING DOCS" },
        { key: "export_doc_1", label: "EXPORT DOCS 1" },
        { key: "export_doc_2", label: "EXPORT DOCS 2" },
        { key: "dg_un", label: "DG/UN" },
        { key: "so_number", label: "SO NUMBER" },
        { key: "warehouse_id", label: "WAREHOUSE ID" },
    ],
};

/** Stock view/edit — Export PDF column set */
const PDF_EXPORT_HEADERS = [
    "VESSEL",
    STOCK_WARNING_HEADING,
    "SUPPLIER",
    "REQ NO",
    "PO #",
    "STOCK STATUS",
    "CUR",
    "VALUE",
    "DATE ON STOCK",
    "BOXES",
    "KG",
    "LWH TEXT",
    STOCK_T1_HEADING,
    STOCK_BRAND_ISSUE_HEADING,
    "ORIGIN",
    "HUB1",
    "HUB2",
    "AP DESTINATION",
    "DESTINATION",
    "DG/UN",
    "SO NUMBER",
    "WAREHOUSE ID",
];

/** Column count for the primary (dark blue) PDF row per export type */
const PDF_EXPORT_SPLIT_AT = {
    viewEdit: 11,
    filter1: 11,
    filter2: 10,
    filter3: 11,
};

const PDF_RECORD_LABEL_COLOR = [68, 68, 68];
const PDF_TABLE_BORDER_COLOR = [51, 51, 51];
const PDF_TABLE_BORDER_WIDTH = 0.5;
const PDF_TABLE_HEAD_STYLES = {
    fillColor: [255, 255, 255],
    textColor: [0, 0, 0],
    fontStyle: "bold",
    lineColor: PDF_TABLE_BORDER_COLOR,
    lineWidth: PDF_TABLE_BORDER_WIDTH,
};
const PDF_TABLE_BODY_STYLES = {
    fillColor: [255, 255, 255],
    lineColor: PDF_TABLE_BORDER_COLOR,
    lineWidth: PDF_TABLE_BORDER_WIDTH,
};

/** Stock view/edit — Export Excel column set */
const EXCEL_EXPORT_HEADERS = [
    "VESSEL",
    STOCK_WARNING_HEADING,
    "SUPPLIER",
    "REQ NO",
    "PO #",
    "STOCK STATUS",
    "CUR",
    "VALUE",
    "DATE ON STOCK",
    "BOXES",
    "KG",
    "LWH TEXT",
    STOCK_T1_HEADING,
    STOCK_BRAND_ISSUE_HEADING,
    "ORIGIN",
    "HUB1",
    "HUB2",
    "AP DESTINATION",
    "DESTINATION",
    "SHIPPING DOCS",
    "EXPORT DOCS 1",
    "EXPORT DOCS 2",
    "DG/UN",
    "SO NUMBER",
    "WAREHOUSE ID",
];

function toStockNumeric(value) {
    if (value == null || value === false || value === "") return 0;
    if (typeof value === "object") {
        return toStockNumeric(value.quantity ?? value.count ?? value.name ?? value.item);
    }
    const num = Number(String(value).replace(/,/g, "").trim());
    return Number.isFinite(num) ? num : 0;
}

function getStockBoxCount(item) {
    return toStockNumeric(item?.item ?? item?.items ?? item?.stock_items_quantity ?? item?.boxes);
}

function getStockWeightKg(item) {
    return toStockNumeric(item?.weight_kg ?? item?.weight_kgs ?? item?.weight);
}

function getStockVolumeCbm(item) {
    const fromDims = sumDimensionsVolumeCbm(item?.dimensions);
    if (fromDims > 0) return fromDims;
    return toStockNumeric(item?.total_volume_cbm ?? item?.volume_cbm ?? item?.cbm_total ?? item?.cbm);
}

function getSelectedStockTotals(items = []) {
    return (Array.isArray(items) ? items : []).reduce(
        (acc, item) => {
            acc.boxes += getStockBoxCount(item);
            acc.kilos += getStockWeightKg(item);
            acc.cbm += getStockVolumeCbm(item);
            return acc;
        },
        { boxes: 0, kilos: 0, cbm: 0 }
    );
}

function formatStockTotalBoxes(value) {
    if (!Number.isFinite(value) || value === 0) return "0";
    return Number.isInteger(value) ? String(value) : parseFloat(value.toFixed(2)).toString();
}

function formatStockTotalKilos(value) {
    if (!Number.isFinite(value) || value === 0) return "0";
    return parseFloat(value.toFixed(2)).toString();
}

function buildSelectedTotalsCopyTable(items) {
    const totals = getSelectedStockTotals(items);
    return {
        title: "SELECTED TOTALS",
        headers: ["BOXES", "KILOS", "TOTAL VOLUME (CBM)"],
        rows: [[
            formatStockTotalBoxes(totals.boxes),
            formatStockTotalKilos(totals.kilos),
            formatVolumeCbm(totals.cbm),
        ]],
    };
}

function StatusFilterChip({ config, isChecked, onToggle, borderColor }) {
    return (
        <Box
            px={2.5}
            py={1.5}
            bg={config.bgColor}
            borderRadius="md"
            border="1px"
            borderColor={borderColor}
            flex="0 0 auto"
        >
            <Checkbox
                isChecked={isChecked}
                onChange={onToggle}
                size="sm"
                color="#000000"
                colorScheme={config.color}
                borderColor="gray.600"
                sx={{
                    "& .chakra-checkbox__control": {
                        borderColor: "gray.600",
                        _checked: {
                            borderColor: `${config.color}.500`,
                        },
                    },
                    "& .chakra-checkbox__label": {
                        color: "#000000 !important",
                        fontWeight: "400",
                    },
                }}
            >
                <Text
                    as="span"
                    fontSize="sm"
                    lineHeight="short"
                >
                    {config.label}
                </Text>
            </Checkbox>
        </Box>
    );
}

function StatusFilterRow({ statusEntries, isChecked, onToggle, borderColor, textColor }) {
    if (!statusEntries.length) return null;
    return (
        <Box mt="3" pt="3" borderTop="1px" borderColor={borderColor}>
            <Text fontSize="xs" fontWeight="600" color={textColor} mb="2" opacity={0.85}>
                Show items with status
            </Text>
            <Flex flexWrap="wrap" gap="2">
                {statusEntries.map(([statusKey, config]) => (
                    <StatusFilterChip
                        key={statusKey}
                        config={config}
                        isChecked={isChecked(statusKey)}
                        onToggle={() => onToggle(statusKey)}
                        borderColor={borderColor}
                    />
                ))}
            </Flex>
        </Box>
    );
}

const STOCK_VIEW_EDIT_STORAGE_KEY = "narvi_stock_view_edit_state";
/** StockDB Main renders this same page; it keeps its own persisted filters. */
const STOCK_MAIN_DB_STORAGE_KEY = "narvi_stock_main_db_state";
const getStockViewStorageKey = (variant) =>
    variant === "main-db" ? STOCK_MAIN_DB_STORAGE_KEY : STOCK_VIEW_EDIT_STORAGE_KEY;

function getStockItemIdFilterFromSearch(search) {
    const params = new URLSearchParams(search || "");
    const value = (params.get("stock_item_id") || params.get("stock_id") || "").trim();
    return value;
}

/** URL filters for links from other pages, e.g. ?vessel_id=12&active=all */
function getStockViewFiltersFromSearch(search) {
    const params = new URLSearchParams(search || "");
    const stockItemId = getStockItemIdFilterFromSearch(search);
    const vesselParam = (params.get("vessel_id") || "").trim();
    const vesselId = vesselParam && Number.isFinite(Number(vesselParam)) ? Number(vesselParam) : null;
    const activeParam = (params.get("active") || "").trim().toLowerCase();
    const active = ["true", "false", "all"].includes(activeParam) ? activeParam : null;
    if (!stockItemId && vesselId == null) return null;
    return {
        ...(stockItemId ? { stockViewStockItemId: stockItemId } : {}),
        ...(vesselId != null ? { stockViewVessel: vesselId } : {}),
        ...(active ? { stockViewActiveFilter: active } : {}),
    };
}

function readPersistedStockViewEditState(storageKey = STOCK_VIEW_EDIT_STORAGE_KEY) {
    try {
        const raw = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(storageKey) : null;
        if (!raw) return null;
        const p = JSON.parse(raw);
        return {
            activeTab: typeof p.activeTab === "number" && p.activeTab >= 0 && p.activeTab <= 2 ? p.activeTab : 0,
            stockViewPage: typeof p.stockViewPage === "number" ? p.stockViewPage : 1,
            clientViewPage: typeof p.clientViewPage === "number" ? p.clientViewPage : 1,
            vesselViewClient: p.vesselViewClient != null ? p.vesselViewClient : null,
            vesselViewVessel: p.vesselViewVessel != null ? p.vesselViewVessel : null,
            clientViewClient: p.clientViewClient != null ? p.clientViewClient : null,
            clientViewStatuses: Array.isArray(p.clientViewStatuses)
                ? p.clientViewStatuses.map((s) => (s === "blank" ? "released" : s))
                : [],
            clientViewFilterType:
                p.clientViewFilterType === "filter1" || p.clientViewFilterType === "filter2" || p.clientViewFilterType === "filter3"
                    ? p.clientViewFilterType
                    : "filter1",
            clientViewSearchClient: typeof p.clientViewSearchClient === "string" ? p.clientViewSearchClient : "",
            clientViewSearchVessel: typeof p.clientViewSearchVessel === "string" ? p.clientViewSearchVessel : "",
            clientViewVesselFilter: p.clientViewVesselFilter != null ? p.clientViewVesselFilter : null,
            clientViewViaHub1: p.clientViewViaHub1 != null ? p.clientViewViaHub1 : null,
            stockViewClient: p.stockViewClient != null ? p.stockViewClient : null,
            stockViewVessel: p.stockViewVessel != null ? p.stockViewVessel : null,
            stockViewStatus: typeof p.stockViewStatus === "string"
                ? (p.stockViewStatus === "blank" ? "released" : p.stockViewStatus)
                : "",
            vesselViewStatuses: Array.isArray(p.vesselViewStatuses)
                ? p.vesselViewStatuses.map((s) => (s === "blank" ? "released" : s))
                : [],
            stockViewStockItemId: typeof p.stockViewStockItemId === "string" ? p.stockViewStockItemId : "",
            stockViewDateOnStock: typeof p.stockViewDateOnStock === "string" ? p.stockViewDateOnStock : "",
            stockViewDaysOnStock: typeof p.stockViewDaysOnStock === "string" ? p.stockViewDaysOnStock : "",
            createDateFrom: typeof p.createDateFrom === "string" ? p.createDateFrom : "",
            createDateTo: typeof p.createDateTo === "string" ? p.createDateTo : "",
            daysRangeFrom: typeof p.daysRangeFrom === "string" ? p.daysRangeFrom : "",
            daysRangeTo: typeof p.daysRangeTo === "string" ? p.daysRangeTo : "",
            fetchAllStockList: p.fetchAllStockList === true,
            stockViewFilterSO: typeof p.stockViewFilterSO === "string" ? p.stockViewFilterSO : "",
            stockViewFilterSI: typeof p.stockViewFilterSI === "string" ? p.stockViewFilterSI : "",
            stockViewFilterSICombined: typeof p.stockViewFilterSICombined === "string" ? p.stockViewFilterSICombined : "",
            stockViewFilterDI: typeof p.stockViewFilterDI === "string" ? p.stockViewFilterDI : "",
            stockViewFilterPO: typeof p.stockViewFilterPO === "string" ? p.stockViewFilterPO : "",
            stockViewFilterReqNo: typeof p.stockViewFilterReqNo === "string" ? p.stockViewFilterReqNo : "",
            stockViewFilterWarehouseNew: typeof p.stockViewFilterWarehouseNew === "string" ? p.stockViewFilterWarehouseNew : "",
            stockViewSearchFilter: typeof p.stockViewSearchFilter === "string" ? p.stockViewSearchFilter : "",
            stockViewHasDestination: p.stockViewHasDestination === true,
            stockViewBrandIssue: p.stockViewBrandIssue === true,
            stockViewViaHub1: p.stockViewViaHub1 != null ? p.stockViewViaHub1 : null,
            stockViewViaHub2: p.stockViewViaHub2 != null ? p.stockViewViaHub2 : null,
            stockViewApDestination: p.stockViewApDestination != null ? p.stockViewApDestination : null,
            stockViewOrigin: typeof p.stockViewOrigin === "string"
                ? p.stockViewOrigin
                : (p.stockViewOrigin != null ? String(p.stockViewOrigin) : null),
            stockViewActiveFilter: typeof p.stockViewActiveFilter === "string" ? p.stockViewActiveFilter : "true",
            stockViewEmptyFilters: readStockEmptyFilters(p.stockViewEmptyFilters),
            sortOption: typeof p.sortOption === "string"
                ? (normalizeStockHubSortOption(p.sortOption) ?? p.sortOption)
                : "none",
            clientSortOption:
                p.clientSortOption === "none" ||
                    isStockHubSortOption(p.clientSortOption) ||
                    normalizeStockHubSortOption(p.clientSortOption) != null ||
                    p.clientSortOption === "effective_hub" ||
                    p.clientSortOption === "via_vessel" ||
                    p.clientSortOption === "status" ||
                    p.clientSortOption === "via_hub_status" ||
                    p.clientSortOption === "via_vessel_status" ||
                    p.clientSortOption === "via_vessel_via_hub_status"
                    ? (normalizeStockHubSortOption(p.clientSortOption) ?? p.clientSortOption)
                    : "none",
        };
    } catch {
        return null;
    }
}

function writePersistedStockViewEditState(state, storageKey = STOCK_VIEW_EDIT_STORAGE_KEY) {
    try {
        if (typeof sessionStorage === "undefined") return;
        sessionStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
        // ignore
    }
}

const defaultStockViewEditState = {
    activeTab: 0,
    stockViewPage: 1,
    clientViewPage: 1,
    vesselViewClient: null,
    vesselViewVessel: null,
    vesselViewStatuses: [],
    clientViewClient: null,
    clientViewStatuses: [],
    clientViewFilterType: "filter1",
    clientViewSearchClient: "",
    clientViewSearchVessel: "",
    clientViewVesselFilter: null,
    clientViewViaHub1: null,
    stockViewClient: null,
    stockViewVessel: null,
    stockViewStatus: "",
    stockViewStockItemId: "",
    stockViewDateOnStock: "",
    stockViewDaysOnStock: "",
    createDateFrom: "",
    createDateTo: "",
    daysRangeFrom: "",
    daysRangeTo: "",
    fetchAllStockList: false,
    stockViewFilterSO: "",
    stockViewFilterSI: "",
    stockViewFilterSICombined: "",
    stockViewFilterDI: "",
    stockViewFilterPO: "",
    stockViewFilterReqNo: "",
    stockViewFilterWarehouseNew: "",
    stockViewSearchFilter: "",
    stockViewHasDestination: false,
    stockViewBrandIssue: false,
    stockViewViaHub1: null,
    stockViewViaHub2: null,
    stockViewApDestination: null,
    stockViewOrigin: null,
    stockViewActiveFilter: "true",
    stockViewEmptyFilters: {},
    sortOption: "none",
    clientSortOption: "none",
};

export default function Stocks({ variant = "stocks" } = {}) {
    const storageKey = getStockViewStorageKey(variant);
    const sourcePage = variant === "main-db" ? "main-db" : "stocks";
    const isMainDb = variant === "main-db";
    const history = useHistory();
    const location = useLocation();
    // Selection of tab 0 spans several searches and survives edit + Back (in-memory store, spec 014)
    const stockViewSelectionScope = getStockSelectionScope(variant, 0);
    const [initialStockViewSelection] = useState(() => readStockSelection(stockViewSelectionScope));
    const [selectedRows, setSelectedRows] = useState(() => new Set(initialStockViewSelection.ids));
    // Row copies of the selected items, so they can be shown/edited/exported when they are not in the current search
    const [selectionSnapshots, setSelectionSnapshots] = useState(initialStockViewSelection.snapshots);
    // View selected items - filter table instead of modal
    const [isViewingSelected, setIsViewingSelected] = useState(
        initialStockViewSelection.isViewingSelected && initialStockViewSelection.ids.length > 0
    );
    // Rows loaded by id for View Selected (only when the ids filter is enabled), and their load state
    const [selectedViewRows, setSelectedViewRows] = useState([]);
    const [selectedViewStatus, setSelectedViewStatus] = useState("idle"); // idle | loading | ready | error | unsupported
    const [selectedViewMissingIds, setSelectedViewMissingIds] = useState([]);
    const [selectedViewErrorText, setSelectedViewErrorText] = useState("");
    const [selectedViewReloadKey, setSelectedViewReloadKey] = useState(0);
    const [isEditSelectedLoading, setIsEditSelectedLoading] = useState(false);
    // Merged PDF of the selected rows: { preset: "cipl" | "all", ids } while the modal is open
    const [mergePdfRequest, setMergePdfRequest] = useState(null);
    const [savedState] = useState(() => {
        const fromUrl = getStockViewFiltersFromSearch(location.search);
        if (fromUrl) {
            return {
                ...defaultStockViewEditState,
                activeTab: 0,
                ...fromUrl,
            };
        }
        return readPersistedStockViewEditState(storageKey) || defaultStockViewEditState;
    });
    const [activeTab, setActiveTab] = useState(isMainDb ? 0 : savedState.activeTab);

    const PAGE_SIZE = 40;

    // When true, API gets fetch_all=true; otherwise page-by-page (PAGE_SIZE)
    const [fetchAllStockList, setFetchAllStockList] = useState(Boolean(savedState.fetchAllStockList));

    // Pagination state for Stock View / Edit tab (activeTab === 0)
    const [stockViewPage, setStockViewPage] = useState(savedState.stockViewPage);

    // Pagination state for Client View tab (activeTab === 1)
    const [clientViewPage, setClientViewPage] = useState(savedState.clientViewPage);
    const [editingRowIds, setEditingRowIds] = useState(new Set());
    const [editingRowData, setEditingRowData] = useState({});

    const toast = useToast();
    const { saveWithDraft } = useSaveWithDraft();

    const {
        stockList,
        stockStatusOptions,
        isLoading,
        error,
        updateLoading,
        getStockList,
        total_count,
        total_pages,
        has_next,
        has_previous,
    } = useStock();

    const [sortOption, setSortOption] = useState(savedState.sortOption);
    const selectedRowsRef = useRef(selectedRows);
    selectedRowsRef.current = selectedRows;

    // Snapshot mode: the rows come from saved copies (ids filter off, ignored by the backend, or the load failed)
    const selectedViewUsesSnapshots =
        !STOCK_LIST_IDS_FILTER_ENABLED || selectedViewStatus === "unsupported" || selectedViewStatus === "error";
    const selectedViewLoading =
        isViewingSelected &&
        STOCK_LIST_IDS_FILTER_ENABLED &&
        (selectedViewStatus === "idle" || selectedViewStatus === "loading");
    // Selected ids the server did not return (only known when the ids filter works)
    const stockViewMissingIds = useMemo(
        () => (selectedViewStatus === "ready" ? selectedViewMissingIds.filter((id) => selectedRows.has(id)) : []),
        [selectedViewStatus, selectedViewMissingIds, selectedRows]
    );

    // All selected items (all searches, pick order): fetched rows > loaded rows > saved copies; missing ids left out
    const stockViewSelectedResolved = useMemo(() => {
        const missing = new Set(stockViewMissingIds);
        let ids = Array.from(selectedRows).filter((id) => !missing.has(id));
        if (selectedViewRows.length > 0 && isApiDrivenStockSortOption(sortOption)) {
            // Keep the server order of the rows loaded by id
            const fetchedOrder = selectedViewRows.map((row) => row.id).filter((id) => ids.includes(id));
            const fetchedSet = new Set(fetchedOrder);
            ids = [...fetchedOrder, ...ids.filter((id) => !fetchedSet.has(id))];
        }
        return resolveSelectedItems(ids, { loaded: stockList, fetched: selectedViewRows, snapshots: selectionSnapshots });
    }, [selectedRows, stockViewMissingIds, selectedViewRows, sortOption, stockList, selectionSnapshots]);
    const stockViewSelectedItems = stockViewSelectedResolved.items;
    const stockViewSkippedCount = stockViewMissingIds.length + stockViewSelectedResolved.missingIds.length;

    // Only set while View Selected is on, so ticking a checkbox does not change dependent memo/callback identities
    const stockViewViewItems = isViewingSelected && selectedRows.size > 0 ? stockViewSelectedItems : null;

    const shippingOrdersFromStock = useMemo(
        () => collectShippingOrdersFromStockItems(
            stockViewViewItems ? [...stockList, ...stockViewViewItems] : stockList
        ),
        [stockList, stockViewViewItems]
    );

    // Filters - separate for each view (initialized from sessionStorage so they persist across navigation)
    const [vesselViewClient, setVesselViewClient] = useState(savedState.vesselViewClient);
    const [vesselViewVessel, setVesselViewVessel] = useState(savedState.vesselViewVessel);
    const [vesselViewStatuses, setVesselViewStatuses] = useState(() => new Set(savedState.vesselViewStatuses));

    // By Client view filters
    const [clientViewClient, setClientViewClient] = useState(savedState.clientViewClient);
    const [clientViewStatuses, setClientViewStatuses] = useState(() => new Set(savedState.clientViewStatuses));
    const [clientViewFilterType, setClientViewFilterType] = useState(savedState.clientViewFilterType);
    // Selection of tab 1 (view for clients): own scope, spans several searches, survives edit + Back (spec 014)
    const clientViewSelectionScope = getStockSelectionScope(variant, 1);
    const [initialClientViewSelection] = useState(() => readStockSelection(clientViewSelectionScope));
    const [clientViewSelectedRows, setClientViewSelectedRows] = useState(() => new Set(initialClientViewSelection.ids));
    const [clientSelectionSnapshots, setClientSelectionSnapshots] = useState(initialClientViewSelection.snapshots);
    const [clientIsViewingSelected, setClientIsViewingSelected] = useState(
        initialClientViewSelection.isViewingSelected && initialClientViewSelection.ids.length > 0
    );
    const [clientSelectedViewRows, setClientSelectedViewRows] = useState([]);
    const [clientSelectedViewStatus, setClientSelectedViewStatus] = useState("idle"); // idle | loading | ready | error | unsupported
    const [clientSelectedViewMissingIds, setClientSelectedViewMissingIds] = useState([]);
    const [clientSelectedViewErrorText, setClientSelectedViewErrorText] = useState("");
    const [clientSelectedViewReloadKey, setClientSelectedViewReloadKey] = useState(0);
    const clientViewSelectedRowsRef = useRef(clientViewSelectedRows);
    clientViewSelectedRowsRef.current = clientViewSelectedRows;
    const [clientViewSearchClient, setClientViewSearchClient] = useState(savedState.clientViewSearchClient);
    const [clientViewSearchVessel, setClientViewSearchVessel] = useState(savedState.clientViewSearchVessel);
    const [clientViewVesselFilter, setClientViewVesselFilter] = useState(savedState.clientViewVesselFilter);
    const [clientViewViaHub1, setClientViewViaHub1] = useState(savedState.clientViewViaHub1);

    // State to control filters section visibility - default to open
    const [showFilters, setShowFilters] = useState(!isMainDb);
    const [createDateFrom, setCreateDateFrom] = useState(savedState.createDateFrom || "");
    const [createDateTo, setCreateDateTo] = useState(savedState.createDateTo || "");
    const [daysRangeFrom, setDaysRangeFrom] = useState(savedState.daysRangeFrom || "");
    const [daysRangeTo, setDaysRangeTo] = useState(savedState.daysRangeTo || "");
    const { isOpen: isCreateDateModalOpen, onOpen: onCreateDateModalOpen, onClose: onCreateDateModalClose } = useDisclosure();
    const {
        isOpen: isSelectedTotalsModalOpen,
        onOpen: onSelectedTotalsModalOpen,
        onClose: onSelectedTotalsModalClose,
    } = useDisclosure();
    const { isOpen: isDaysRangeModalOpen, onOpen: onDaysRangeModalOpen, onClose: onDaysRangeModalClose } = useDisclosure();
    const {
        isOpen: isPdfPreviewOpen,
        onOpen: onPdfPreviewOpen,
        onClose: onPdfPreviewClose,
    } = useDisclosure();
    const [pdfPreviewUrl, setPdfPreviewUrl] = useState(null);
    const [pdfPreviewTitle, setPdfPreviewTitle] = useState("");
    const [pdfDownloadFilePrefix, setPdfDownloadFilePrefix] = useState("");
    const [isPdfPreviewLoading, setIsPdfPreviewLoading] = useState(false);
    const [isLoadingAttachment, setIsLoadingAttachment] = useState(false);
    const pdfPreviewBlobUrlRef = useRef(null);
    const pdfPreviewIframeRef = useRef(null);
    const pdfDocRef = useRef(null);

    // Stock View / Edit tab filters
    const [stockViewClient, setStockViewClient] = useState(savedState.stockViewClient);
    const [stockViewVessel, setStockViewVessel] = useState(savedState.stockViewVessel);
    const [stockViewStatus, setStockViewStatus] = useState(savedState.stockViewStatus);
    const [stockViewStockItemId, setStockViewStockItemId] = useState(savedState.stockViewStockItemId);
    const [stockViewDateOnStock, setStockViewDateOnStock] = useState(savedState.stockViewDateOnStock);
    const [stockViewDaysOnStock, setStockViewDaysOnStock] = useState(savedState.stockViewDaysOnStock);
    const [stockViewFilterSO, setStockViewFilterSO] = useState(savedState.stockViewFilterSO);
    const [stockViewFilterSI, setStockViewFilterSI] = useState(savedState.stockViewFilterSI);
    const [stockViewFilterSICombined, setStockViewFilterSICombined] = useState(savedState.stockViewFilterSICombined);
    const [stockViewFilterDI, setStockViewFilterDI] = useState(savedState.stockViewFilterDI);
    const [stockViewFilterPO, setStockViewFilterPO] = useState(savedState.stockViewFilterPO);
    const [stockViewFilterReqNo, setStockViewFilterReqNo] = useState(savedState.stockViewFilterReqNo);
    const [stockViewFilterWarehouseNew, setStockViewFilterWarehouseNew] = useState(savedState.stockViewFilterWarehouseNew);
    const [stockViewSearchFilter, setStockViewSearchFilter] = useState(savedState.stockViewSearchFilter);
    const [stockViewHasDestination, setStockViewHasDestination] = useState(Boolean(savedState.stockViewHasDestination));
    const [stockViewBrandIssue, setStockViewBrandIssue] = useState(Boolean(savedState.stockViewBrandIssue));
    const [stockViewViaHub1, setStockViewViaHub1] = useState(savedState.stockViewViaHub1);
    const [stockViewViaHub2, setStockViewViaHub2] = useState(savedState.stockViewViaHub2);
    const [stockViewApDestination, setStockViewApDestination] = useState(savedState.stockViewApDestination);
    const [stockViewOrigin, setStockViewOrigin] = useState(savedState.stockViewOrigin);
    const [stockViewActiveFilter, setStockViewActiveFilter] = useState(savedState.stockViewActiveFilter);
    const [stockViewEmptyFilters, setStockViewEmptyFilters] = useState(
        () => readStockEmptyFilters(savedState.stockViewEmptyFilters)
    );
    const [textFilterResetKey, setTextFilterResetKey] = useState(0);
    const stockViewStatusFilterOptions = useMemo(
        () => getStatusOptionsForActiveFilter(stockStatusOptions, stockViewActiveFilter),
        [stockStatusOptions, stockViewActiveFilter]
    );
    const [clientSortOption, setClientSortOption] = useState(savedState.clientSortOption || "none");

    useEffect(() => {
        const fromUrl = getStockViewFiltersFromSearch(location.search);
        if (!fromUrl) return;
        setActiveTab(0);
        setShowFilters(true);
        setStockViewPage(1);
        // A search arriving from a link ends View Selected (spec 014)
        setIsViewingSelected(false);
        if (fromUrl.stockViewStockItemId != null) setStockViewStockItemId(fromUrl.stockViewStockItemId);
        if (fromUrl.stockViewVessel != null) setStockViewVessel(fromUrl.stockViewVessel);
        if (fromUrl.stockViewActiveFilter != null) setStockViewActiveFilter(fromUrl.stockViewActiveFilter);
        history.replace({ pathname: location.pathname, state: location.state || {} });
    }, [history, location.pathname, location.search, location.state]);

    // Persist filter and pagination state so it survives navigation (e.g. edit item then back)
    useEffect(() => {
        writePersistedStockViewEditState({
            activeTab,
            stockViewPage,
            clientViewPage,
            vesselViewClient,
            vesselViewVessel,
            vesselViewStatuses: Array.from(vesselViewStatuses),
            clientViewClient,
            clientViewStatuses: Array.from(clientViewStatuses),
            clientViewFilterType,
            clientViewSearchClient,
            clientViewSearchVessel,
            clientViewVesselFilter,
            clientViewViaHub1,
            stockViewClient,
            stockViewVessel,
            stockViewStatus,
            stockViewStockItemId,
            stockViewDateOnStock,
            stockViewDaysOnStock,
            createDateFrom,
            createDateTo,
            daysRangeFrom,
            daysRangeTo,
            fetchAllStockList,
            stockViewFilterSO,
            stockViewFilterSI,
            stockViewFilterSICombined,
            stockViewFilterDI,
            stockViewFilterPO,
            stockViewFilterReqNo,
            stockViewFilterWarehouseNew,
            stockViewSearchFilter,
            stockViewHasDestination,
            stockViewBrandIssue,
            stockViewViaHub1,
            stockViewViaHub2,
            stockViewApDestination,
            stockViewOrigin,
            stockViewActiveFilter,
            stockViewEmptyFilters,
            sortOption,
            clientSortOption,
        }, storageKey);
    }, [storageKey, activeTab, stockViewPage, clientViewPage, vesselViewClient, vesselViewVessel, vesselViewStatuses, clientViewClient, clientViewStatuses, clientViewFilterType, clientViewSearchClient, clientViewSearchVessel, clientViewVesselFilter, clientViewViaHub1, stockViewClient, stockViewVessel, stockViewStatus, stockViewStockItemId, stockViewDateOnStock, stockViewDaysOnStock, createDateFrom, createDateTo, daysRangeFrom, daysRangeTo, fetchAllStockList, stockViewFilterSO, stockViewFilterSI, stockViewFilterSICombined, stockViewFilterDI, stockViewFilterPO, stockViewFilterReqNo, stockViewFilterWarehouseNew, stockViewSearchFilter, stockViewHasDestination, stockViewBrandIssue, stockViewViaHub1, stockViewViaHub2, stockViewApDestination, stockViewOrigin, stockViewActiveFilter, stockViewEmptyFilters, sortOption, clientSortOption]);

    // Keep the in-memory selection store in step with the tab 0 selection (survives edit page + Back, gone on reload)
    useEffect(() => {
        writeStockSelection(stockViewSelectionScope, {
            ids: Array.from(selectedRows),
            snapshots: selectionSnapshots,
            isViewingSelected,
        });
    }, [stockViewSelectionScope, selectedRows, selectionSnapshots, isViewingSelected]);

    // Refresh the saved copies of selected items whenever a list loads
    useEffect(() => {
        setSelectionSnapshots((prev) =>
            refreshSnapshots({ ids: Array.from(selectedRowsRef.current), snapshots: prev, isViewingSelected: false }, stockList).snapshots
        );
    }, [stockList]);

    // View Selected: load the selected ids across searches (ids filter) or use the saved copies (filter off)
    useEffect(() => {
        if (!isViewingSelected) {
            setSelectedViewRows((prev) => (prev.length > 0 ? [] : prev));
            setSelectedViewMissingIds((prev) => (prev.length > 0 ? [] : prev));
            setSelectedViewStatus("idle");
            return undefined;
        }
        if (!STOCK_LIST_IDS_FILTER_ENABLED) return undefined;
        let cancelled = false;
        setSelectedViewStatus("loading");
        loadStockItemsByIds({
            ids: Array.from(selectedRowsRef.current),
            fetchPage: getStockListApi,
            sortBy: mapStockSortOptionToApiSortBy(sortOption),
        })
            .then((result) => {
                if (cancelled) return;
                setSelectedViewRows(result.rows);
                setSelectionSnapshots((prev) =>
                    refreshSnapshots({ ids: Array.from(selectedRowsRef.current), snapshots: prev, isViewingSelected: false }, result.rows).snapshots
                );
                if (result.unsupported) {
                    setSelectedViewMissingIds([]);
                    setSelectedViewStatus("unsupported");
                } else if (result.errors.length > 0) {
                    setSelectedViewMissingIds([]);
                    setSelectedViewErrorText(describeStockLoadErrors(result.errors));
                    setSelectedViewStatus("error");
                } else {
                    setSelectedViewMissingIds(result.missingIds);
                    setSelectedViewStatus("ready");
                }
            })
            .catch(() => {
                if (cancelled) return;
                setSelectedViewErrorText("");
                setSelectedViewStatus("error");
            });
        return () => {
            cancelled = true;
        };
    }, [isViewingSelected, selectedViewReloadKey, sortOption]);

    // Tab 1 (view for clients) selection: same approach as tab 0 above, own scope and own View Selected state
    const clientSelectedViewUsesSnapshots =
        !STOCK_LIST_IDS_FILTER_ENABLED || clientSelectedViewStatus === "unsupported" || clientSelectedViewStatus === "error";
    const clientSelectedViewLoading =
        clientIsViewingSelected &&
        STOCK_LIST_IDS_FILTER_ENABLED &&
        (clientSelectedViewStatus === "idle" || clientSelectedViewStatus === "loading");
    const clientViewMissingIds = useMemo(
        () => (clientSelectedViewStatus === "ready" ? clientSelectedViewMissingIds.filter((id) => clientViewSelectedRows.has(id)) : []),
        [clientSelectedViewStatus, clientSelectedViewMissingIds, clientViewSelectedRows]
    );
    // All selected items (all searches, pick order): fetched rows > loaded rows > saved copies; missing ids left out
    const clientViewSelectedResolved = useMemo(() => {
        const missing = new Set(clientViewMissingIds);
        let ids = Array.from(clientViewSelectedRows).filter((id) => !missing.has(id));
        if (clientSelectedViewRows.length > 0 && isApiDrivenStockSortOption(clientSortOption)) {
            // Keep the server order of the rows loaded by id
            const fetchedOrder = clientSelectedViewRows.map((row) => row.id).filter((id) => ids.includes(id));
            const fetchedSet = new Set(fetchedOrder);
            ids = [...fetchedOrder, ...ids.filter((id) => !fetchedSet.has(id))];
        }
        return resolveSelectedItems(ids, { loaded: stockList, fetched: clientSelectedViewRows, snapshots: clientSelectionSnapshots });
    }, [clientViewSelectedRows, clientViewMissingIds, clientSelectedViewRows, clientSortOption, stockList, clientSelectionSnapshots]);
    const clientViewSelectedItems = clientViewSelectedResolved.items;
    const clientViewSkippedCount = clientViewMissingIds.length + clientViewSelectedResolved.missingIds.length;
    // Only set while View Selected is on, so ticking a checkbox does not change dependent callback identities
    const clientViewViewItems = clientIsViewingSelected && clientViewSelectedRows.size > 0 ? clientViewSelectedItems : null;
    const clientViewShippingOrders = useMemo(
        () => (clientIsViewingSelected
            ? collectShippingOrdersFromStockItems([...stockList, ...(clientViewViewItems || [])])
            : shippingOrdersFromStock),
        [clientIsViewingSelected, stockList, clientViewViewItems, shippingOrdersFromStock]
    );

    useEffect(() => {
        writeStockSelection(clientViewSelectionScope, {
            ids: Array.from(clientViewSelectedRows),
            snapshots: clientSelectionSnapshots,
            isViewingSelected: clientIsViewingSelected,
        });
    }, [clientViewSelectionScope, clientViewSelectedRows, clientSelectionSnapshots, clientIsViewingSelected]);

    useEffect(() => {
        setClientSelectionSnapshots((prev) =>
            refreshSnapshots({ ids: Array.from(clientViewSelectedRowsRef.current), snapshots: prev, isViewingSelected: false }, stockList).snapshots
        );
    }, [stockList]);

    useEffect(() => {
        if (!clientIsViewingSelected) {
            setClientSelectedViewRows((prev) => (prev.length > 0 ? [] : prev));
            setClientSelectedViewMissingIds((prev) => (prev.length > 0 ? [] : prev));
            setClientSelectedViewStatus("idle");
            return undefined;
        }
        if (!STOCK_LIST_IDS_FILTER_ENABLED) return undefined;
        let cancelled = false;
        setClientSelectedViewStatus("loading");
        loadStockItemsByIds({
            ids: Array.from(clientViewSelectedRowsRef.current),
            fetchPage: getStockListApi,
            sortBy: mapStockSortOptionToApiSortBy(clientSortOption),
        })
            .then((result) => {
                if (cancelled) return;
                setClientSelectedViewRows(result.rows);
                setClientSelectionSnapshots((prev) =>
                    refreshSnapshots({ ids: Array.from(clientViewSelectedRowsRef.current), snapshots: prev, isViewingSelected: false }, result.rows).snapshots
                );
                if (result.unsupported) {
                    setClientSelectedViewMissingIds([]);
                    setClientSelectedViewStatus("unsupported");
                } else if (result.errors.length > 0) {
                    setClientSelectedViewMissingIds([]);
                    setClientSelectedViewErrorText(describeStockLoadErrors(result.errors));
                    setClientSelectedViewStatus("error");
                } else {
                    setClientSelectedViewMissingIds(result.missingIds);
                    setClientSelectedViewStatus("ready");
                }
            })
            .catch(() => {
                if (cancelled) return;
                setClientSelectedViewErrorText("");
                setClientSelectedViewStatus("error");
            });
        return () => {
            cancelled = true;
        };
    }, [clientIsViewingSelected, clientSelectedViewReloadKey, clientSortOption]);

    // Dimensions modal state
    const { isOpen: isDimensionsModalOpen, onOpen: onDimensionsModalOpen, onClose: onDimensionsModalClose } = useDisclosure();
    const [selectedDimensions, setSelectedDimensions] = useState([]);
    const [selectedDimensionTotals, setSelectedDimensionTotals] = useState({});
    const [stockReportHistoryContext, setStockReportHistoryContext] = useState(null);
    const { openGallery, galleryModal } = useStockAttachmentsGallery();
    const onPreviewAll = useEventCallback(openGallery);
    const onOpenDimensions = useEventCallback((item) => {
        setSelectedDimensions(item.dimensions || []);
        setSelectedDimensionTotals({
            courier: item.total_cw_courier,
            road: item.total_cw_road,
            lcl: item.total_cw_lcl,
        });
        onDimensionsModalOpen();
    });
    const onOpenPreviousReports = useEventCallback((entries, stockItemId) => {
        setStockReportHistoryContext({ entries, stockItemId });
    });

    const { clients, vessels, suppliers: vendors, destinations, currencies } = useMasterData();
    const { vesselOptions: clientViewVesselOptions, isLoadingVessels: isLoadingClientViewVessels } =
        useClientVesselFilterOptions(clientViewClient, clientViewVesselFilter, vessels);
    const { vesselOptions: vesselViewVesselOptions, isLoadingVessels: isLoadingVesselViewVessels } =
        useClientVesselFilterOptions(vesselViewClient, vesselViewVessel, vessels);
    // Selected Stock View / Edit filters, sent to /api/stock/list/options so each dropdown only
    // lists values that exist for the other selected filters (e.g. vessels of the chosen client).
    const stockViewOptionFilters = {
        client_id: typeof stockViewClient === "object" && stockViewClient
            ? (stockViewClient.id ?? stockViewClient.value)
            : stockViewClient,
        vessel_id: typeof stockViewVessel === "object" && stockViewVessel
            ? (stockViewVessel.id ?? stockViewVessel.value)
            : stockViewVessel,
        so_id: stockViewFilterSO ? String(stockViewFilterSO).replace(/\D/g, "") : "",
        active: resolveStockListActiveParam(stockViewActiveFilter),
        stock_status: vesselViewStatuses.size > 0
            ? Array.from(vesselViewStatuses)
            : stockViewStatus,
        narvi_stock_via_hub1: resolveStockLocationOptionId(stockViewViaHub1),
        narvi_stock_via_hub2: resolveStockLocationOptionId(stockViewViaHub2),
        narvi_stock_ap_destination: resolveStockLocationOptionId(stockViewApDestination),
        warehouse_new: stockViewFilterWarehouseNew,
        origin_text: stockViewOrigin ? normalizeStockOriginHubText(stockViewOrigin) : "",
        si_number: stockViewFilterSI,
        si_combined: stockViewFilterSICombined,
        di_no: stockViewFilterDI,
        po_text: stockViewFilterPO,
        req_no: stockViewFilterReqNo,
        stock_item_id: stockViewStockItemId,
    };
    const {
        destinationOptions: stockDestinationOptions,
        viaHub1Options: stockViaHub1Options,
        viaHub2Options: stockViaHub2Options,
        narviApDestinationOptions: stockNarviApDestinationOptions,
        originTextOptions: stockOriginTextOptions,
        clientFilterOptions,
        vesselFilterOptions,
        isLoading: isLoadingDestinationOptions,
        setQDestination,
        setQViaHub1,
        setQViaHub2,
        setQNarviApDestination,
        setQOriginText,
        setExtraQuery,
    } = useStockDestinationOptions(stockViewOptionFilters);
    // Inline row edit assigns hubs and AP destinations, so it needs every location, not the filter-narrowed lists above
    const {
        viaHub1Options: editViaHub1Options,
        viaHub2Options: editViaHub2Options,
        apDestinationOptions: editApDestinationOptions,
        isLoadingHubs: isLoadingEditHubs,
        setQViaHub1: setQEditViaHub1,
        setQViaHub2: setQEditViaHub2,
        setQApDestination: setQEditApDestination,
    } = useStockHubOptions({ enabled: editingRowIds.size > 0 });
    const { pinOption, seedOption, getOptionsForValue, findOptionById } = useStockListOptionPins();

    const resolveOriginOptionId = useCallback((stock) => {
        const rawText = stock?.origin_text;
        if (rawText == null || rawText === false || rawText === "") return null;

        const asId = resolveStockLocationOptionId(rawText);
        if (asId != null) return asId;

        const text = normalizeStockOriginHubText(
            getStockLocationOptionName(rawText) || String(rawText)
        );
        if (!text) return null;

        const match = stockOriginTextOptions.find(
            (o) => normalizeStockOriginHubText(o.name || "") === text
        );
        return match ? match.id : null;
    }, [stockOriginTextOptions]);

    const stockViewOriginFilterId = useMemo(() => {
        const text = stockViewOrigin ? normalizeStockOriginHubText(stockViewOrigin) : "";
        if (!text) return null;
        const match = getOptionsForValue("origin", stockOriginTextOptions, null).find(
            (o) => normalizeStockOriginHubText(o.name || "") === text
        );
        return match?.id != null ? match.id : null;
    }, [stockViewOrigin, stockOriginTextOptions, getOptionsForValue]);

    useEffect(() => {
        if (stockViewOriginFilterId == null) return;
        const match = findOptionById("origin", stockOriginTextOptions, stockViewOriginFilterId);
        if (match) pinOption("origin", match);
    }, [stockViewOriginFilterId, stockOriginTextOptions, findOptionById, pinOption]);

    const seedLocationPinsFromItem = useCallback((item, rowData) => {
        seedOption(
            "viaHub1",
            rowData.narvi_stock_via_hub1_id,
            getStockViaHub1Display(item)
        );
        seedOption(
            "viaHub2",
            rowData.narvi_stock_via_hub2_id,
            getStockViaHub2Display(item)
        );
        seedOption(
            "apDestination",
            rowData.narvi_stock_ap_destination_id,
            formatStockDestinationDisplay(item, "ap")
        );
        seedOption(
            "destination",
            rowData.narvi_stock_destination_id,
            getStockDestinationDisplay(item)
        );
        seedOption("origin", rowData.origin_id, rowData.origin_text);
    }, [seedOption]);

    const textColor = useColorModeValue("gray.700", "white");
    const tableHeaderBg = useColorModeValue("gray.50", "gray.700");
    const tableRowBg = useColorModeValue("white", "gray.800");
    const tableRowBgAlt = useColorModeValue("gray.50", "gray.700");
    const tableRowHoverBg = useColorModeValue("gray.100", "gray.700");
    // StockDB Main table styling mirrors the Shipping Orders table
    const mainDbRowBgAlt = useColorModeValue("gray.50", "whiteAlpha.50");
    const mainDbRowHoverBg = useColorModeValue("blue.50", "blue.900");
    const mainDbHeaderColor = useColorModeValue("gray.500", "gray.400");
    const tableBorderColor = useColorModeValue("gray.200", "whiteAlpha.200");
    const tableTextColor = useColorModeValue("gray.600", "gray.300");
    const tableTextColorSecondary = useColorModeValue("gray.500", "gray.400");
    const stickyEdgeShadow = useColorModeValue(
        "inset -1px 0 0 var(--chakra-colors-gray-200)",
        "inset -1px 0 0 var(--chakra-colors-whiteAlpha-200)"
    );
    const inputBg = useColorModeValue("gray.100", "gray.800");
    const inputText = useColorModeValue("gray.700", "gray.100");
    const borderColor = useColorModeValue("gray.200", "gray.700");
    const cardBg = useColorModeValue("white", "navy.800");
    const sortInfoBg = useColorModeValue("blue.50", "blue.900");
    const sortInfoBorder = useColorModeValue("blue.200", "blue.700");
    const emptyPanelIconColor = useColorModeValue("gray.400", "gray.500");
    const orangeBannerBg = useColorModeValue("orange.400", "orange.600");
    const modalMutedIconColor = useColorModeValue("gray.400", "gray.600");
    const dimFocusBorder = useColorModeValue("blue.300", "blue.500");
    const dimSummaryTitleColor = useColorModeValue("blue.700", "blue.200");
    const dimSummaryLabelColor = useColorModeValue("blue.600", "blue.300");

    // StockDB Main: same header/cell look as the Shipping Orders table (no vertical lines)
    const headerProps = useMemo(() => ({
        borderRight: isMainDb ? "0" : "1px",
        borderColor: tableBorderColor,
        py: isMainDb ? 3 : "12px",
        px: isMainDb ? 4 : "16px",
        fontSize: isMainDb ? "11px" : "12px",
        fontWeight: "600",
        letterSpacing: isMainDb ? "0.06em" : undefined,
        color: isMainDb ? mainDbHeaderColor : "#000000",
        textTransform: "uppercase",
        whiteSpace: "nowrap",
        maxW: "240px",
        overflow: "hidden",
        textOverflow: "ellipsis",
    }), [tableBorderColor, mainDbHeaderColor, isMainDb]);
    const cellProps = useMemo(() => ({
        borderRight: isMainDb ? "0" : "1px",
        borderColor: tableBorderColor,
        py: isMainDb ? 3 : "12px",
        px: isMainDb ? 4 : "16px",
        whiteSpace: "nowrap",
        maxW: "240px",
        overflow: "hidden",
        textOverflow: "ellipsis",
        color: "inherit",
    }), [tableBorderColor, isMainDb]);
    const cellText = STOCK_CELL_TEXT_PROPS;

    const stockViewStickyBodyProps = useMemo(() => {
        const widths = [48, 220, 300, 260];
        const left = [0, 48, 268, 568];
        return [0, 1, 2, 3].map((colIndex) => ({
            position: "sticky",
            left: `${left[colIndex]}px`,
            zIndex: 1,
            minW: `${widths[colIndex]}px`,
            w: `${widths[colIndex]}px`,
            maxW: colIndex === 1 ? undefined : `${widths[colIndex]}px`,
            ...(colIndex === 3 ? { boxShadow: stickyEdgeShadow } : {}),
        }));
    }, [stickyEdgeShadow]);
    const stockViewStickyHeaderProps = useMemo(() => {
        const widths = [48, 220, 300, 260];
        const left = [0, 48, 268, 568];
        return [0, 1, 2, 3].map((colIndex) => ({
            position: "sticky",
            left: `${left[colIndex]}px`,
            zIndex: 4,
            minW: `${widths[colIndex]}px`,
            w: `${widths[colIndex]}px`,
            maxW: colIndex === 1 ? undefined : `${widths[colIndex]}px`,
            top: 0,
            bg: tableHeaderBg,
            ...(colIndex === 3 ? { boxShadow: stickyEdgeShadow } : {}),
        }));
    }, [stickyEdgeShadow, tableHeaderBg]);

    const getStockViewStickyProps = (colIndex, isHeader = false) => {
        if (colIndex < 0 || colIndex > 3) return {};
        const widths = [48, 220, 300, 260];
        const left = [0, 48, 268, 568];
        return {
            position: "sticky",
            left: `${left[colIndex]}px`,
            zIndex: isHeader ? 4 : 1,
            minW: `${widths[colIndex]}px`,
            w: `${widths[colIndex]}px`,
            maxW: colIndex === 1 ? undefined : `${widths[colIndex]}px`,
            ...(isHeader ? { top: 0, bg: tableHeaderBg } : {}),
            ...(colIndex === 3 ? { boxShadow: stickyEdgeShadow } : {}),
        };
    };
    const stockTableLoading = (
        <Center w="100%" minH="400px" py="80px">
            <VStack spacing="3">
                <Spinner size="lg" color="#1c4a95" />
                <Text fontSize="sm" color={tableTextColorSecondary}>Loading stock list...</Text>
            </VStack>
        </Center>
    );

    const filterDebounceRef = useRef(null);
    const [apiFetchTrigger, setApiFetchTrigger] = useState(0);
    const commitTextFilter = useEventCallback((setter, next) => {
        setter(next);
        setIsViewingSelected(false);
        setStockViewPage(1);
        setClientViewPage(1);
        setApiFetchTrigger((t) => t + 1);
    });

    // Free-text (partial match) input for text-valued Stock View filters (SO, SI, DI, PO, Req No, ...).
    const renderStockViewTextFilter = ({ value, placeholder, setter }) => (
        <Box w="220px" minW="200px">
            <DebouncedTextFilterInput
                key={textFilterResetKey}
                value={value}
                onChange={(next) => commitTextFilter(setter, next)}
                placeholder={placeholder}
                bg={inputBg}
                color={inputText}
                borderColor={borderColor}
                showAdjacentClear
                clearAriaLabel={`Clear ${placeholder} filter`}
                pl="8"
            />
        </Box>
    );

    const requestStockListRefresh = useEventCallback(() => {
        if (activeTab === 0) {
            setIsViewingSelected(false);
        } else {
            setClientIsViewingSelected(false);
        }
        setStockViewPage(1);
        setClientViewPage(1);
        setApiFetchTrigger((t) => t + 1);
    });

    const hasStockViewFilters = Boolean(
        stockViewStockItemId ||
        stockViewClient ||
        stockViewVessel ||
        stockViewStatus ||
        stockViewDateOnStock ||
        stockViewDaysOnStock ||
        stockViewViaHub1 ||
        stockViewViaHub2 ||
        stockViewApDestination ||
        stockViewOrigin ||
        stockViewFilterSO ||
        stockViewFilterSI ||
        stockViewFilterSICombined ||
        stockViewFilterDI ||
        stockViewFilterPO ||
        stockViewFilterReqNo ||
        stockViewFilterWarehouseNew ||
        stockViewSearchFilter ||
        stockViewHasDestination ||
        stockViewBrandIssue ||
        createDateFrom ||
        createDateTo ||
        daysRangeFrom ||
        daysRangeTo ||
        vesselViewStatuses.size > 0 ||
        Object.keys(stockViewEmptyFilters).length > 0
    );

    const clearStockViewFilters = useEventCallback(() => {
        setStockViewStockItemId("");
        setStockViewClient(null);
        setStockViewVessel(null);
        setStockViewStatus("");
        setStockViewDateOnStock("");
        setStockViewDaysOnStock("");
        setCreateDateFrom("");
        setCreateDateTo("");
        setDaysRangeFrom("");
        setDaysRangeTo("");
        setStockViewViaHub1(null);
        setStockViewViaHub2(null);
        setStockViewApDestination(null);
        setStockViewOrigin(null);
        setStockViewFilterSO("");
        setStockViewFilterSI("");
        setStockViewFilterSICombined("");
        setStockViewFilterDI("");
        setStockViewFilterPO("");
        setStockViewFilterReqNo("");
        setStockViewFilterWarehouseNew("");
        setStockViewSearchFilter("");
        setStockViewHasDestination(false);
        setStockViewBrandIssue(false);
        setVesselViewStatuses(new Set());
        setStockViewEmptyFilters({});
        setTextFilterResetKey((key) => key + 1);
        requestStockListRefresh();
    });

    const hasClientViewFilters = Boolean(
        clientViewClient ||
        clientViewVesselFilter ||
        clientViewViaHub1 ||
        clientViewSearchClient ||
        clientViewSearchVessel ||
        createDateFrom ||
        createDateTo ||
        clientViewStatuses.size > 0
    );

    const clearClientViewFilters = useEventCallback(() => {
        setClientViewClient(null);
        setClientViewVesselFilter(null);
        setClientViewViaHub1(null);
        setClientViewSearchClient("");
        setClientViewSearchVessel("");
        setCreateDateFrom("");
        setCreateDateTo("");
        setClientViewStatuses(new Set());
        requestStockListRefresh();
    });

    const handleColumnEmptyFilter = useEventCallback((param, mode) => {
        const presence = mode === "empty" || mode === "not_empty" ? mode : "";
        setStockViewEmptyFilters((prev) => {
            const next = { ...prev };
            if (presence) next[param] = presence;
            else delete next[param];
            return next;
        });
        if (!presence) return;
        switch (param) {
            case "vessel_id":
                setStockViewVessel(null);
                break;
            case "client_id":
                setStockViewClient(null);
                break;
            case "stock_status":
                setStockViewStatus("");
                setVesselViewStatuses(new Set());
                break;
            case "so_id":
                setStockViewFilterSO("");
                break;
            case "si_number":
                setStockViewFilterSI("");
                break;
            case "si_combined":
                setStockViewFilterSICombined("");
                break;
            case "di_no":
                setStockViewFilterDI("");
                break;
            case "po_text":
                setStockViewFilterPO("");
                break;
            case "req_no":
                setStockViewFilterReqNo("");
                break;
            case "warehouse_new":
                setStockViewFilterWarehouseNew("");
                break;
            case "origin_text":
                setStockViewOrigin(null);
                break;
            case "date_on_stock":
                setStockViewDateOnStock("");
                setCreateDateFrom("");
                setCreateDateTo("");
                setStockViewDaysOnStock("");
                setDaysRangeFrom("");
                setDaysRangeTo("");
                break;
            case "via_hub":
                setStockViewViaHub1(null);
                break;
            case "via_hub2":
                setStockViewViaHub2(null);
                break;
            case "ap_destination_new":
                setStockViewApDestination(null);
                break;
            case "destination_new":
                setStockViewHasDestination(false);
                break;
            case "stock_item_id":
                setStockViewStockItemId("");
                break;
            default:
                break;
        }
    });

    const currentApiPage = activeTab === 0 ? stockViewPage : clientViewPage;

    // Build API params from current tab's filters (stored in ref for use in fetch effect)
    // Normalize SO Number input to numeric so_id (e.g. "SO-123" -> "123")
    const normalizeSoNumber = (value) => {
        if (!value) return "";
        const digits = String(value).replace(/\D/g, "");
        return digits;
    };

    // Fetch all is only allowed when at least one non-default filter is active
    const canFetchAllStockList = useMemo(() => {
        const hasId = (val) => {
            if (val == null || val === "" || val === false) return false;
            if (typeof val === "object") return val.id != null && val.id !== "";
            return true;
        };
        if (activeTab === 0) {
            return stockListHasSearchFilters({
                client_id: hasId(stockViewClient) || hasId(vesselViewClient) ? 1 : undefined,
                vessel_id: hasId(stockViewVessel) || hasId(vesselViewVessel) ? 1 : undefined,
                stock_status:
                    (vesselViewStatuses && vesselViewStatuses.size > 0
                        ? Array.from(vesselViewStatuses)
                        : stockViewStatus?.trim()) || undefined,
                search: stockViewSearchFilter?.trim() || undefined,
                so_id: stockViewFilterSO?.trim() || undefined,
                si_number: stockViewFilterSI?.trim() || undefined,
                si_combined: stockViewFilterSICombined?.trim() || undefined,
                di_no: stockViewFilterDI?.trim() || undefined,
                po_text: stockViewFilterPO?.trim() || undefined,
                req_no: stockViewFilterReqNo?.trim() || undefined,
                warehouse_new: stockViewFilterWarehouseNew?.trim() || undefined,
                stock_item_id: stockViewStockItemId?.trim() || undefined,
                date_on_stock: stockViewDateOnStock?.trim() || undefined,
                days_on_stock: stockViewDaysOnStock?.trim() || undefined,
                days_on_stock_min: daysRangeFrom?.trim() || undefined,
                days_on_stock_max: daysRangeTo?.trim() || undefined,
                date_on_stock_from: createDateFrom?.trim() || undefined,
                date_on_stock_to: createDateTo?.trim() || undefined,
                narvi_stock_via_hub1: stockViewViaHub1 ?? undefined,
                narvi_stock_via_hub2: stockViewViaHub2 ?? undefined,
                narvi_stock_ap_destination: stockViewApDestination ?? undefined,
                origin_text: stockViewOrigin?.trim() || undefined,
                active: stockViewActiveFilter,
                has_destination: stockViewHasDestination || undefined,
                brand_issue: stockViewBrandIssue ? "X" : undefined,
                ...stockViewEmptyFilters,
            });
        }
        return stockListHasSearchFilters({
            client_id: clientViewClient ?? undefined,
            vessel_id: clientViewVesselFilter ?? undefined,
            stock_status: clientViewStatuses.size > 0 ? Array.from(clientViewStatuses) : undefined,
            search: [clientViewSearchClient, clientViewSearchVessel].filter(Boolean).join(" ") || undefined,
            date_on_stock_from: createDateFrom?.trim() || undefined,
            date_on_stock_to: createDateTo?.trim() || undefined,
            narvi_stock_via_hub1: clientViewViaHub1 ?? undefined,
        });
    }, [
        activeTab,
        stockViewClient,
        stockViewVessel,
        stockViewStatus,
        stockViewStockItemId,
        stockViewDateOnStock,
        stockViewDaysOnStock,
        stockViewFilterSO,
        stockViewFilterSI,
        stockViewFilterSICombined,
        stockViewFilterDI,
        stockViewFilterPO,
        stockViewFilterReqNo,
        stockViewFilterWarehouseNew,
        stockViewSearchFilter,
        stockViewHasDestination,
        stockViewBrandIssue,
        stockViewViaHub1,
        stockViewViaHub2,
        stockViewApDestination,
        stockViewOrigin,
        stockViewActiveFilter,
        vesselViewClient,
        vesselViewVessel,
        vesselViewStatuses,
        clientViewClient,
        clientViewVesselFilter,
        clientViewViaHub1,
        clientViewSearchClient,
        clientViewSearchVessel,
        clientViewStatuses,
        createDateFrom,
        createDateTo,
        daysRangeFrom,
        daysRangeTo,
        stockViewEmptyFilters,
    ]);

    // Auto-uncheck Fetch all when all filters are cleared
    useEffect(() => {
        if (!canFetchAllStockList && fetchAllStockList) {
            setFetchAllStockList(false);
        }
    }, [canFetchAllStockList, fetchAllStockList]);

    // fetch_all is only sent when checked AND filters are active
    const listUsesFetchAll = fetchAllStockList && canFetchAllStockList;
    const stockViewUsesFetchAll = listUsesFetchAll;
    const clientViewUsesFetchAll = listUsesFetchAll;

    const filterRef = useRef({});
    filterRef.current = {
        activeTab,
        stockViewClient,
        stockViewVessel,
        stockViewStatus,
        stockViewStockItemId,
        stockViewDateOnStock,
        stockViewDaysOnStock,
        stockViewFilterSO,
        stockViewFilterSI,
        stockViewFilterSICombined,
        stockViewFilterDI,
        stockViewFilterPO,
        stockViewFilterReqNo,
        stockViewFilterWarehouseNew,
        stockViewSearchFilter,
        stockViewHasDestination,
        stockViewBrandIssue,
        stockViewViaHub1,
        stockViewViaHub2,
        stockViewApDestination,
        stockViewOrigin,
        stockViewActiveFilter,
        stockViewEmptyFilters,
        vesselViewClient,
        vesselViewVessel,
        vesselViewStatuses,
        clientViewClient,
        clientViewSearchClient,
        clientViewSearchVessel,
        clientViewVesselFilter,
        clientViewViaHub1,
        clientViewStatuses,
        createDateFrom,
        createDateTo,
        daysRangeFrom,
        daysRangeTo,
    };

    const lastDebouncedFiltersKeyRef = useRef(null);
    const prevActiveTabRef = useRef(activeTab);

    // When tab changes, reset page and trigger fetch immediately
    useEffect(() => {
        if (prevActiveTabRef.current !== activeTab) {
            prevActiveTabRef.current = activeTab;
            setStockViewPage(1);
            setClientViewPage(1);
            setApiFetchTrigger((t) => t + 1);
        }
    }, [activeTab]);

    const stockViewFilterDebounceKey = JSON.stringify({
        stockViewClient: resolveStockLocationOptionId(stockViewClient) ?? stockViewClient ?? null,
        stockViewVessel: resolveStockLocationOptionId(stockViewVessel) ?? stockViewVessel ?? null,
        stockViewStatus: stockViewStatus || "",
        stockViewHasDestination: Boolean(stockViewHasDestination),
        stockViewBrandIssue: Boolean(stockViewBrandIssue),
        stockViewViaHub1: resolveStockLocationOptionId(stockViewViaHub1),
        stockViewViaHub2: resolveStockLocationOptionId(stockViewViaHub2),
        stockViewApDestination: resolveStockLocationOptionId(stockViewApDestination),
        stockViewOrigin: stockViewOrigin ? normalizeStockOriginHubText(stockViewOrigin) : "",
        stockViewActiveFilter: stockViewActiveFilter || "",
        vesselViewClient: resolveStockLocationOptionId(vesselViewClient) ?? vesselViewClient ?? null,
        vesselViewVessel: resolveStockLocationOptionId(vesselViewVessel) ?? vesselViewVessel ?? null,
        vesselViewStatuses: [...(vesselViewStatuses || [])].sort(),
        clientViewClient: resolveStockLocationOptionId(clientViewClient) ?? clientViewClient ?? null,
        clientViewVesselFilter: resolveStockLocationOptionId(clientViewVesselFilter) ?? clientViewVesselFilter ?? null,
        clientViewViaHub1: resolveStockLocationOptionId(clientViewViaHub1),
        clientViewStatuses: [...(clientViewStatuses || [])].sort(),
        clientViewSearchClient: clientViewSearchClient || "",
        clientViewSearchVessel: clientViewSearchVessel || "",
        createDateFrom: createDateFrom || "",
        createDateTo: createDateTo || "",
        daysRangeFrom: daysRangeFrom || "",
        daysRangeTo: daysRangeTo || "",
        stockViewEmptyFilters,
    });

    // When filter fields change, debounce then reset page and trigger fetch.
    // Compare a stable key so React StrictMode remount does not look like a filter change.
    useEffect(() => {
        if (lastDebouncedFiltersKeyRef.current === stockViewFilterDebounceKey) return;
        if (lastDebouncedFiltersKeyRef.current == null) {
            lastDebouncedFiltersKeyRef.current = stockViewFilterDebounceKey;
            return;
        }
        lastDebouncedFiltersKeyRef.current = stockViewFilterDebounceKey;
        // A new search ends View Selected (spec 014)
        if (filterRef.current.activeTab === 0) setIsViewingSelected(false);
        else setClientIsViewingSelected(false);
        if (filterDebounceRef.current) clearTimeout(filterDebounceRef.current);
        filterDebounceRef.current = setTimeout(() => {
            filterDebounceRef.current = null;
            setStockViewPage(1);
            setClientViewPage(1);
            setApiFetchTrigger((t) => t + 1);
        }, 400);
        return () => {
            if (filterDebounceRef.current) clearTimeout(filterDebounceRef.current);
        };
    }, [stockViewFilterDebounceKey]);

    // A column value filter replaces an empty / not-empty filter on that same column.
    useEffect(() => {
        setStockViewEmptyFilters((prev) => {
            if (!prev || Object.keys(prev).length === 0) return prev;
            const next = { ...prev };
            let changed = false;
            const drop = (param) => {
                if (!next[param]) return;
                delete next[param];
                changed = true;
            };
            if (stockViewVessel) drop("vessel_id");
            if (stockViewClient) drop("client_id");
            if ((stockViewStatus && stockViewStatus.trim()) || vesselViewStatuses.size > 0) drop("stock_status");
            if (stockViewFilterSO && stockViewFilterSO.trim()) drop("so_id");
            if (stockViewFilterSI && stockViewFilterSI.trim()) drop("si_number");
            if (stockViewFilterSICombined && stockViewFilterSICombined.trim()) drop("si_combined");
            if (stockViewFilterDI && stockViewFilterDI.trim()) drop("di_no");
            if (stockViewFilterPO && stockViewFilterPO.trim()) drop("po_text");
            if (stockViewFilterReqNo && stockViewFilterReqNo.trim()) drop("req_no");
            if (stockViewFilterWarehouseNew && stockViewFilterWarehouseNew.trim()) drop("warehouse_new");
            if (stockViewOrigin && String(stockViewOrigin).trim()) drop("origin_text");
            if (
                (stockViewDateOnStock && stockViewDateOnStock.trim()) ||
                (createDateFrom && createDateFrom.trim()) ||
                (createDateTo && createDateTo.trim())
            ) {
                drop("date_on_stock");
            }
            if (stockViewViaHub1) drop("via_hub");
            if (stockViewViaHub2) drop("via_hub2");
            if (stockViewApDestination) drop("ap_destination_new");
            if (stockViewHasDestination) drop("destination_new");
            if (stockViewStockItemId && stockViewStockItemId.trim()) drop("stock_item_id");
            return changed ? next : prev;
        });
    }, [
        stockViewVessel,
        stockViewClient,
        stockViewStatus,
        vesselViewStatuses,
        stockViewFilterSO,
        stockViewFilterSI,
        stockViewFilterSICombined,
        stockViewFilterDI,
        stockViewFilterPO,
        stockViewFilterReqNo,
        stockViewFilterWarehouseNew,
        stockViewOrigin,
        stockViewDateOnStock,
        createDateFrom,
        createDateTo,
        stockViewViaHub1,
        stockViewViaHub2,
        stockViewApDestination,
        stockViewHasDestination,
        stockViewBrandIssue,
        stockViewStockItemId,
    ]);

    const getStockListRef = useRef(getStockList);
    getStockListRef.current = getStockList;

    // Fetch stock list with API params from current tab filters.
    // Keep getStockList out of deps so a new callback identity does not refetch.
    useEffect(() => {
        const f = filterRef.current;
        const page = activeTab === 0 ? stockViewPage : clientViewPage;

        if (f.activeTab === 0) {
            const vesselStatusSet = f.vesselViewStatuses || new Set();
            // Pass multiple statuses as array so API gets &stock_status=pending&stock_status=stock (repeated param)
            const statusParam = vesselStatusSet.size > 0
                ? Array.from(vesselStatusSet)
                : (f.stockViewStatus?.trim() || undefined);
            const viaHub1Id = resolveStockLocationOptionId(f.stockViewViaHub1);
            const viaHub2Id = resolveStockLocationOptionId(f.stockViewViaHub2);
            const apDestId = resolveStockLocationOptionId(f.stockViewApDestination);
            // Origin filter stores the option name (origin_text), matching the stock field.
            const originText = f.stockViewOrigin
                ? normalizeStockOriginHubText(f.stockViewOrigin)
                : undefined;
            const clientId = f.stockViewClient != null ? (typeof f.stockViewClient === "object" ? (f.stockViewClient?.id ?? f.stockViewClient?.value) : f.stockViewClient) : undefined;
            const vesselId = f.stockViewVessel != null ? (typeof f.stockViewVessel === "object" ? (f.stockViewVessel?.id ?? f.stockViewVessel?.value) : f.stockViewVessel) : undefined;

            // Map Stock View / Edit sortOption to backend sort_by
            const sort_by = mapStockSortOptionToApiSortBy(sortOption);

            getStockListRef.current(
                withStockListFetchMode(
                    mergeStockEmptyFilters(
                        {
                            client_id: clientId ?? undefined,
                            vessel_id: vesselId ?? undefined,
                            stock_status: statusParam,
                            active: resolveStockListActiveParam(f.stockViewActiveFilter),
                            search: f.stockViewSearchFilter?.trim() || undefined,
                            so_id: normalizeSoNumber(f.stockViewFilterSO) || undefined,
                            si_number: f.stockViewFilterSI?.trim() || undefined,
                            si_combined: f.stockViewFilterSICombined?.trim() || undefined,
                            di_no: f.stockViewFilterDI?.trim() || undefined,
                            po_text: f.stockViewFilterPO?.trim() || undefined,
                            req_no: f.stockViewFilterReqNo?.trim() || undefined,
                            warehouse_new: f.stockViewFilterWarehouseNew?.trim() || undefined,
                            stock_item_id: f.stockViewStockItemId?.trim() || undefined,
                            date_on_stock: f.stockViewDateOnStock?.trim() || undefined,
                            days_on_stock: f.stockViewDaysOnStock?.trim() || undefined,
                            days_on_stock_min: f.daysRangeFrom?.trim() || undefined,
                            days_on_stock_max: f.daysRangeTo?.trim() || undefined,
                            date_on_stock_from: f.createDateFrom?.trim() || undefined,
                            date_on_stock_to: f.createDateTo?.trim() || undefined,
                            narvi_stock_via_hub1: viaHub1Id ?? undefined,
                            narvi_stock_via_hub2: viaHub2Id ?? undefined,
                            narvi_stock_ap_destination: apDestId ?? undefined,
                            origin_text: originText || undefined,
                            has_destination: f.stockViewHasDestination ? true : undefined,
                            brand_issue: f.stockViewBrandIssue ? "X" : undefined,
                            sort_by,
                        },
                        f.stockViewEmptyFilters
                    ),
                    { page, page_size: PAGE_SIZE, fetchAll: listUsesFetchAll }
                )
            );
        } else {
            const statusSet = f.clientViewStatuses || new Set();
            const statusParam = statusSet.size > 0 ? Array.from(statusSet) : undefined;
            const sort_by = mapStockSortOptionToApiSortBy(clientSortOption);
            const searchText = [f.clientViewSearchClient, f.clientViewSearchVessel].filter(Boolean).join(" ") || undefined;

            const viaHub1Id = resolveStockLocationOptionId(f.clientViewViaHub1);
            getStockListRef.current(
                withStockListFetchMode(
                    {
                        client_id: f.clientViewClient ?? undefined,
                        vessel_id: f.clientViewVesselFilter ?? undefined,
                        stock_status: statusParam,
                        search: searchText,
                        name: searchText,
                        date_on_stock_from: f.createDateFrom?.trim() || undefined,
                        date_on_stock_to: f.createDateTo?.trim() || undefined,
                        narvi_stock_via_hub1: viaHub1Id ?? undefined,
                        sort_by,
                    },
                    { page, page_size: PAGE_SIZE, fetchAll: listUsesFetchAll }
                )
            );
        }
    }, listUsesFetchAll
        ? [apiFetchTrigger, activeTab, sortOption, clientSortOption, listUsesFetchAll]
        : [apiFetchTrigger, activeTab, sortOption, clientSortOption, listUsesFetchAll, currentApiPage]);

    // Restore filter state from location.state when returning from edit mode.
    // When coming back from edit, filters are already loaded from sessionStorage,
    // so only clear location.state — re-applying them would fire extra list fetches.
    useEffect(() => {
        if (location.state && location.state.filterState) {
            if (location.state.fromEdit) {
                const { filterState } = location.state;
                if (filterState.createDateFrom !== undefined) setCreateDateFrom(filterState.createDateFrom || "");
                if (filterState.createDateTo !== undefined) setCreateDateTo(filterState.createDateTo || "");
                if (filterState.daysRangeFrom !== undefined) setDaysRangeFrom(filterState.daysRangeFrom || "");
                if (filterState.daysRangeTo !== undefined) setDaysRangeTo(filterState.daysRangeTo || "");
                if (filterState.fetchAllStockList !== undefined) setFetchAllStockList(Boolean(filterState.fetchAllStockList));
                history.replace(location.pathname, {});
                return;
            }
            const { filterState } = location.state;
            if (filterState.activeTab !== undefined) setActiveTab(filterState.activeTab);
            if (filterState.vesselViewClient !== undefined) setVesselViewClient(filterState.vesselViewClient);
            if (filterState.vesselViewVessel !== undefined) setVesselViewVessel(filterState.vesselViewVessel);
            if (filterState.vesselViewStatuses !== undefined) setVesselViewStatuses(new Set(filterState.vesselViewStatuses)); // Convert Array back to Set
            if (filterState.clientViewClient !== undefined) setClientViewClient(filterState.clientViewClient);
            if (filterState.clientViewSearchClient !== undefined) setClientViewSearchClient(filterState.clientViewSearchClient);
            if (filterState.clientViewSearchVessel !== undefined) setClientViewSearchVessel(filterState.clientViewSearchVessel);
            if (filterState.clientViewVesselFilter !== undefined) setClientViewVesselFilter(filterState.clientViewVesselFilter);
            if (filterState.clientViewViaHub1 !== undefined) setClientViewViaHub1(filterState.clientViewViaHub1);
            if (filterState.clientViewStatuses !== undefined) setClientViewStatuses(new Set(filterState.clientViewStatuses)); // Convert Set to Array for serialization
            // Restore Stock View / Edit filters
            if (filterState.stockViewClient !== undefined) setStockViewClient(filterState.stockViewClient);
            if (filterState.stockViewVessel !== undefined) setStockViewVessel(filterState.stockViewVessel);
            if (filterState.stockViewStatus !== undefined) setStockViewStatus(filterState.stockViewStatus);
            if (filterState.stockViewStockItemId !== undefined) setStockViewStockItemId(filterState.stockViewStockItemId);
            if (filterState.stockViewDateOnStock !== undefined) setStockViewDateOnStock(filterState.stockViewDateOnStock);
            if (filterState.stockViewDaysOnStock !== undefined) setStockViewDaysOnStock(filterState.stockViewDaysOnStock);
            if (filterState.createDateFrom !== undefined) setCreateDateFrom(filterState.createDateFrom);
            if (filterState.createDateTo !== undefined) setCreateDateTo(filterState.createDateTo);
            if (filterState.daysRangeFrom !== undefined) setDaysRangeFrom(filterState.daysRangeFrom);
            if (filterState.daysRangeTo !== undefined) setDaysRangeTo(filterState.daysRangeTo);
            if (filterState.fetchAllStockList !== undefined) setFetchAllStockList(Boolean(filterState.fetchAllStockList));
            if (filterState.stockViewFilterSO !== undefined) setStockViewFilterSO(filterState.stockViewFilterSO);
            if (filterState.stockViewFilterSI !== undefined) setStockViewFilterSI(filterState.stockViewFilterSI);
            if (filterState.stockViewFilterSICombined !== undefined) setStockViewFilterSICombined(filterState.stockViewFilterSICombined);
            if (filterState.stockViewFilterDI !== undefined) setStockViewFilterDI(filterState.stockViewFilterDI);
            if (filterState.stockViewFilterPO !== undefined) setStockViewFilterPO(filterState.stockViewFilterPO);
            if (filterState.stockViewFilterReqNo !== undefined) setStockViewFilterReqNo(filterState.stockViewFilterReqNo);
            if (filterState.stockViewFilterWarehouseNew !== undefined) setStockViewFilterWarehouseNew(filterState.stockViewFilterWarehouseNew);
            if (filterState.stockViewSearchFilter !== undefined) setStockViewSearchFilter(filterState.stockViewSearchFilter);
            if (filterState.stockViewHasDestination !== undefined) setStockViewHasDestination(Boolean(filterState.stockViewHasDestination));
            if (filterState.stockViewBrandIssue !== undefined) setStockViewBrandIssue(Boolean(filterState.stockViewBrandIssue));
            if (filterState.stockViewActiveFilter !== undefined) setStockViewActiveFilter(filterState.stockViewActiveFilter);
            // Clear location.state to prevent restoring on subsequent renders
            history.replace(location.pathname, {});
        }
    }, [location.state, history, location.pathname]);

    // Helpers for API response format: { id, name } - display name, pass id for editing
    const getDisplayName = (val) => {
        if (val == null || val === false || val === "") return "-";
        if (typeof val === "object" && val.name != null) return String(val.name);
        if (typeof val === "object" && val.id != null) return String(val.id);
        return String(val);
    };

    const getId = (val) => {
        if (val == null || val === false || val === "") return null;
        if (typeof val === "object" && val !== null && val.id !== undefined) return val.id;
        return val;
    };

    const ensureSoPrefix = (val) => {
        if (val == null || val === "" || val === false) return "-";
        const str = String(val).replace(/^SO[- ]?/i, "").trim();
        return str ? `SO-${str}` : "-";
    };

    const getSoNumberName = (soId) => {
        if (!soId) return "-";
        if (typeof soId === "object" && soId?.so_id != null) return `SO-${soId.so_id}`;
        if (typeof soId === "object" && soId?.name != null) return ensureSoPrefix(soId.name);
        if (typeof soId === "object" && soId?.id != null) return ensureSoPrefix(soId.id);
        const so = shippingOrdersFromStock.find(s => String(s.id) === String(soId));
        return so ? (so.so_id != null ? `SO-${so.so_id}` : ensureSoPrefix(so.so_number || so.name || so.id)) : ensureSoPrefix(soId);
    };

    const getSoNumberNameFromNumber = (soNumber) => {
        if (!soNumber) return "-";
        if (typeof soNumber === "object" && soNumber?.so_id != null) return `SO-${soNumber.so_id}`;
        if (typeof soNumber === "object" && soNumber?.name != null) return ensureSoPrefix(soNumber.name);
        if (typeof soNumber === "object" && soNumber?.id != null) return ensureSoPrefix(soNumber.id);
        const so = shippingOrdersFromStock.find(s =>
            (s.so_id != null && String(s.so_id) === String(soNumber)) ||
            String(s.so_number || s.name || "") === String(soNumber) ||
            String(s.id) === String(soNumber)
        );
        return so ? (so.so_id != null ? `SO-${so.so_id}` : ensureSoPrefix(so.so_number || so.name || so.id)) : ensureSoPrefix(soNumber);
    };

    const getStatusColor = (status) => {
        switch (status) {
            case "pending":
                return "blue";
            case "stock":
                return "gray";
            case "on_shipping":
                return "orange";
            case "on_delivery":
                return "blue";
            case "in_transit":
                return "green";
            case "arrived":
            case "arrived_dest":
                return "gray";
            case "shipped":
                return "orange";
            case "delivered":
                return "red";
            case "irregular":
            case "irregularities":
                return "red";
            case "cancelled":
                return "purple";
            default:
                return "gray";
        }
    };

    const handleEditItem = useEventCallback((item) => {
        // Pass current filter state so it can be restored when navigating back
        const filterState = {
            activeTab,
            vesselViewClient,
            vesselViewVessel,
            vesselViewStatuses: Array.from(vesselViewStatuses), // Convert Set to Array for serialization
            clientViewClient,
            clientViewSearchClient,
            clientViewSearchVessel,
            clientViewVesselFilter,
            clientViewViaHub1,
            clientViewStatuses: Array.from(clientViewStatuses), // Convert Set to Array for serialization
            stockViewClient,
            stockViewVessel,
            stockViewStatus,
            stockViewStockItemId,
            stockViewDateOnStock,
            stockViewDaysOnStock,
            createDateFrom,
            createDateTo,
            daysRangeFrom,
            daysRangeTo,
            fetchAllStockList,
            stockViewFilterSO,
            stockViewFilterSI,
            stockViewFilterSICombined,
            stockViewFilterDI,
            stockViewFilterPO,
            stockViewFilterReqNo,
            stockViewFilterWarehouseNew,
            stockViewSearchFilter,
            stockViewHasDestination,
            stockViewBrandIssue,
            stockViewActiveFilter,
        };
        const editState = { selectedItems: [item], isBulkEdit: false, filterState, sourcePage };
        history.push({
            pathname: '/admin/stock-list/stock',
            state: editState
        });
    });

    const handleBulkView = () => {
        // Toggle view mode - filter table to show only selected items
        setIsViewingSelected(prev => !prev);
    };

    // Handle navigate to edit page with selected items
    const handleNavigateToEdit = async () => {
        const selectedIds = Array.from(selectedRows);
        if (selectedIds.length > 0) {
            // All selected items (all searches); with the ids filter on, fresh rows are loaded first
            let selectedItemsData = stockViewSelectedItems;
            let skippedCount = stockViewSkippedCount;
            if (STOCK_LIST_IDS_FILTER_ENABLED) {
                setIsEditSelectedLoading(true);
                try {
                    const result = await loadStockItemsByIds({
                        ids: selectedIds,
                        fetchPage: getStockListApi,
                        sortBy: undefined,
                    });
                    const trustMissing = !result.unsupported && result.errors.length === 0;
                    if (result.errors.length > 0) {
                        toast({ title: "Could not load the latest rows", description: "Continuing with the rows already loaded.", status: "warning", duration: 3000, isClosable: true });
                    }
                    const missing = new Set(trustMissing ? result.missingIds : []);
                    const resolved = resolveSelectedItems(selectedIds.filter((id) => !missing.has(id)), {
                        loaded: stockList,
                        fetched: result.rows,
                        snapshots: selectionSnapshots,
                    });
                    selectedItemsData = resolved.items;
                    skippedCount = missing.size + resolved.missingIds.length;
                } catch {
                    toast({ title: "Could not load the latest rows", description: "Continuing with the rows already loaded.", status: "warning", duration: 3000, isClosable: true });
                } finally {
                    setIsEditSelectedLoading(false);
                }
            }
            if (selectedItemsData.length === 0) {
                toast({ title: "No matching rows", description: "Please refresh selection and try again.", status: "warning", duration: 2200, isClosable: true });
                return;
            }
            if (skippedCount > 0) {
                toast({ title: "Some items skipped", description: `${skippedCount} selected item(s) could not be found and were left out.`, status: "warning", duration: 3000, isClosable: true });
            }
            // Pass current filter state so it can be restored when navigating back
            const filterState = {
                activeTab,
                vesselViewClient,
                vesselViewVessel,
                vesselViewStatuses: Array.from(vesselViewStatuses), // Convert Set to Array for serialization
                clientViewClient,
                clientViewVesselFilter,
                clientViewViaHub1,
                clientViewStatuses: Array.from(clientViewStatuses), // Convert Set to Array for serialization
                stockViewClient,
                stockViewVessel,
                stockViewStatus,
                stockViewStockItemId,
                stockViewDateOnStock,
                stockViewDaysOnStock,
                createDateFrom,
                createDateTo,
                daysRangeFrom,
                daysRangeTo,
                fetchAllStockList,
                stockViewHasDestination,
                stockViewBrandIssue,
                stockViewActiveFilter,
            };
            const editState = { selectedItems: selectedItemsData, isBulkEdit: selectedItemsData.length > 1, filterState, sourcePage };
            history.push({
                pathname: '/admin/stock-list/stock',
                state: editState
            });
        }
    };


    const getLocationOrDestinationName = (value) => {
        if (!value) return "-";
        if (typeof value === "object" && value?.name != null) return String(value.name);
        if (typeof value === "object" && value?.id != null) return String(value.id);
        // Try destination first
        const dest = destinations.find(d =>
            String(d.id) === String(value) ||
            String(d.name || "").toLowerCase() === String(value).toLowerCase() ||
            String(d.code || "").toLowerCase() === String(value).toLowerCase()
        );
        if (dest) return dest.name || dest.code || `Dest ${value}`;
        // If it's already a short string, might be a code or free text - return as is
        if (typeof value === 'string' && value.length <= 50) return value;
        return value;
    };

    // Helper function to normalize status
    const normalizeStatus = (status) => {
        const key = normalizeStockStatusKey(status);
        if (!key) return "";
        return STATUS_VARIATIONS[key] || key;
    };

    // Helper function to check if status matches selected statuses
    const matchesStatus = (itemStatus, selectedStatusesSet) => {
        if (selectedStatusesSet.size === 0) return true;
        const normalized = normalizeStatus(itemStatus);
        return Array.from(selectedStatusesSet).some(selectedStatus => {
            const normalizedSelected = selectedStatus.toLowerCase();
            return normalized === normalizedSelected ||
                normalized.includes(normalizedSelected) ||
                normalizedSelected.includes(normalized);
        });
    };

    const getStatusStyle = useCallback(
        (status) => getStockRowStatusStyle(status, tableRowBg, tableTextColor),
        [tableRowBg, tableTextColor]
    );

    // Get status label
    const getStatusLabel = (status) => {
        const style = getStatusStyle(status);
        return style.label || status || "-";
    };

    // Handle force downloading attachments - use new API endpoint with download=true
    const handleDownloadFile = useEventCallback(async (attachment, stockItemId = null) => {
        try {
            if (!stockItemId || !attachment.id) {
                toast({
                    title: 'Error',
                    description: 'Stock ID and Attachment ID are required for download',
                    status: 'error',
                    duration: 50000,
                    isClosable: true,
                });
                return;
            }

            setIsLoadingAttachment(true);
            try {
                // Use new endpoint for force download: /api/stock/list/${stockId}/attachment/${attachmentId}/download?download=true
                const response = await downloadStockItemAttachmentApi(stockItemId, attachment.id, true);

                if (response.data instanceof Blob) {
                    const mimeType = response.type || attachment.mimetype || "application/octet-stream";
                    const filename = response.filename || attachment.filename || attachment.name || 'download';

                    // Create download link
                    const url = URL.createObjectURL(response.data);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = filename;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    URL.revokeObjectURL(url);
                } else {
                    throw new Error('Invalid response format from server');
                }
            } catch (apiError) {
                console.error('Error downloading attachment from API:', apiError);
                toast({
                    title: 'Error',
                    description: apiError.message || 'Failed to download attachment from server',
                    status: 'error',
                    duration: 50000,
                    isClosable: true,
                });
            } finally {
                setIsLoadingAttachment(false);
            }
        } catch (error) {
            console.error('Error downloading file:', error);
            toast({
                title: 'Error',
                description: error.message || 'Failed to download file',
                status: 'error',
                duration: 50000,
                isClosable: true,
            });
        }
    });


    // Shared sorting function - used by both By Vessel and By Client tabs
    // Sort by: AP Dest > Via Hub > Stock Status > Date on Stock
    const sortStockItems = useCallback((items) => {
        return [...items].sort((a, b) => {
            // 1. Sort by AP Destination
            const apDestA = getStockApDestinationSortValue(a);
            const apDestB = getStockApDestinationSortValue(b);
            if (apDestA !== apDestB) {
                return apDestA.localeCompare(apDestB);
            }

            // 2. Sort by Via Hub
            const viaHubA = getStockViaHub1SortValue(a);
            const viaHubB = getStockViaHub1SortValue(b);
            if (viaHubA !== viaHubB) {
                return viaHubA.localeCompare(viaHubB);
            }

            // 3. Sort by Stock Status
            const statusA = getStockRowStatusStyle(a.stock_status).label || "";
            const statusB = getStockRowStatusStyle(b.stock_status).label || "";
            if (statusA !== statusB) {
                return statusA.localeCompare(statusB);
            }

            // 4. Sort by Date on Stock
            const dateA = new Date(a.date_on_stock || 0);
            const dateB = new Date(b.date_on_stock || 0);
            return dateA - dateB;
        });
    }, []);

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
        const str = String(value).trim();
        if (str === "-") return "";
        if (str.startsWith("SI-")) return str;
        const withoutPrefix = str.startsWith("SI-") ? str.substring(3) : str;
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
        const str = String(value).trim();
        if (str === "-") return "";
        if (str.startsWith("DI-")) return str;
        const withoutPrefix = str.startsWith("DI-") ? str.substring(3) : str;
        return `DI-${withoutPrefix}`;
    };

    const removeDIPrefix = (value) => {
        if (!value || value === "" || value === "-") return "";
        const str = String(value).trim();
        if (str.startsWith("DI-")) return str.substring(3);
        return str;
    };

    // Filter stock list for Stock View / Edit tab (status filtering is done by API via status param only)
    const getFilteredStockByStatus = useCallback(() => {
        let filtered = [...stockList];

        // If viewing selected items, show all selected items (from every search), not only the loaded page
        if (stockViewViewItems) {
            filtered = [...stockViewViewItems];
        }

        // Status filter is applied by API only (status checkboxes -> status param); no frontend status filter

        // When using API-driven sorts, keep backend ordering and skip frontend sorting.
        if (isApiDrivenStockSortOption(sortOption)) {
            return filtered;
        }

        // Apply sorting based on selected option (fallback/custom options)
        if (sortOption !== 'none') {
            // Helper function to normalize status for sorting (different from the filter normalizeStatus)
            const normalizeStatusForSort = (status) => {
                if (!status) return "";
                let normalized = String(status).toLowerCase().replace(/\s+/g, "_").replace(/-/g, "_");
                // Map status variations
                const statusVariations = {
                    "stock": "stock",
                    "on_a_shipping_instr": "on_shipping",
                    "on_a_delivery_instr": "on_delivery",
                    "arrived_dest": "arrived",
                    "arrived_destination": "arrived",
                    "irregularities": "irregular",
                    "shipping_instr": "on_shipping",
                    "delivery_instr": "on_delivery",
                };
                if (statusVariations[normalized]) {
                    normalized = statusVariations[normalized];
                }
                return normalized;
            };

            filtered = filtered.sort((a, b) => {
                // Sort by VIA HUB (alphabetically)
                // VIA HUB 2 overwrites VIA HUB 1 if exists
                // Sorted alphabetically: VIA HUB 1, VIA HUB 2, etc.
                if (sortOption === 'via_hub' || sortOption === 'via_hub_status') {
                    const viaHubA = getStockEffectiveHubSortValue(a);
                    const viaHubB = getStockEffectiveHubSortValue(b);

                    if (viaHubA !== viaHubB) {
                        return viaHubA.localeCompare(viaHubB);
                    }
                    // Same location (e.g. HUB1): Stock before In Transit
                    if (sortOption === 'via_hub' && viaHubA !== "") {
                        const hubStatusOrder = ["pending", "stock", "in_transit", "arrived", "on_shipping", "on_delivery"];
                        const getHubStatusOrder = (status) => {
                            if (!status) return 999;
                            const norm = normalizeStatusForSort(status);
                            const idx = hubStatusOrder.indexOf(norm);
                            return idx >= 0 ? idx : 999;
                        };
                        const oA = getHubStatusOrder(a.stock_status);
                        const oB = getHubStatusOrder(b.stock_status);
                        if (oA !== oB) return oA - oB;
                    }
                }

                // Sort by Vessel (alphabetically by vessel name)
                if (sortOption === 'via_vessel' || sortOption === 'via_vessel_status' || sortOption === 'via_vessel_via_hub_status') {
                    const vesselNameA = getDisplayName(a.vessel_id || a.vessel || "").toLowerCase().trim();
                    const vesselNameB = getDisplayName(b.vessel_id || b.vessel || "").toLowerCase().trim();

                    if (vesselNameA !== vesselNameB) {
                        return vesselNameA.localeCompare(vesselNameB);
                    }
                }

                if (sortOption === 'via_vessel_via_hub_status') {
                    const viaHubA = getStockEffectiveHubSortValue(a);
                    const viaHubB = getStockEffectiveHubSortValue(b);

                    if (viaHubA !== viaHubB) {
                        return viaHubA.localeCompare(viaHubB);
                    }
                }

                // Sort by Stock Status in specific order:
                // 1. "Pending"
                // 2. "Stock"
                // 3. "In Transit"
                // 4. "Arrived Destination"
                // 5. "On a Shipping Instruction"
                // 6. "On a Delivery Instruction"
                if (sortOption === 'status' || sortOption === 'via_hub_status' || sortOption === 'via_vessel_status' || sortOption === 'via_vessel_via_hub_status') {
                    const statusOrder = [
                        "pending",        // "Pending"
                        "stock",         // "Stock"
                        "in_transit",    // "In Transit"
                        "arrived",        // "Arrived Destination"
                        "on_shipping",    // "On a Shipping Instruction"
                        "on_delivery"     // "On a Delivery Instruction"
                    ];

                    const getStatusOrder = (status) => {
                        if (!status) return 999; // Unknown status goes to end
                        const normalized = normalizeStatusForSort(status);
                        const index = statusOrder.indexOf(normalized);
                        return index >= 0 ? index : 999;
                    };

                    const statusOrderA = getStatusOrder(a.stock_status);
                    const statusOrderB = getStatusOrder(b.stock_status);

                    if (statusOrderA !== statusOrderB) {
                        return statusOrderA - statusOrderB;
                    }

                    // Special case for via_hub_status: If same hub and both have "Stock" status, sort by Date on Stock
                    if (sortOption === 'via_hub_status') {
                        const viaHubA = getStockEffectiveHubSortValue(a);
                        const viaHubB = getStockEffectiveHubSortValue(b);
                        const normalizedA = normalizeStatusForSort(a.stock_status);
                        const normalizedB = normalizeStatusForSort(b.stock_status);

                        // If same hub and both are "stock", sort by date_on_stock
                        if (viaHubA === viaHubB && viaHubA !== "" && normalizedA === "stock" && normalizedB === "stock") {
                            const dateA = a.date_on_stock ? new Date(a.date_on_stock) : new Date(0);
                            const dateB = b.date_on_stock ? new Date(b.date_on_stock) : new Date(0);
                            if (dateA.getTime() !== dateB.getTime()) {
                                return dateA.getTime() - dateB.getTime(); // Ascending order (older dates first)
                            }
                        }
                    }
                }

                // If everything is equal, maintain original order
                return 0;
            });
        }

        return filtered;
    }, [stockList, sortOption, stockViewViewItems]);

    // Filter stock list for By Vessel view (status filtering is done by API via status param only)
    const getFilteredStockByVessel = useCallback(() => {
        let filtered = [...stockList];

        // If viewing selected items, show all selected items (from every search)
        if (stockViewViewItems) {
            filtered = [...stockViewViewItems];
        }

        // Status filter is applied by API only; no frontend status filter

        // Sort items using the shared sorting function
        filtered = sortStockItems(filtered);

        // For By Vessel tab, we need to group but maintain the sorted order
        // Instead of grouping into an object, we'll return the sorted array directly
        // The grouping is handled in the render function, but for pagination we need a flat array
        return filtered; // Return sorted array directly instead of grouped object
    }, [stockList, stockViewViewItems, sortStockItems]);

    // Apply client view sorting option (frontend, for options not supported by API)
    const applyClientSortOption = (items) => {
        if (clientSortOption === "none") return items;

        const sorted = [...items];

        // Alphabetical sort by client name
        if (clientSortOption === "alpha_asc" || clientSortOption === "alpha_desc") {
            sorted.sort((a, b) => {
                const nameA = (getDisplayName(a.client_id || a.client || "") || "").toLowerCase().trim();
                const nameB = (getDisplayName(b.client_id || b.client || "") || "").toLowerCase().trim();
                const cmp = nameA.localeCompare(nameB);
                return clientSortOption === "alpha_asc" ? cmp : -cmp;
            });
            return sorted;
        }

        // Client-view sorting is applied through backend sort_by.
        return items;
    };

    // Filter stock list for By Client view (status filtering is done by API via status param only)
    const getFilteredStockByClient = useCallback(() => {
        let filtered = [...stockList];

        // If viewing selected items, show all selected items (from every search), not only the loaded page
        if (clientViewViewItems) {
            filtered = [...clientViewViewItems];
        }

        // Status filter is applied by API only; no frontend status filter

        // For client view, selected sort is applied by API via sort_by.
        // For "none", keep backend default order.

        return filtered;
    }, [stockList, clientViewViewItems]);


    // Get filtered and grouped stock based on active tab
    const getFilteredStock = () => {
        if (activeTab === 0) {
            // By Vessel
            return getFilteredStockByVessel();
        } else {
            // By Client
            return getFilteredStockByClient();
        }
    };

    // Flatten grouped data for pagination
    const getFlattenedStock = () => {
        const filtered = getFilteredStock();
        // Both tabs now return sorted arrays directly
        // Return the array as-is to maintain sort order
        return Array.isArray(filtered) ? filtered : [];
    };

    const filteredAndSortedStock = useMemo(
        () => (activeTab === 0 ? getFilteredStockByVessel() : getFilteredStockByClient()),
        [activeTab, getFilteredStockByVessel, getFilteredStockByClient]
    );

    const clientViewSelectedTotals = useMemo(
        () => getSelectedStockTotals(clientViewSelectedItems),
        [clientViewSelectedItems]
    );
    const selectedValueTotals = useMemo(
        () => sumStockValuesByCurrency(clientViewSelectedItems),
        [clientViewSelectedItems]
    );

    // Handle status checkbox toggle for By Vessel view
    const handleVesselViewStatusToggle = (status) => {
        setVesselViewStatuses(prev => {
            const newSet = new Set(prev);
            if (newSet.has(status)) {
                newSet.delete(status);
            } else {
                newSet.add(status);
            }
            return newSet;
        });
    };

    // Handle status checkbox toggle for By Client view
    const handleClientViewStatusToggle = (status) => {
        setClientViewStatuses(prev => {
            const newSet = new Set(prev);
            if (newSet.has(status)) {
                newSet.delete(status);
            } else {
                newSet.add(status);
            }
            return newSet;
        });
    };

    // Handle row selection toggle for client view
    const getClientViewSelectionState = () => ({
        ids: Array.from(clientViewSelectedRows),
        snapshots: clientSelectionSnapshots,
        isViewingSelected: clientIsViewingSelected,
    });

    const applyClientViewSelection = (next) => {
        setClientViewSelectedRows(new Set(next.ids));
        setClientSelectionSnapshots(next.snapshots);
        setClientIsViewingSelected(next.isViewingSelected);
    };

    // Adds rows (with a copy of each row) to the selection; warns when the limit cuts some off
    const addRowsToClientViewSelection = (rows) => {
        const { state, skipped } = addToSelection(getClientViewSelectionState(), rows, STOCK_SELECTION_MAX);
        applyClientViewSelection(state);
        if (skipped > 0) {
            toast({
                title: "Selection limit reached",
                description: `Selection is limited to ${STOCK_SELECTION_MAX} items. ${skipped} were not added.`,
                status: "warning",
                duration: 3000,
                isClosable: true,
            });
        }
    };

    const removeFromClientViewSelection = (ids) => {
        applyClientViewSelection(removeFromSelection(getClientViewSelectionState(), ids));
    };

    // Handle row selection toggle for client view
    const handleClientViewRowToggle = useEventCallback((itemId) => {
        if (clientViewSelectedRows.has(itemId)) {
            removeFromClientViewSelection([itemId]);
            return;
        }
        const row = displayedItems.find(item => getStockRowKey(item) === itemId);
        if (row) addRowsToClientViewSelection([row]);
    });

    // Handle select all for client view (selects all items on current page)
    const handleClientViewSelectAll = useEventCallback(() => {
        if (activeTab === 1) {
            const currentPageItems = displayedItems.map(getStockRowKey).filter(key => key != null);
            const allCurrentPageSelected = currentPageItems.every(id => clientViewSelectedRows.has(id));

            if (allCurrentPageSelected) {
                // Deselect all items on current page
                removeFromClientViewSelection(currentPageItems);
            } else {
                // Select all items on current page
                addRowsToClientViewSelection(displayedItems);
            }
        }
    });

    // Handle select all button (selects all items on current page)
    const handleClientViewSelectAllClick = () => {
        if (activeTab === 1) {
            addRowsToClientViewSelection(displayedItems);
        }
    };

    // Handle clear selection button
    const handleClientViewClearSelection = () => {
        setClientViewSelectedRows(new Set());
        setClientSelectionSnapshots({});
        setClientIsViewingSelected(false);
        clearStockSelection(clientViewSelectionScope);
    };

    const handleClientViewBulkView = () => {
        // Toggle view mode - show all selected items instead of the current search
        setClientIsViewingSelected(prev => !prev);
    };

    // Copy selected rows as HTML table
    const getClientViewExportRow = (item, viewType) => {
        const vessel = getDisplayName(item.vessel_id || item.vessel) || "-";
        const warning = item.warning || "-";
        const supplier = getDisplayName(item.supplier_id || item.supplier) || "-";
        const poNumber = (item.po_text || "-").replace(/\n/g, " ");
        const reqNo = (item.req_no || "-").replace(/\n/g, " ");
        const stockStatus = getStatusLabel(item.stock_status) || "-";
        const boxes = item.item ?? item.items ?? item.item_id ?? item.stock_items_quantity ?? "-";
        const kg = item.weight_kg ?? item.weight_kgs ?? "-";
        const lwhText = item.lwh_text || "-";
        const t1 = formatStockT1Display(item.t_1);
        const brandIssue = formatStockT1Display(item.brand_issue);
        const viaHub1 = getStockViaHub1Display(item);
        const viaHub2 = getStockViaHub2Display(item);
        const destination = formatStockDestinationDisplay(item, "destination");
        const dgUn = item.dg_un || "-";
        const soNumber = item.so_id
            ? getSoNumberName(item.so_id)
            : (item.stock_so_number ? getSoNumberNameFromNumber(item.stock_so_number) : ensureSoPrefix(item.so_number)) || "-";
        const warehouseId = item.warehouse_text || getDisplayName(item.warehouse_new) || item.warehouse_new || item.stock_warehouse || item.warehouse || "-";
        const shippingDocs = item.shipping_doc || "-";
        const exportDoc1 = item.export_doc || "-";
        const exportDoc2 = item.export_doc_2 || "-";
        const currency = getDisplayName(item.currency_id || item.currency) || "-";
        const value = formatStockValueDisplay(item.value);
        const dateOnStock = formatDate(item.date_on_stock) || item.date_on_stock || item.stock_date || item.create_date || "-";
        const origin = item.origin_text || "-";
        const apDestination = formatStockDestinationDisplay(item, "ap");

        if (viewType === "filter1") {
            return [vessel, warning, viaHub1, supplier, reqNo, poNumber, stockStatus, boxes, kg, lwhText, t1, brandIssue, dgUn];
        }
        if (viewType === "filter2") {
            return [vessel, warning, supplier, reqNo, poNumber, soNumber, destination, warehouseId, boxes, kg, shippingDocs, exportDoc1, exportDoc2, lwhText, t1, brandIssue];
        }
        if (viewType === "filter3") {
            return [
                vessel, warning, supplier, reqNo, poNumber, stockStatus, currency, value, dateOnStock, boxes, kg, lwhText, t1, brandIssue,
                origin, viaHub1, viaHub2, apDestination, destination, shippingDocs, exportDoc1, exportDoc2,
                dgUn, soNumber, warehouseId,
            ];
        }
        return [];
    };

    const buildPdfExportData = (items) => {
        if (!Array.isArray(items) || items.length === 0) {
            return { headers: [], rows: [] };
        }

        const rows = items.map((item) => {
            const soNumber = item.so_id
                ? getSoNumberName(item.so_id)
                : (item.stock_so_number ? getSoNumberNameFromNumber(item.stock_so_number) : ensureSoPrefix(item.so_number)) || "-";

            return [
                getDisplayName(item.vessel_id || item.vessel) || "-",
                item.warning || "-",
                getDisplayName(item.supplier_id || item.supplier) || "-",
                (item.req_no || "-").replace(/\n/g, " "),
                (item.po_text || "-").replace(/\n/g, " "),
                getStatusLabel(item.stock_status) || "-",
                getDisplayName(item.currency_id || item.currency) || "-",
                formatStockValueDisplay(item.value),
                formatDate(item.date_on_stock) || item.date_on_stock || item.stock_date || item.create_date || "-",
                item.item ?? item.items ?? item.item_id ?? item.stock_items_quantity ?? "-",
                item.weight_kg ?? item.weight_kgs ?? "-",
                item.lwh_text || "-",
                formatStockT1Display(item.t_1),
                formatStockT1Display(item.brand_issue),
                item.origin_text || "-",
                getStockViaHub1Display(item),
                getStockViaHub2Display(item),
                formatStockDestinationDisplay(item, "ap"),
                formatStockDestinationDisplay(item, "destination"),
                item.dg_un || "-",
                soNumber,
                item.warehouse_text || item.warehouse_new || item.warehouse_id || item.stock_warehouse || "-",
            ];
        });

        return { headers: PDF_EXPORT_HEADERS, rows };
    };

    const buildExcelExportData = (items) => {
        if (!Array.isArray(items) || items.length === 0) {
            return { headers: [], rows: [] };
        }

        const rows = items.map((item) => {
            const soNumber = item.so_id
                ? getSoNumberName(item.so_id)
                : (item.stock_so_number ? getSoNumberNameFromNumber(item.stock_so_number) : ensureSoPrefix(item.so_number)) || "-";
            const currency = getDisplayName(item.currency_id || item.currency) || "-";
            const value = formatStockValueDisplay(item.value);

            return [
                getDisplayName(item.vessel_id || item.vessel) || "-",
                item.warning || "-",
                getDisplayName(item.supplier_id || item.supplier) || "-",
                (item.req_no || "-").replace(/\n/g, " "),
                (item.po_text || "-").replace(/\n/g, " "),
                getStatusLabel(item.stock_status) || "-",
                currency,
                value,
                formatDate(item.date_on_stock) || item.date_on_stock || item.stock_date || item.create_date || "-",
                item.item ?? item.items ?? item.item_id ?? item.stock_items_quantity ?? "-",
                item.weight_kg ?? item.weight_kgs ?? "-",
                item.lwh_text || "-",
                formatStockT1Display(item.t_1),
                formatStockT1Display(item.brand_issue),
                item.origin_text || "-",
                getStockViaHub1Display(item),
                getStockViaHub2Display(item),
                formatStockDestinationDisplay(item, "ap"),
                formatStockDestinationDisplay(item, "destination"),
                item.shipping_doc || "-",
                item.export_doc || "-",
                item.export_doc_2 || "-",
                item.dg_un || "-",
                soNumber,
                item.warehouse_text || getDisplayName(item.warehouse_new) || item.warehouse_new || item.stock_warehouse || item.warehouse || "-",
            ];
        });

        return { headers: EXCEL_EXPORT_HEADERS, rows };
    };

    const CLIENT_VIEW_EXPORT_HEADERS = {
        filter1: ["VESSEL", STOCK_WARNING_HEADING, "HUB 1", "SUPPLIER", "REQ NO", "PO #", "STOCK STATUS", "BOXES", "KG", "LWH TEXT", STOCK_T1_HEADING, STOCK_BRAND_ISSUE_HEADING, "DG/UN"],
        filter2: ["VESSEL", STOCK_WARNING_HEADING, "SUPPLIER", "REQ NO", "PO #", "SO NUMBER", "DESTINATION", "WAREHOUSE ID", "BOXES", "KG", "SHIPPING DOCS", "EXPORT DOCS 1", "EXPORT DOCS 2", "LWH TEXT", STOCK_T1_HEADING, STOCK_BRAND_ISSUE_HEADING],
        filter3: [
            "VESSEL", STOCK_WARNING_HEADING, "SUPPLIER", "REQ NO", "PO #", "STOCK STATUS", "CUR", "VALUE", "DATE ON STOCK", "BOXES", "KG", "LWH TEXT", STOCK_T1_HEADING, STOCK_BRAND_ISSUE_HEADING,
            "ORIGIN", "HUB1", "HUB2", "AP DESTINATION", "DESTINATION",
            "SHIPPING DOCS", "EXPORT DOCS 1", "EXPORT DOCS 2",
            "DG/UN", "SO NUMBER", "WAREHOUSE ID",
        ],
    };

    const CLIENT_VIEW_EXCEL_HEADERS = {
        filter1: ["VESSEL", STOCK_WARNING_HEADING, "HUB 1", "SUPPLIER", "REQ NO", "PO #", "STOCK STATUS", "BOXES", "KG", "LWH TEXT", STOCK_T1_HEADING, STOCK_BRAND_ISSUE_HEADING, "DG/UN"],
        filter2: ["VESSEL", STOCK_WARNING_HEADING, "SUPPLIER", "REQ NO", "PO #", "SO NUMBER", "DESTINATION", "WAREHOUSE ID", "BOXES", "KG", "SHIPPING DOCS", "EXPORT DOCS 1", "EXPORT DOCS 2", "LWH TEXT", STOCK_T1_HEADING, STOCK_BRAND_ISSUE_HEADING],
        filter3: [
            "VESSEL", STOCK_WARNING_HEADING, "SUPPLIER", "REQ NO", "PO #", "STOCK STATUS", "CUR", "VALUE", "DATE ON STOCK", "BOXES", "KG", "LWH TEXT", STOCK_T1_HEADING, STOCK_BRAND_ISSUE_HEADING,
            "ORIGIN", "HUB1", "HUB2", "AP DESTINATION", "DESTINATION",
            "SHIPPING DOCS", "EXPORT DOCS 1", "EXPORT DOCS 2",
            "DG/UN", "SO NUMBER", "WAREHOUSE ID",
        ],
    };

    const getClientViewExcelRow = (item, viewType) => {
        const vessel = getDisplayName(item.vessel_id || item.vessel) || "-";
        const warning = item.warning || "-";
        const supplier = getDisplayName(item.supplier_id || item.supplier) || "-";
        const poNumber = (item.po_text || "-").replace(/\n/g, " ");
        const reqNo = (item.req_no || "-").replace(/\n/g, " ");
        const stockStatus = getStatusLabel(item.stock_status) || "-";
        const boxes = item.item ?? item.items ?? item.item_id ?? item.stock_items_quantity ?? "-";
        const kg = item.weight_kg ?? item.weight_kgs ?? "-";
        const lwhText = item.lwh_text || "-";
        const t1 = formatStockT1Display(item.t_1);
        const brandIssue = formatStockT1Display(item.brand_issue);
        const viaHub1 = getStockViaHub1Display(item);
        const viaHub2 = getStockViaHub2Display(item);
        const destination = formatStockDestinationDisplay(item, "destination");
        const dgUn = item.dg_un || "-";
        const soNumber = item.so_id
            ? getSoNumberName(item.so_id)
            : (item.stock_so_number ? getSoNumberNameFromNumber(item.stock_so_number) : ensureSoPrefix(item.so_number)) || "-";
        const warehouseId = item.warehouse_text || getDisplayName(item.warehouse_new) || item.warehouse_new || item.stock_warehouse || item.warehouse || "-";
        const shippingDocs = item.shipping_doc || "-";
        const exportDoc1 = item.export_doc || "-";
        const exportDoc2 = item.export_doc_2 || "-";
        const currency = getDisplayName(item.currency_id || item.currency) || "-";
        const value = formatStockValueDisplay(item.value);
        const dateOnStock = formatDate(item.date_on_stock) || item.date_on_stock || item.stock_date || item.create_date || "-";
        const origin = item.origin_text || "-";
        const apDestination = formatStockDestinationDisplay(item, "ap");

        if (viewType === "filter1") {
            return [vessel, warning, viaHub1, supplier, reqNo, poNumber, stockStatus, boxes, kg, lwhText, t1, brandIssue, dgUn];
        }
        if (viewType === "filter2") {
            return [vessel, warning, supplier, reqNo, poNumber, soNumber, destination, warehouseId, boxes, kg, shippingDocs, exportDoc1, exportDoc2, lwhText, t1, brandIssue];
        }
        if (viewType === "filter3") {
            return [
                vessel, warning, supplier, reqNo, poNumber, stockStatus, currency, value, dateOnStock, boxes, kg, lwhText, t1, brandIssue,
                origin, viaHub1, viaHub2, apDestination, destination, shippingDocs, exportDoc1, exportDoc2,
                dgUn, soNumber, warehouseId,
            ];
        }
        return [];
    };

    const buildClientViewExcelExportData = (items, viewType = clientViewFilterType) => {
        if (!Array.isArray(items) || items.length === 0) {
            return { headers: [], rows: [] };
        }
        if (viewType === "filter1" || viewType === "filter2" || viewType === "filter3") {
            return {
                headers: CLIENT_VIEW_EXCEL_HEADERS[viewType],
                rows: items.map((item) => getClientViewExcelRow(item, viewType)),
            };
        }
        return buildExcelExportData(items);
    };

    const buildExportDataByView = (items, viewType = clientViewFilterType) => {
        if (!Array.isArray(items) || items.length === 0) {
            return { headers: [], rows: [] };
        }

        if (viewType === "filter1" || viewType === "filter2" || viewType === "filter3") {
            const headers = CLIENT_VIEW_EXPORT_HEADERS[viewType];
            const rows = items.map((item) => getClientViewExportRow(item, viewType));
            return { headers, rows };
        }

        if (viewType === "all") {
            const headers = [
                "CLIENT",
                "VESSEL",
                STOCK_WARNING_HEADING,
                "WAREHOUSE ID",
                "SUPPLIER",
                "REQ NO",
                "PO#",
                "DG/UN NUMBER",
                "BOXES",
                "ACTUAL WEIGHT",
                "TOTAL VOLUME CBN (THE EYE)",
                "ORIGIN",
                "VIA HUB 1",
                "VIA HUB 2",
                "AP DESTINATION",
                "DESTINATION",
                "SHIPPING DOCS",
                "EXPORT DOCS 1",
                "EXPORT DOCS 2",
                "STOCK STATUS",
                "DATE ON STOCK",
                "SO NUMBER",
                "CURRENCY",
                "VALUE",
                STOCK_T1_HEADING,
                STOCK_BRAND_ISSUE_HEADING,
            ];
            const rows = items.map((item) => [
                getDisplayName(item.client_id || item.client) || "-",
                getDisplayName(item.vessel_id || item.vessel) || "-",
                item.warning || "-",
                item.warehouse_text || item.warehouse_new || item.warehouse_id || item.stock_warehouse || item.warehouse || "-",
                getDisplayName(item.supplier_id || item.supplier) || "-",
                (item.req_no || "-").replace(/\n/g, " "),
                (item.po_text || "-").replace(/\n/g, " "),
                item.dg_un || "-",
                item.item ?? item.items ?? item.item_id ?? item.stock_items_quantity ?? "-",
                item.weight_kg ?? item.weight_kgs ?? "-",
                item.total_volume_cbm ?? item.cbm_total ?? item.cbm ?? "-",
                item.origin_text || "-",
                getStockViaHub1Display(item),
                getStockViaHub2Display(item),
                formatStockDestinationDisplay(item, "ap"),
                formatStockDestinationDisplay(item, "destination"),
                item.shipping_doc || "-",
                item.export_doc || "-",
                item.export_doc_2 || "-",
                getStatusLabel(item.stock_status) || "-",
                formatDate(item.date_on_stock) || "-",
                item.so_id ? getSoNumberName(item.so_id) : (item.stock_so_number ? getSoNumberNameFromNumber(item.stock_so_number) : ensureSoPrefix(item.so_number)),
                getDisplayName(item.currency_id || item.currency) || "-",
                formatStockValueDisplay(item.value),
                formatStockT1Display(item.t_1),
                formatStockT1Display(item.brand_issue),
            ]);
            return { headers, rows };
        }

        return { headers: [], rows: [] };
    };

    const getClientViewCopyValues = (item) => {
        const soNumber = item.so_id
            ? getSoNumberName(item.so_id)
            : (item.stock_so_number ? getSoNumberNameFromNumber(item.stock_so_number) : ensureSoPrefix(item.so_number)) || "-";
        return {
            client: getDisplayName(item.client_id || item.client) || "-",
            vessel: getDisplayName(item.vessel_id || item.vessel) || "-",
            warning: item.warning || "-",
            supplier: getDisplayName(item.supplier_id || item.supplier) || "-",
            po: item.po_text || "-",
            req_no: item.req_no || "-",
            stock_status: getStatusLabel(item.stock_status) || "-",
            boxes: item.item ?? item.items ?? item.item_id ?? item.stock_items_quantity ?? "-",
            kg: item.weight_kg ?? item.weight_kgs ?? "-",
            lwh_text: item.lwh_text || "-",
            t_1: formatStockT1Display(item.t_1),
            brand_issue: formatStockT1Display(item.brand_issue),
            narvi_stock_via_hub1: getStockViaHub1Display(item),
            narvi_stock_via_hub2: getStockViaHub2Display(item),
            destination: formatStockDestinationDisplay(item, "destination"),
            dg_un: item.dg_un || "-",
            so_number: soNumber,
            warehouse_id: item.warehouse_text || getDisplayName(item.warehouse_new) || item.warehouse_new || item.stock_warehouse || item.warehouse || "-",
            shipping_docs: item.shipping_doc || "-",
            export_doc_1: item.export_doc || "-",
            export_doc_2: item.export_doc_2 || "-",
            cur: getDisplayName(item.currency_id || item.currency) || "-",
            value: formatStockValueDisplay(item.value),
            date_on_stock: formatDate(item.date_on_stock) || item.date_on_stock || item.stock_date || item.create_date || "-",
            origin: item.origin_text || "-",
            narvi_stock_ap_destination: formatStockDestinationDisplay(item, "ap"),
        };
    };

    const buildClientViewCopyData = (items, viewType = clientViewFilterType) => {
        if (!Array.isArray(items) || items.length === 0) {
            return { headers: [], rows: [] };
        }
        const columns = (CLIENT_VIEW_TABLE_COLUMNS[viewType] || CLIENT_VIEW_TABLE_COLUMNS.filter1)
            .filter((column) => !["client", "vessel"].includes(column.key));
        return {
            headers: columns.map((column) => column.label),
            rows: items.map((item) => {
                const values = getClientViewCopyValues(item);
                return columns.map((column) => values[column.key] ?? "-");
            }),
        };
    };

    const omitInternalCopyColumns = ({ headers = [], rows = [] } = {}) => {
        const keepIdx = headers
            .map((header, index) => {
                const label = String(header || "").toUpperCase().replace(/\s+/g, " ").trim();
                const isInternal = label === "CLIENT" || label === "VESSEL";
                return isInternal ? -1 : index;
            })
            .filter((index) => index >= 0);
        return {
            headers: keepIdx.map((index) => headers[index]),
            rows: (rows || []).map((row) => keepIdx.map((index) => row[index])),
        };
    };

    const buildCostRequestCopyData = (items, viewType = clientViewFilterType) => {
        const data = (viewType === "filter1" || viewType === "filter2" || viewType === "filter3")
            ? buildClientViewCopyData(items, viewType)
            : omitInternalCopyColumns(buildExcelExportData(items));
        if (!data.headers.length) {
            return { headers: [], rows: [] };
        }
        return {
            ...data,
            extraTables: [buildSelectedTotalsCopyTable(items)],
        };
    };

    const copyItemsToClipboard = async (selectedItems, buildData) => {
        if (!Array.isArray(selectedItems) || selectedItems.length === 0 || !buildData) return;

        const { headers, rows, extraTables = [] } = buildData(selectedItems);
        if (!headers.length) return;

        const normalizeCopyHeader = (header) =>
            String(header || "")
                .toUpperCase()
                .replace(/\s+/g, " ")
                .trim();

        // Keep Req / PO / LWH readable when pasted into Excel/Word (they wrap when too narrow)
        const getCopyColumnMinWidthPx = (header) => {
            const h = normalizeCopyHeader(header);
            if (h === "REQ NO") return 200;
            if (h === "PO #" || h === "PO#" || h === "PO NUMBER") return 260;
            if (h === "LWH" || h === "LWH TEXT") return 180;
            if (isStockT1Heading(header) || h.startsWith("WARNING")) return 180;
            return 90;
        };

        const getCopyColumnMaxWidthPx = (header) => {
            const h = normalizeCopyHeader(header);
            if (h === "LWH" || h === "LWH TEXT") return 480;
            const minW = getCopyColumnMinWidthPx(header);
            return minW > 90 ? 420 : 320;
        };

        const getCopyColumnExtraStyle = (header) => {
            const minW = getCopyColumnMinWidthPx(header);
            if (minW <= 90) return "";
            return `min-width:${minW}px;width:${minW}px;white-space:nowrap;`;
        };

        const thStyle = 'border:1px solid #333;padding:6px 8px;background:#f0f0f0;font-weight:700;text-align:left;vertical-align:top;';
        const tdStyle = 'border:1px solid #333;padding:6px 8px;text-align:left;vertical-align:top;';
        const escapeHtml = (value) => String(value ?? "-")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");

        const renderHtmlTable = (tableHeaders, tableRows) => {
            let html = '<table style="border-collapse:collapse;font-family:Arial,sans-serif;border:1px solid #333;"><thead><tr>';
            tableHeaders.forEach((header) => {
                html += `<th style="${thStyle}${getCopyColumnExtraStyle(header)}">${escapeHtml(header)}</th>`;
            });
            html += '</tr></thead><tbody>';
            tableRows.forEach((row) => {
                html += '<tr>';
                row.forEach((cell, colIdx) => {
                    const cellHtml = escapeHtml(cell).replace(/\n/g, '<br>');
                    html += `<td style="${tdStyle}${getCopyColumnExtraStyle(tableHeaders[colIdx])}">${cellHtml}</td>`;
                });
                html += '</tr>';
            });
            html += '</tbody></table>';
            return html;
        };

        let htmlTable = renderHtmlTable(headers, rows);
        extraTables.forEach((table) => {
            if (!table?.headers?.length) return;
            htmlTable += '<br><br>';
            if (table.title) {
                htmlTable += `<div style="font-family:Arial,sans-serif;font-weight:700;margin:0 0 6px;">${escapeHtml(table.title)}</div>`;
            }
            htmlTable += renderHtmlTable(table.headers, table.rows || []);
        });

        const generatePlainText = () => {
            const tableToPlain = (tableHeaders, tableRows) => {
                let text = `${tableHeaders.join('\t')}\n`;
                tableRows.forEach((row) => {
                    text += `${row.map((cell) => String(cell ?? "-").replace(/\n/g, " ")).join('\t')}\n`;
                });
                return text;
            };
            let plainText = tableToPlain(headers, rows);
            extraTables.forEach((table) => {
                if (!table?.headers?.length) return;
                plainText += '\n';
                if (table.title) plainText += `${table.title}\n`;
                plainText += tableToPlain(table.headers, table.rows || []);
            });
            return plainText;
        };

        const renderTableImageBlob = async () => {
            const charWidth = 7;
            const basePadding = 20;
            const headerHeight = 30;
            const rowHeight = 26;
            const titleHeight = 22;
            const tableGap = 24;

            const measureCopyTable = (tableHeaders, tableRows) => {
                const normalizedRows = [tableHeaders, ...(tableRows || [])].map((row) =>
                    (row || []).map((cell) => String(cell ?? "-").replace(/\s+/g, " ").trim())
                );
                const colWidths = tableHeaders.map((header, colIdx) => {
                    const maxLen = Math.max(...normalizedRows.map((r) => (r[colIdx] || "").length));
                    const minW = getCopyColumnMinWidthPx(header);
                    const maxW = getCopyColumnMaxWidthPx(header);
                    return Math.max(minW, Math.min(maxW, maxLen * charWidth + basePadding));
                });
                const tableWidth = colWidths.reduce((sum, w) => sum + w, 0);
                const tableHeight = headerHeight + ((tableRows || []).length * rowHeight);
                return { colWidths, tableWidth, tableHeight };
            };

            const drawCopyTable = (ctx, originY, tableHeaders, tableRows, metrics) => {
                const { colWidths, tableWidth, tableHeight } = metrics;
                ctx.fillStyle = "#f0f0f0";
                ctx.fillRect(0, originY, tableWidth, headerHeight);

                ctx.strokeStyle = "#333333";
                ctx.lineWidth = 1;
                const yLines = [0, headerHeight, ...((tableRows || []).map((_, idx) => headerHeight + ((idx + 1) * rowHeight)))];
                yLines.forEach((offset) => {
                    ctx.beginPath();
                    ctx.moveTo(0, originY + offset + 0.5);
                    ctx.lineTo(tableWidth, originY + offset + 0.5);
                    ctx.stroke();
                });
                let x = 0;
                colWidths.forEach((w) => {
                    ctx.beginPath();
                    ctx.moveTo(x + 0.5, originY);
                    ctx.lineTo(x + 0.5, originY + tableHeight);
                    ctx.stroke();
                    x += w;
                });
                ctx.beginPath();
                ctx.moveTo(tableWidth + 0.5, originY);
                ctx.lineTo(tableWidth + 0.5, originY + tableHeight);
                ctx.stroke();

                ctx.fillStyle = "#000000";
                ctx.font = "12px Arial";
                ctx.textBaseline = "middle";
                let xCursor = 0;
                tableHeaders.forEach((header, idx) => {
                    ctx.fillText(String(header || "-"), xCursor + 6, originY + headerHeight / 2);
                    xCursor += colWidths[idx];
                });
                (tableRows || []).forEach((row, rowIdx) => {
                    let colX = 0;
                    row.forEach((cell, colIdx) => {
                        ctx.fillText(
                            String(cell ?? "-"),
                            colX + 6,
                            originY + headerHeight + (rowIdx * rowHeight) + (rowHeight / 2)
                        );
                        colX += colWidths[colIdx];
                    });
                });
            };

            const copyTables = [
                { headers, rows },
                ...extraTables.filter((table) => table?.headers?.length),
            ];
            if (!copyTables[0].headers.length) return null;

            const layouts = [];
            let originY = 0;
            let maxWidth = 0;
            copyTables.forEach((table, index) => {
                const metrics = measureCopyTable(table.headers, table.rows || []);
                const title = index > 0 ? (table.title || "") : "";
                const titleSpace = title ? titleHeight : 0;
                layouts.push({ table, metrics, title, originY: originY + titleSpace, titleY: originY });
                maxWidth = Math.max(maxWidth, metrics.tableWidth);
                originY += titleSpace + metrics.tableHeight + (index < copyTables.length - 1 ? tableGap : 0);
            });

            const canvas = document.createElement("canvas");
            canvas.width = maxWidth + 1;
            canvas.height = originY + 1;
            const ctx = canvas.getContext("2d");
            if (!ctx) return null;

            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            layouts.forEach(({ table, metrics, title, originY: tableY, titleY }) => {
                if (title) {
                    ctx.fillStyle = "#000000";
                    ctx.font = "bold 12px Arial";
                    ctx.textBaseline = "middle";
                    ctx.fillText(title, 6, titleY + titleHeight / 2);
                }
                drawCopyTable(ctx, tableY, table.headers, table.rows || [], metrics);
            });

            return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png"));
        };

        try {
            const imageBlob = await renderTableImageBlob();
            let copied = false;

            if (navigator.clipboard && window.ClipboardItem) {
                const htmlBlob = new Blob([htmlTable], { type: "text/html" });
                const payloads = [];
                if (imageBlob) {
                    payloads.push({
                        "text/html": htmlBlob,
                        "image/png": imageBlob,
                    });
                }
                payloads.push({ "text/html": htmlBlob });
                if (imageBlob) {
                    payloads.push({ "image/png": imageBlob });
                }
                for (const payload of payloads) {
                    try {
                        await navigator.clipboard.write([new ClipboardItem(payload)]);
                        copied = true;
                        break;
                    } catch {
                        copied = false;
                    }
                }
            }

            if (!copied) {
                const onCopy = (event) => {
                    event.preventDefault();
                    event.clipboardData.setData("text/html", htmlTable);
                    if (imageBlob) {
                        try {
                            event.clipboardData.items.add(imageBlob);
                        } catch {
                            // image optional in this fallback
                        }
                    }
                };
                document.addEventListener("copy", onCopy, true);
                copied = document.execCommand("copy");
                document.removeEventListener("copy", onCopy, true);
            }

            if (!copied) {
                throw new Error("Clipboard copy failed");
            }

            toast({
                title: "Copied!",
                description: `${selectedItems.length} row(s) copied to clipboard`,
                status: "success",
                duration: 2000,
                isClosable: true,
            });
        } catch (err) {
            console.error('Failed to copy:', err);
            toast({
                title: "Error",
                description: "Failed to copy to clipboard",
                status: "error",
                duration: 2000,
                isClosable: true,
            });
        }
    };

    // All selected items for copy / export (all searches); tells the user when some were left out
    const takeClientViewSelectedItems = () => {
        if (clientViewSkippedCount > 0) {
            toast({ title: "Some items skipped", description: `${clientViewSkippedCount} selected item(s) could not be found and were left out.`, status: "warning", duration: 3000, isClosable: true });
        }
        return clientViewSelectedItems;
    };

    const handleCopyClientViewSelectedRows = async () => {
        if (clientViewSelectedRows.size === 0) return;
        const selectedItems = takeClientViewSelectedItems();
        if (selectedItems.length === 0) {
            toast({ title: "No matching rows", description: "Please refresh selection and try again.", status: "warning", duration: 2200, isClosable: true });
            return;
        }
        await copyItemsToClipboard(selectedItems, (items) => buildClientViewCopyData(items, clientViewFilterType));
    };

    // All selected items for copy / export (all searches); tells the user when some were left out
    const takeStockViewSelectedItems = () => {
        if (stockViewSkippedCount > 0) {
            toast({ title: "Some items skipped", description: `${stockViewSkippedCount} selected item(s) could not be found and were left out.`, status: "warning", duration: 3000, isClosable: true });
        }
        return stockViewSelectedItems;
    };

    const handleCopyStockViewSelectedRows = async () => {
        if (selectedRows.size === 0) return;
        const selectedItems = takeStockViewSelectedItems();
        if (selectedItems.length === 0) {
            toast({ title: "No matching rows", description: "Please refresh selection and try again.", status: "warning", duration: 2200, isClosable: true });
            return;
        }
        await copyItemsToClipboard(selectedItems, buildExcelExportData);
    };

    const handleCopySelectedRows = handleCopyClientViewSelectedRows;

    const buildSelectedTotalsCopyData = (items) => {
        const table = buildSelectedTotalsCopyTable(items);
        return { headers: table.headers, rows: table.rows };
    };

    const handleCopyClientViewSelectedTotals = async () => {
        if (clientViewSelectedItems.length === 0) {
            toast({ title: "No selection", description: "Select one or more rows first.", status: "warning", duration: 2000, isClosable: true });
            return;
        }
        await copyItemsToClipboard(clientViewSelectedItems, buildSelectedTotalsCopyData);
    };

    const handleCopyCostRequestStockView = async () => {
        if (selectedRows.size === 0) return;
        const selectedItems = takeStockViewSelectedItems();
        if (selectedItems.length === 0) {
            toast({ title: "No matching rows", description: "Please refresh selection and try again.", status: "warning", duration: 2200, isClosable: true });
            return;
        }
        await copyItemsToClipboard(selectedItems, (items) => buildCostRequestCopyData(items, "stock"));
    };

    const handleCopyCostRequestClientView = async () => {
        if (clientViewSelectedRows.size === 0) return;
        const selectedItems = takeClientViewSelectedItems();
        if (selectedItems.length === 0) {
            toast({ title: "No matching rows", description: "Please refresh selection and try again.", status: "warning", duration: 2200, isClosable: true });
            return;
        }
        await copyItemsToClipboard(selectedItems, (items) => buildCostRequestCopyData(items, clientViewFilterType));
    };

    const downloadExcelCsv = (items, filePrefix, viewType = clientViewFilterType, buildDataOverride) => {
        const { headers, rows } = buildDataOverride
            ? buildDataOverride(items)
            : buildExportDataByView(items, viewType);
        if (headers.length === 0 || rows.length === 0) {
            toast({ title: "No data", description: "No rows available to export.", status: "warning", duration: 2200, isClosable: true });
            return;
        }
        const aoa = [headers, ...rows];
        const worksheet = XLSX.utils.aoa_to_sheet(aoa);
        worksheet["!autofilter"] = {
            ref: XLSX.utils.encode_range({
                s: { c: 0, r: 0 },
                e: { c: headers.length - 1, r: Math.max(rows.length, 1) },
            })
        };
        worksheet["!cols"] = headers.map(() => ({ wch: 20 }));
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Stocklist");

        const dateTag = new Date().toISOString().slice(0, 10);
        XLSX.writeFile(workbook, `${filePrefix}-${dateTag}.xlsx`);
    };

    const buildStocklistPdfDocument = async (headers, rows, splitAt, { singleTable = false } = {}) => {
        const contentLeft = 30;
        const contentTop = 160;
        const contentRight = 24;
        const tableStartY = contentTop + 38;
        const recordGap = 30;
        const numberLabelHeight = 5;

        const doc = new jsPDF({
            orientation: "portrait",
            unit: "pt",
            format: "a4",
            compress: true,
        });
        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();
        const tableWidth = pageWidth - contentLeft - contentRight;

        let letterheadDataUrl = null;
        const drawLetterhead = () => {
            if (!letterheadDataUrl) return;
            doc.addImage(letterheadDataUrl, "JPEG", 0, 0, pageWidth, pageHeight);
        };

        try {
            letterheadDataUrl = await new Promise((resolve, reject) => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement("canvas");
                    canvas.width = img.width;
                    canvas.height = img.height;
                    const ctx = canvas.getContext("2d");
                    if (!ctx) {
                        reject(new Error("Canvas unavailable"));
                        return;
                    }
                    ctx.drawImage(img, 0, 0);
                    resolve(canvas.toDataURL("image/jpeg"));
                };
                img.onerror = reject;
                img.src = narviLetterheadPrint;
            });
            drawLetterhead();
        } catch (e) {
            console.error("Failed to load stocklist letterhead image for PDF:", e);
        }

        const generatedAt = formatDateTimeDMYFull(new Date());
        const recordCount = rows.length;

        doc.setFontSize(12);
        doc.text(`Stocklist Export (${recordCount} record${recordCount === 1 ? "" : "s"})`, contentLeft, contentTop);
        doc.setFontSize(9);
        doc.text(`Generated: ${generatedAt}`, contentLeft, contentTop + 14);

        const commonTableOptions = {
            margin: { top: tableStartY, right: contentRight, bottom: 24, left: contentLeft },
            theme: "grid",
            styles: {
                fontSize: 7,
                cellPadding: 2,
                overflow: "linebreak",
                valign: "top",
                lineColor: PDF_TABLE_BORDER_COLOR,
                lineWidth: PDF_TABLE_BORDER_WIDTH,
            },
            tableWidth,
            showHead: true,
            rowPageBreak: "avoid",
            didDrawPage: (hookData) => {
                if (hookData.pageNumber > 1) {
                    drawLetterhead();
                    hookData.settings.margin.top = tableStartY;
                }
            },
        };

        let currentY = tableStartY;

        if (singleTable) {
            autoTable(doc, withPdfEmojiCells(doc, {
                ...commonTableOptions,
                head: [headers],
                body: rows.map((row) => row.map((cell) => String(cell ?? ""))),
                startY: currentY,
                headStyles: PDF_TABLE_HEAD_STYLES,
                bodyStyles: PDF_TABLE_BODY_STYLES,
            }));
            return doc;
        }

        rows.forEach((row, recordIndex) => {
            const row1Headers = headers.slice(0, splitAt);
            const row1Values = row.slice(0, splitAt);
            const row2Headers = headers.slice(splitAt);
            const row2Values = row.slice(splitAt);

            if (recordIndex > 0 && currentY > pageHeight - 100) {
                doc.addPage();
                drawLetterhead();
                currentY = tableStartY;
            }

            doc.setFontSize(8);
            doc.setFont(undefined, "bold");
            doc.setTextColor(...PDF_RECORD_LABEL_COLOR);
            doc.text(`# ${recordIndex + 1}`, contentLeft, currentY);
            currentY += numberLabelHeight;

            autoTable(doc, withPdfEmojiCells(doc, {
                ...commonTableOptions,
                head: [row1Headers],
                body: [row1Values.map((cell) => String(cell ?? ""))],
                startY: currentY,
                headStyles: PDF_TABLE_HEAD_STYLES,
                bodyStyles: PDF_TABLE_BODY_STYLES,
            }));

            currentY = doc.lastAutoTable.finalY + 4;

            if (row2Headers.length > 0) {
                autoTable(doc, withPdfEmojiCells(doc, {
                    ...commonTableOptions,
                    head: [row2Headers],
                    body: [row2Values.map((cell) => String(cell ?? ""))],
                    startY: currentY,
                    headStyles: PDF_TABLE_HEAD_STYLES,
                    bodyStyles: PDF_TABLE_BODY_STYLES,
                }));

                currentY = doc.lastAutoTable.finalY;
            }

            if (recordIndex < rows.length - 1) {
                const lineY = currentY + recordGap / 2;
                doc.setDrawColor(...PDF_RECORD_LABEL_COLOR);
                doc.setLineWidth(0.75);
                // doc.line(contentLeft, lineY, pageWidth - contentRight, lineY);
                currentY += recordGap;
            }

            doc.setTextColor(0, 0, 0);
        });

        return doc;
    };

    const handleClosePdfPreview = useCallback(() => {
        if (pdfPreviewBlobUrlRef.current) {
            URL.revokeObjectURL(pdfPreviewBlobUrlRef.current);
            pdfPreviewBlobUrlRef.current = null;
        }
        setPdfPreviewUrl(null);
        pdfDocRef.current = null;
        onPdfPreviewClose();
    }, [onPdfPreviewClose]);

    const handleDownloadFromPdfPreview = useCallback(() => {
        const doc = pdfDocRef.current;
        if (!doc || !pdfDownloadFilePrefix) return;
        const dateTag = new Date().toISOString().slice(0, 10);
        doc.save(`${pdfDownloadFilePrefix}-${dateTag}.pdf`);
    }, [pdfDownloadFilePrefix]);

    const handlePrintFromPdfPreview = useCallback(() => {
        const win = pdfPreviewIframeRef.current?.contentWindow;
        if (!win) return;
        win.focus();
        win.print();
    }, []);

    const openStocklistPdfPreview = async (items, filePrefix, viewType = clientViewFilterType, buildDataOverride) => {
        const { headers, rows } = buildDataOverride
            ? buildDataOverride(items)
            : buildExportDataByView(items, viewType);
        if (headers.length === 0 || rows.length === 0) {
            toast({ title: "No data", description: "No rows available to export.", status: "warning", duration: 2200, isClosable: true });
            return;
        }

        const splitAt = buildDataOverride
            ? PDF_EXPORT_SPLIT_AT.viewEdit
            : (PDF_EXPORT_SPLIT_AT[viewType] ?? PDF_EXPORT_SPLIT_AT.viewEdit);
        const singleTable = !buildDataOverride && viewType === "filter1";

        setIsPdfPreviewLoading(true);
        try {
            const doc = await buildStocklistPdfDocument(headers, rows, splitAt, { singleTable });
            pdfDocRef.current = doc;
            setPdfPreviewTitle(`Stocklist Export (${rows.length} record${rows.length === 1 ? "" : "s"})`);
            setPdfDownloadFilePrefix(filePrefix);

            const blob = doc.output("blob");
            if (pdfPreviewBlobUrlRef.current) {
                URL.revokeObjectURL(pdfPreviewBlobUrlRef.current);
                pdfPreviewBlobUrlRef.current = null;
            }
            const url = URL.createObjectURL(blob);
            pdfPreviewBlobUrlRef.current = url;
            setPdfPreviewUrl(url);
            onPdfPreviewOpen();
        } catch (error) {
            console.error("Failed to build stocklist PDF:", error);
            toast({
                title: "PDF failed",
                description: "Could not generate stocklist PDF.",
                status: "error",
                duration: 3000,
                isClosable: true,
            });
        } finally {
            setIsPdfPreviewLoading(false);
        }
    };

    useEffect(
        () => () => {
            if (pdfPreviewBlobUrlRef.current) {
                URL.revokeObjectURL(pdfPreviewBlobUrlRef.current);
            }
        },
        []
    );

    const downloadPdfFile = openStocklistPdfPreview;

    // Build print/PDF document HTML for client view items
    const buildClientViewPrintHtml = (items, viewType = clientViewFilterType) => {
        if (!items || items.length === 0) return "";

        const exportViewType = viewType === "filter1" || viewType === "filter2" || viewType === "filter3"
            ? viewType
            : clientViewFilterType;
        const { headers } = buildExportDataByView(items, exportViewType);
        const escapeHtml = (value) => String(value ?? "-")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");

        const headerRow = `<tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr>`;

        let vesselTables = "";

        if (exportViewType === "filter1") {
            const { rows } = buildExportDataByView(items, exportViewType);
            const bodyRows = rows.map((row) =>
                `<tr>${row.map((cell) => `<td>${escapeHtml(cell).replace(/\n/g, "<br/>")}</td>`).join("")}</tr>`
            ).join("");
            vesselTables = `
                <table>
                    <thead>${headerRow}</thead>
                    <tbody>${bodyRows}</tbody>
                </table>
            `;
        } else {
            // Group items by vessel so each vessel has its own table.
            const groups = new Map();
            items.forEach(item => {
                const vesselName = getDisplayName(item.vessel_id || item.vessel) || "-";
                if (!groups.has(vesselName)) {
                    groups.set(vesselName, []);
                }
                groups.get(vesselName).push(item);
            });

            groups.forEach((groupItems, vesselName) => {
                let bodyRows = "";
                groupItems.forEach(item => {
                    const { rows } = buildExportDataByView([item], exportViewType);
                    const row = rows[0] || [];
                    bodyRows += `<tr>${row.map((cell) => `<td>${escapeHtml(cell).replace(/\n/g, "<br/>")}</td>`).join("")}</tr>`;
                });

                vesselTables += `
                    <h3>Vessel: ${escapeHtml(vesselName)}</h3>
                    <table>
                        <thead>${headerRow}</thead>
                        <tbody>${bodyRows}</tbody>
                    </table>
                `;
            });
        }

        return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Stocklist - Client View</title>
<style>
    @page{
        size:A4 portrait;
        margin:0;
    }
    body{
        font-family: Arial, sans-serif;
        margin:0;
        padding:160pt 24pt 24pt 30pt;
        background-color:#ffffff;
        position:relative;
        background-image:url('${narviLetterheadPrint}');
        background-size:100% 100%;
        background-repeat:no-repeat;
        background-position:top left;
    }
    .container{
        margin:0;
        padding:0;
        position:relative;
        z-index:2;
    }
    table{
        border-collapse:collapse;
        width:100%;
        table-layout:fixed;
        background:transparent;
        font-size:7pt;
    }
    thead th{
        background:rgb(28, 74, 149);
        border:1px solid rgb(28, 74, 149);
        padding:2pt 3pt;
        text-align:left;
        font-weight:700;
        color:#ffffff;
        white-space:normal;
        word-break:break-word;
        overflow-wrap:anywhere;
        line-height:1.2;
    }
    tbody td{
        border:1px solid #dde3f0;
        padding:2pt 3pt;
        vertical-align:top;
        white-space:normal;
        word-break:break-word;
        overflow-wrap:anywhere;
        line-height:1.2;
    }
    tbody tr:nth-child(even){
        background:#f7faff;
    }
    h3{
        margin:12pt 0 6pt;
        font-size:12pt;
        color:#21335b;
    }
    .no-print{
        margin:10px 0;
        font-size:9pt;
        color:#777;
    }
    @media print{
        html, body{width:100%;}
        body{
            margin:0;
            padding:160pt 24pt 24pt 30pt;
            background:#fff;
            background-image:url('${narviLetterheadPrint}');
            background-size:100% 100%;
            background-repeat:no-repeat;
            background-position:top left;
            -webkit-print-color-adjust:exact;
            print-color-adjust:exact;
        }
        .container{padding:0;}
        table{font-size:7pt;}
        thead th, tbody td{padding:2pt 3pt;}
        .no-print{display:none;}
    }
</style></head>
<body>
    <div class="container">

    ${vesselTables}
    </div>
    <script>window.onload=function(){window.print();}</script>
</body></html>`;
    };

    // Print single row (client view) – opens print window for one item
    const handlePrintClientViewRow = useEventCallback((item) => {
        const printHtml = buildClientViewPrintHtml([item]);
        const printWindow = window.open("", "_blank");
        if (!printWindow) {
            toast({ title: "Blocked", description: "Please allow popups to print.", status: "warning", duration: 3000, isClosable: true });
            return;
        }
        printWindow.document.write(printHtml);
        printWindow.document.close();
        toast({ title: "Print", description: "Print dialog opened. Choose 'Save as PDF' to export.", status: "info", duration: 2000, isClosable: true });
    });

    // Print selected rows (client view) – opens print window for selected items as PDF-ready table
    const handlePrintClientViewSelected = async () => {
        if (clientViewSelectedRows.size === 0) {
            toast({ title: "No selection", description: "Select one or more rows first.", status: "warning", duration: 2000, isClosable: true });
            return;
        }
        const selectedItems = takeClientViewSelectedItems();
        if (selectedItems.length === 0) {
            toast({ title: "No matching rows", description: "Please refresh selection and try again.", status: "warning", duration: 2200, isClosable: true });
            return;
        }
        await downloadPdfFile(selectedItems, "stocklist-client-view", clientViewFilterType);
    };

    const handleExportClientViewSelectedExcel = () => {
        if (clientViewSelectedRows.size === 0) {
            toast({ title: "No selection", description: "Select one or more rows first.", status: "warning", duration: 2000, isClosable: true });
            return;
        }
        const selectedItems = takeClientViewSelectedItems();
        if (selectedItems.length === 0) {
            toast({ title: "No matching rows", description: "Please refresh selection and try again.", status: "warning", duration: 2200, isClosable: true });
            return;
        }
        downloadExcelCsv(selectedItems, "stocklist-client-view", clientViewFilterType, (items) =>
            buildClientViewExcelExportData(items, clientViewFilterType)
        );
        toast({ title: "Excel export", description: `${selectedItems.length} row(s) exported.`, status: "success", duration: 2200, isClosable: true });
    };

    // Print selected rows (stock view/edit) – opens print window for selected items
    const handlePrintStockViewSelected = async () => {
        if (selectedRows.size === 0) {
            toast({ title: "No selection", description: "Select one or more rows first.", status: "warning", duration: 2000, isClosable: true });
            return;
        }
        const selectedItems = takeStockViewSelectedItems();
        if (selectedItems.length === 0) {
            toast({ title: "No matching rows", description: "Please refresh selection and try again.", status: "warning", duration: 2200, isClosable: true });
            return;
        }
        await downloadPdfFile(selectedItems, "stocklist-view-edit", "all", buildPdfExportData);
    };

    const openMergePdf = (preset) => {
        const ids = Array.from(selectedRows);
        const problem = validateMergeIds(ids);
        if (problem) {
            toast({ title: "Merge PDF", description: problem, status: "warning", duration: 3000, isClosable: true });
            return;
        }
        setMergePdfRequest({ preset, ids });
    };

    const handleExportStockViewSelectedExcel = () => {
        if (selectedRows.size === 0) {
            toast({ title: "No selection", description: "Select one or more rows first.", status: "warning", duration: 2000, isClosable: true });
            return;
        }
        const selectedItems = takeStockViewSelectedItems();
        if (selectedItems.length === 0) {
            toast({ title: "No matching rows", description: "Please refresh selection and try again.", status: "warning", duration: 2200, isClosable: true });
            return;
        }
        downloadExcelCsv(selectedItems, "stocklist-view-edit", "all", buildExcelExportData);
        toast({ title: "Excel export", description: `${selectedItems.length} row(s) exported.`, status: "success", duration: 2200, isClosable: true });
    };

    // Handle create new - navigate to form page
    const handleCreateNew = () => {
        history.push("/admin/stock-list/form");
    };

    const getStockViewSelectionState = () => ({
        ids: Array.from(selectedRows),
        snapshots: selectionSnapshots,
        isViewingSelected,
    });

    const applyStockViewSelection = (next) => {
        setSelectedRows(new Set(next.ids));
        setSelectionSnapshots(next.snapshots);
        setIsViewingSelected(next.isViewingSelected);
    };

    // Adds rows (with a copy of each row) to the selection; warns when the limit cuts some off
    const addRowsToStockViewSelection = (rows) => {
        const { state, skipped } = addToSelection(getStockViewSelectionState(), rows, STOCK_SELECTION_MAX);
        applyStockViewSelection(state);
        if (skipped > 0) {
            toast({
                title: "Selection limit reached",
                description: `Selection is limited to ${STOCK_SELECTION_MAX} items. ${skipped} were not added.`,
                status: "warning",
                duration: 3000,
                isClosable: true,
            });
        }
    };

    const removeFromStockViewSelection = (ids) => {
        applyStockViewSelection(removeFromSelection(getStockViewSelectionState(), ids));
    };

    const handleClearStockViewSelection = () => {
        setSelectedRows(new Set());
        setSelectionSnapshots({});
        setIsViewingSelected(false);
        clearStockSelection(stockViewSelectionScope);
    };

    // Handle row selection
    const handleRowSelect = useEventCallback((itemId, isSelected) => {
        if (!isSelected) {
            removeFromStockViewSelection([itemId]);
            return;
        }
        const row = displayedItems.find(item => item.id === itemId);
        if (row) addRowsToStockViewSelection([row]);
    });

    // Handle select all
    const handleSelectAll = useEventCallback((isSelected) => {
        if (isSelected) {
            // Select all items on current page
            addRowsToStockViewSelection(displayedItems);
        } else {
            // Deselect all items on current page
            removeFromStockViewSelection(displayedItems.map(item => item.id));
        }
    });

    // Server-side pagination: each API page is fetched separately, so we display all filtered items
    // from the current page (no client-side slice within the page)
    const displayedItems = useMemo(
        () => (activeTab === 0 ? getFilteredStockByStatus() : filteredAndSortedStock),
        [activeTab, getFilteredStockByStatus, filteredAndSortedStock]
    );
    const allFilteredItems = displayedItems;
    const allItemsSelected = displayedItems.length > 0 && displayedItems.every(item => selectedRows.has(item.id));
    const someItemsSelected = displayedItems.some(item => selectedRows.has(item.id));

    // For Stock View tab - check if all items on current page are selected
    const allPageItemsSelected = activeTab === 0
        ? displayedItems.length > 0 && displayedItems.every(item => selectedRows.has(item.id))
        : allItemsSelected;
    const somePageItemsSelected = activeTab === 0
        ? displayedItems.some(item => selectedRows.has(item.id))
        : someItemsSelected;
    const selectedOnPageCount = displayedItems.filter(item => selectedRows.has(item.id)).length;
    const clientSelectedOnPageCount = displayedItems.filter(item => clientViewSelectedRows.has(getStockRowKey(item))).length;
    const clientViewSelectedStatusGroups = useMemo(
        () => (clientIsViewingSelected ? classifySelectedItems(clientViewSelectedItems) : { onInstruction: [], archived: [] }),
        [clientIsViewingSelected, clientViewSelectedItems]
    );
    const stockViewEditLimitMessage = validateEditSelection(selectedRows.size);
    // Selected items that are now on a Shipping/Delivery Instruction or archived (shown in View Selected)
    const stockViewSelectedStatusGroups = useMemo(
        () => (isViewingSelected ? classifySelectedItems(stockViewSelectedItems) : { onInstruction: [], archived: [] }),
        [isViewingSelected, stockViewSelectedItems]
    );

    // Handle inline edit start - for single row
    // Helper to extract ID value (handles false, null, undefined, objects, Odoo tuples, and primitives)
    const extractId = (value, fallback = "") => {
        // If value is false/null/undefined/empty string, return fallback
        if (value === false || value === null || value === undefined || value === "") return fallback;
        // If value is 0, it's valid, return it as string
        if (value === 0) return "0";
        // Odoo many2one: [id, "Name"]
        if (Array.isArray(value)) {
            if (value.length === 0) return fallback;
            return extractId(value[0], fallback);
        }
        // If it's an object with id property
        if (typeof value === "object" && value !== null) {
            if (value.id !== undefined && value.id !== null && value.id !== false && value.id !== "") {
                return String(value.id);
            }
            return fallback;
        }
        // If it's a number or string, return as string
        if (typeof value === "number" || typeof value === "string") return String(value);
        return fallback;
    };

    // Normalize item data for editing - ensures all field names match what renderEditableCell expects
    const normalizeItemForEditing = (item) => {
        // Helper to get the actual ID value, handling false/null/undefined
        // Checks primaryField first, then fallbackFields in order
        const getFieldValue = (primaryField, ...fallbackFields) => {
            // Check primary field first
            const primaryValue = item[primaryField];
            if (primaryValue !== undefined && primaryValue !== null && primaryValue !== false && primaryValue !== "") {
                return extractId(primaryValue, "");
            }
            // Check fallback fields
            for (const field of fallbackFields) {
                const value = item[field];
                if (value !== undefined && value !== null && value !== false && value !== "") {
                    return extractId(value, "");
                }
            }
            return "";
        };

        return {
            ...item,
            // Normalize field names to match what renderEditableCell uses - convert IDs to strings for Select compatibility
            vessel_id: getFieldValue("vessel_id", "vessel"),
            supplier_id: getFieldValue("supplier_id", "supplier"),
            client_id: getFieldValue("client_id", "client"),
            // Keep raw PO text (can contain multiple lines)
            po_text: item.po_text || "",
            req_no: item.req_no || "",
            so_id: normalizeStockFormSoId(resolveStockSoIdForForm(item, shippingOrdersFromStock)) || "",
            si_number: getFieldValue("si_number") || "",
            di_no: getFieldValue("di_no") || "",
            origin_id: resolveOriginOptionId(item) ?? "",
            origin_text: normalizeStockOriginHubText(
                getStockLocationOptionName(item.origin_text) ||
                (typeof item.origin_text === "string" ? item.origin_text : "") ||
                ""
            ),
            narvi_stock_via_hub1_id: resolveStockLocationOptionId(item.narvi_stock_via_hub1),
            narvi_stock_via_hub2_id: resolveStockLocationOptionId(item.narvi_stock_via_hub2),
            narvi_stock_ap_destination_id: resolveStockLocationOptionId(item.narvi_stock_ap_destination),
            narvi_stock_destination_id: resolveStockLocationOptionId(item.narvi_stock_destination),
            warehouse_id: getFieldValue("warehouse_id", "stock_warehouse"),
            currency_id: getFieldValue("currency_id", "currency"),
            // Ensure numeric fields are preserved as strings for input compatibility
            item: item.item || item.items || item.item_id || item.stock_items_quantity || "", // BOXES field
            items: item.items || item.item_id || item.stock_items_quantity || "",
            weight_kg: item.weight_kg !== undefined && item.weight_kg !== null ? String(item.weight_kg || item.weight_kgs || "") : "",
            volume_cbm: item.volume_cbm !== undefined && item.volume_cbm !== null ? String(item.volume_cbm) : "",
            value: item.value !== undefined && item.value !== null && item.value !== false
                ? normalizeStockValueForForm(item.value)
                : "",
            // Preserve date fields (handle false as empty string)
            date_on_stock: item.date_on_stock && item.date_on_stock !== false ? item.date_on_stock : "",
            exp_ready_in_stock: item.exp_ready_in_stock && item.exp_ready_in_stock !== false ? (item.exp_ready_in_stock || item.ready_ex_supplier || "") : "",
            shipped_date: item.shipped_date && item.shipped_date !== false ? item.shipped_date : "",
            delivered_date: item.delivered_date && item.delivered_date !== false ? item.delivered_date : "",
            vessel_eta: item.vessel_eta && item.vessel_eta !== false ? item.vessel_eta : "",
            // Text fields
            si_combined: item.si_combined === false ? "" : (item.si_combined || ""),
            details: item.details || item.item_desc || "",
            dg_un: item.dg_un || "",
            t_1: item.t_1 || "",
            brand_issue: item.brand_issue || "",
            warning: item.warning || "",
            remarks: item.remarks || "",
            shipping_doc: item.shipping_doc || "",
            export_doc: item.export_doc || "",
            export_doc_2: item.export_doc_2 || "",
            vessel_destination: item.vessel_destination || item.vessel_destination_text || "",
            stock_status: item.stock_status || "",
        };
    };

    const handleEditStart = (item) => {
        const normalizedItem = normalizeItemForEditing(item);
        seedLocationPinsFromItem(item, normalizedItem);
        setEditingRowIds(new Set([item.id]));
        setEditingRowData({ [item.id]: normalizedItem });
    };

    // Handle bulk edit - make all selected rows editable
    const handleBulkEdit = () => {
        const selectedIds = Array.from(selectedRows);
        if (selectedIds.length > 0) {
            const selectedItems = filteredAndSortedStock.filter(item => selectedIds.includes(item.id));
            const newEditingData = {};
            selectedItems.forEach(item => {
                const normalizedItem = normalizeItemForEditing(item);
                seedLocationPinsFromItem(item, normalizedItem);
                newEditingData[item.id] = normalizedItem;
            });
            setEditingRowIds(new Set(selectedIds));
            setEditingRowData(newEditingData);
        }
    };

    const copyInlineValueToRowsBelow = useCallback((sourceItemId, fields, copyToAll = false) => {
        const fieldList = Array.isArray(fields) ? fields : [fields];

        setEditingRowData((prev) => {
            const sourceRow = prev[sourceItemId];
            if (!sourceRow) return prev;

            const orderedIds = filteredAndSortedStock
                .filter((i) => editingRowIds.has(i.id))
                .map((i) => i.id);
            const sourceIndex = orderedIds.indexOf(sourceItemId);
            if (sourceIndex < 0) return prev;

            const sourceValues = {};
            fieldList.forEach((fieldName) => {
                sourceValues[fieldName] = sourceRow[fieldName];
            });

            const newData = { ...prev };
            const targetIds = copyToAll
                ? orderedIds.slice(sourceIndex + 1)
                : orderedIds.slice(sourceIndex + 1, sourceIndex + 2);

            targetIds.forEach((targetId) => {
                newData[targetId] = {
                    ...newData[targetId],
                    ...sourceValues,
                };
            });

            return newData;
        });
    }, [filteredAndSortedStock, editingRowIds]);

    const wrapInlineAssignCell = useCallback((item, fields, content, enabled = true) => {
        if (!enabled || editingRowIds.size <= 1) {
            return content;
        }

        const orderedIds = filteredAndSortedStock
            .filter((i) => editingRowIds.has(i.id))
            .map((i) => i.id);
        const rowIndex = orderedIds.indexOf(item.id);

        return (
            <CellWithAssignMenu
                rowIndex={rowIndex}
                fields={fields}
                onCopy={(idx, flds, copyToAll) => copyInlineValueToRowsBelow(orderedIds[idx], flds, copyToAll)}
                totalRows={orderedIds.length}
            >
                {content}
            </CellWithAssignMenu>
        );
    }, [copyInlineValueToRowsBelow, editingRowIds, filteredAndSortedStock]);

    // Handle inline edit cancel - cancel all editing
    const handleEditCancel = () => {
        setEditingRowIds(new Set());
        setEditingRowData({});
    };

    // Handle inline edit cancel for single row
    const handleEditCancelRow = (itemId) => {
        setEditingRowIds(prev => {
            const newSet = new Set(prev);
            newSet.delete(itemId);
            return newSet;
        });
        setEditingRowData(prev => {
            const newData = { ...prev };
            delete newData[itemId];
            return newData;
        });
    };

    // Helper to normalize a value for comparison (handles different field name variations)
    const getNormalizedValue = (item, fieldVariations) => {
        for (const field of fieldVariations) {
            if (item[field] !== undefined && item[field] !== null && item[field] !== false && item[field] !== "") {
                return item[field];
            }
        }
        return null;
    };

    // Helper to compare values (handles different data types)
    const valuesAreEqual = (val1, val2) => stockUpdateValuesEqual(val1, val2);

    // Map frontend editingRowData to backend API payload structure - only include changed fields
    const buildPayload = (originalItem, editedData = null) => {
        // If no editedData, return payload with only stock_id (not id)
        if (!editedData) {
            return {
                stock_id: originalItem.id,
            };
        }

        // Helper to convert value to appropriate type
        const toValue = (val, defaultVal = false) => {
            if (val === null || val === undefined || val === "") return defaultVal;
            if (typeof val === "boolean") return val;
            if (typeof val === "number") return val;
            if (typeof val === "string" && val.trim() === "") return defaultVal;
            return val;
        };

        // Helper to convert number
        const toNumber = (val) => {
            if (!val && val !== 0) return 0;
            const num = typeof val === "string" ? parseFloat(val) : val;
            return isNaN(num) ? 0 : num;
        };

        // Helper to convert ID - extracts id from {id, name} objects for editing
        const toId = (val) => {
            if (!val && val !== 0) return false;
            if (typeof val === "string" && val.trim() === "") return false;
            if (typeof val === "object" && val !== null && val.id !== undefined) return String(val.id);
            return String(val);
        };

        // Helper to get original value (handles field variations)
        const getOriginalValue = (fieldVariations) => {
            for (const field of fieldVariations) {
                const val = originalItem[field];
                if (val !== undefined && val !== null) return val;
            }
            return null;
        };

        // Helper to get edited value (handles field variations).
        // Treat explicit null/"" as intentional clears when the key is present.
        const getEditedValue = (fieldVariations) => {
            for (const field of fieldVariations) {
                if (Object.prototype.hasOwnProperty.call(editedData, field)) {
                    return editedData[field];
                }
            }
            return undefined;
        };

        // Start with stock_id for update operations (DO NOT include id field)
        const payload = {
            stock_id: originalItem.id,
        };

        // Compare each field and only include changed ones
        const fieldMappings = [
            { backend: "stock_item_id", original: ["stock_item_id", "stock_id"], edited: ["stock_item_id"], transform: (v) => v || "" },
            { backend: "stock_status", original: ["stock_status"], edited: ["stock_status"], transform: (v) => v || "" },
            { backend: "client_id", original: ["client_id", "client"], edited: ["client_id"], transform: (v) => toValue(toId(v), false) },
            { backend: "supplier_id", original: ["supplier_id", "supplier"], edited: ["supplier_id"], transform: (v) => toValue(toId(v), false) },
            { backend: "vessel_id", original: ["vessel_id", "vessel"], edited: ["vessel_id"], transform: (v) => toValue(toId(v), false) },
            { backend: "pic_new", original: ["pic_new", "pic", "pic_id"], edited: ["pic_new"], transform: (v) => toValue(toId(v), false) },
            { backend: "item", original: ["item"], edited: ["item"], transform: (v) => v !== "" && v !== null && v !== undefined ? toNumber(v) || 0 : 0 }, // BOXES field - item count
            { backend: "item_id", original: ["item_id", "stock_items_quantity", "items"], edited: ["item_id", "stock_items_quantity", "items"], transform: (v) => toValue(toId(v), false) }, // Keep item_id for lines format
            { backend: "stock_items_quantity", original: ["stock_items_quantity", "items", "item_id"], edited: ["stock_items_quantity", "items"], transform: (v) => toValue(toId(v), false) },
            { backend: "currency_id", original: ["currency_id", "currency"], edited: ["currency_id"], transform: (v) => toValue(toId(v), false) },
            { backend: "origin_text", original: ["origin_text"], edited: ["origin_text"], transform: (v) => normalizeStockOriginHubText(v) },
            { backend: "narvi_stock_via_hub1", original: ["narvi_stock_via_hub1", "narvi_stock_via_hub1_id"], edited: ["narvi_stock_via_hub1_id"], transform: (v) => toStockLocationPayloadId(v) },
            { backend: "narvi_stock_via_hub2", original: ["narvi_stock_via_hub2", "narvi_stock_via_hub2_id"], edited: ["narvi_stock_via_hub2_id"], transform: (v) => toStockLocationPayloadId(v) },
            { backend: "client_access", original: ["client_access"], edited: ["client_access"], transform: (v) => Boolean(v !== undefined ? v : false) },
            { backend: "remarks", original: ["remarks"], edited: ["remarks"], transform: (v) => v || "" },
            { backend: "internal_remark", original: ["internal_remark"], edited: ["internal_remark"], transform: (v) => v || "" },
            { backend: "weight_kg", original: ["weight_kg", "weight_kgs"], edited: ["weight_kg"], transform: (v) => toNumber(v) },
            { backend: "width_cm", original: ["width_cm"], edited: ["width_cm"], transform: (v) => toNumber(v) },
            { backend: "length_cm", original: ["length_cm"], edited: ["length_cm"], transform: (v) => toNumber(v) },
            { backend: "height_cm", original: ["height_cm"], edited: ["height_cm"], transform: (v) => toNumber(v) },
            { backend: "volume_dim", original: ["volume_dim", "volume_no_dim"], edited: ["volume_dim"], transform: (v) => toNumber(v) },
            { backend: "po_text", original: ["po_text"], edited: ["po_text"], transform: (v) => v || "" },
            // Arrays of PO numbers and LWH lines (derived from text, one per line)
            {
                backend: "po_text_array", original: ["po_text_array"], edited: ["po_text"], transform: (v) => {
                    const val = Array.isArray(v) ? v.join("\n") : (v || "");
                    return splitLines(val);
                }
            },
            { backend: "req_no", original: ["req_no"], edited: ["req_no"], transform: (v) => v || "" },
            {
                backend: "req_no_array", original: ["req_no_array"], edited: ["req_no"], transform: (v) => {
                    const val = Array.isArray(v) ? v.join("\n") : (v || "");
                    return splitLines(val);
                }
            },
            { backend: "cw_air_freight_new", original: ["cw_air_freight_new", "cw_freight", "cw_airfreight"], edited: ["cw_air_freight_new"], transform: (v) => toNumber(v) },
            { backend: "value", original: ["value"], edited: ["value"], transform: (v) => normalizeStockValueForSave(v) },
            { backend: "shipment_type", original: ["shipment_type"], edited: ["shipment_type"], transform: (v) => v || "" },
            { backend: "extra", original: ["extra", "extra2"], edited: ["extra"], transform: (v) => v || "" },
            { backend: "shipping_doc", original: ["shipping_doc"], edited: ["shipping_doc"], transform: (v) => v || "" },
            { backend: "export_doc", original: ["export_doc"], edited: ["export_doc"], transform: (v) => v || "" },
            { backend: "export_doc_2", original: ["export_doc_2"], edited: ["export_doc_2"], transform: (v) => v || "" },
            { backend: "date_on_stock", original: ["date_on_stock"], edited: ["date_on_stock"], transform: (v) => toValue(v, false) },
            { backend: "exp_ready_in_stock", original: ["exp_ready_in_stock", "ready_ex_supplier"], edited: ["exp_ready_in_stock"], transform: (v) => toValue(v, false) },
            { backend: "shipped_date", original: ["shipped_date"], edited: ["shipped_date"], transform: (v) => toValue(v, false) },
            { backend: "delivered_date", original: ["delivered_date"], edited: ["delivered_date"], transform: (v) => toValue(v, false) },
            { backend: "details", original: ["details", "item_desc"], edited: ["details"], transform: (v) => v || "" },
            { backend: "dg_un", original: ["dg_un"], edited: ["dg_un"], transform: (v) => v || "" },
            { backend: "t_1", original: ["t_1"], edited: ["t_1"], transform: (v) => v || "" },
            { backend: "brand_issue", original: ["brand_issue"], edited: ["brand_issue"], transform: (v) => v || "" },
            { backend: "warning", original: ["warning"], edited: ["warning"], transform: (v) => v || "" },
            { backend: "item", original: ["item", "items"], edited: ["item", "items"], transform: (v) => v !== "" && v !== null && v !== undefined ? toNumber(v) || 0 : 0 },
            { backend: "lwh_text", original: ["lwh_text"], edited: ["lwh_text"], transform: (v) => v || "" },
            {
                backend: "lwh_text_array", original: ["lwh_text_array"], edited: ["lwh_text"], transform: (v) => {
                    const val = Array.isArray(v) ? v.join("\n") : (v || "");
                    return splitLines(val);
                }
            },
            { backend: "vessel_destination", original: ["vessel_destination", "vessel_destination_text"], edited: ["vessel_destination"], transform: (v) => v || "" },
            { backend: "vessel_eta", original: ["vessel_eta"], edited: ["vessel_eta"], transform: (v) => toValue(v, false) },
            { backend: "si_number", original: ["si_number"], edited: ["si_number"], transform: (v) => v ? removeSIPrefix(String(v)) : "" },
            { backend: "di_no", original: ["di_no"], edited: ["di_no"], transform: (v) => v ? removeDIPrefix(String(v)) : "" },
            { backend: "vessel_destination_text", original: ["vessel_destination", "vessel_destination_text"], edited: ["vessel_destination", "vessel_destination_text"], transform: (v) => v || "" },
            {
                backend: "si_combined", original: ["si_combined"], edited: ["si_combined"], transform: (v) => {
                    const cleaned = v ? removeSICombinedPrefix(String(v)) : "";
                    return cleaned === "" ? false : cleaned;
                }
            },
        ];

        // Check each field for changes
        fieldMappings.forEach(({ backend, original, edited, transform }) => {
            const originalVal = transform(getOriginalValue(original));
            const rawEdited = getEditedValue(edited);
            // If the edit buffer doesn't contain the field, treat as unchanged
            if (rawEdited === undefined) return;
            const editedVal = transform(rawEdited);

            // Only include if the value has changed
            if (!valuesAreEqual(originalVal, editedVal)) {
                payload[backend] = editedVal;
            }
        });

        const originalSoId = normalizeStockFormSoId(
            resolveStockSoIdForForm(originalItem, shippingOrdersFromStock)
        );
        const rawEditedSoId = getEditedValue(["so_id"]);
        if (rawEditedSoId !== undefined) {
            const editedSoId = normalizeStockFormSoId(rawEditedSoId);
            if (!stockSoIdPayloadValuesEqual(editedSoId, originalSoId, shippingOrdersFromStock)) {
                payload.so_id = buildStockSoIdPayloadValue(editedSoId, shippingOrdersFromStock);
            }
        }

        const apIdEdited = Object.prototype.hasOwnProperty.call(editedData, "narvi_stock_ap_destination_id");
        if (apIdEdited) {
            const currentApFields = buildNarviApDestinationSaveFields(editedData.narvi_stock_ap_destination_id);
            const originalApFields = buildNarviApDestinationSaveFields(
                resolveStockLocationOptionId(originalItem.narvi_stock_ap_destination)
            );
            if (!valuesAreEqual(currentApFields, originalApFields)) {
                Object.assign(payload, currentApFields);
            }
        }

        const destIdEdited = Object.prototype.hasOwnProperty.call(editedData, "narvi_stock_destination_id");
        if (destIdEdited) {
            const currentDestinationFields = buildNarviDestinationSaveFields(
                editedData.narvi_stock_destination_id
            );
            const originalDestinationFields = buildNarviDestinationSaveFields(
                resolveStockLocationOptionId(originalItem.narvi_stock_destination)
            );
            if (!valuesAreEqual(currentDestinationFields, originalDestinationFields)) {
                Object.assign(payload, currentDestinationFields);
            }
        }

        return payload;
    };

    // Handle inline edit save - for single row
    const handleEditSave = async (item) => {
        try {
            const editedData = editingRowData[item.id];
            const linePayload = buildPayload(item, editedData);

            // Wrap in lines array format
            const payload = { lines: [linePayload] };

            const requests = [{ api: "updateStockItemApi", args: [item.id, payload] }];
            const result = await saveWithDraft({
                module: "stockInline",
                mode: "update",
                recordId: item.id,
                label: item.stock_item_id ? String(item.stock_item_id) : "1 stock item",
                formState: null,
                requests,
                call: () => updateStockItemApi(item.id, payload),
                isFailure: isStockSaveFailure,
            });
            const resultData = getStockBulkSaveResultData(result);
            if (resultData?.status === "success" && !resultData.errors?.some(
                (err) => String(err?.stock_id) === String(item.id)
            )) {
                showStockBulkSaveToasts(resultData, toast, {
                    fallbackSummary: "Stock item updated successfully",
                });

                setEditingRowIds(prev => {
                    const newSet = new Set(prev);
                    newSet.delete(item.id);
                    return newSet;
                });
                setEditingRowData(prev => {
                    const newData = { ...prev };
                    delete newData[item.id];
                    return newData;
                });

                setApiFetchTrigger((t) => t + 1);
            } else if (resultData?.status === "success") {
                showStockBulkSaveToasts(resultData, toast, {
                    fallbackSummary: "Stock item updated successfully",
                });
            } else {
                throw new Error(resultData?.message || "Failed to update stock item");
            }
        } catch (error) {
            toast({
                title: 'Error',
                description: error.message || 'Failed to update stock item',
                status: 'error',
                duration: 5000,
                isClosable: true,
            });
        }
    };

    // Handle bulk save - save all rows being edited in a single API call with lines array
    const handleBulkSave = async () => {
        const editingIds = Array.from(editingRowIds);
        if (editingIds.length === 0) return;

        try {
            // Build lines array from all edited items
            const lines = editingIds.map((itemId) => {
                const item = filteredAndSortedStock.find(i => i.id === itemId);
                if (!item) {
                    throw new Error(`Item with id ${itemId} not found`);
                }
                const editedData = editingRowData[itemId];
                return buildPayload(item, editedData);
            });

            // Send all lines in a single payload
            const payload = { lines };
            const requests = [{ api: "updateStockItemApi", args: [editingIds[0], payload] }];
            const result = await saveWithDraft({
                module: "stockInline",
                mode: "update",
                recordId: editingIds.join(","),
                label: `${lines.length} stock items`,
                formState: null,
                requests,
                call: async () => {
                    const response = await updateStockItemApi(editingIds[0], payload);
                    narrowRequestsToFailedLines(requests, response);
                    return response;
                },
                isFailure: isStockSaveFailure,
            });
            const resultData = getStockBulkSaveResultData(result);

            if (resultData?.status === "success") {
                const { failedStockIds } = showStockBulkSaveToasts(resultData, toast, {
                    fallbackSummary: `${lines.length} stock item(s) updated successfully`,
                });

                const succeededIds = editingIds.filter((itemId) => !failedStockIds.has(String(itemId)));

                setEditingRowIds((prev) => {
                    const next = new Set(prev);
                    succeededIds.forEach((itemId) => next.delete(itemId));
                    return next;
                });
                setEditingRowData((prev) => {
                    const next = { ...prev };
                    succeededIds.forEach((itemId) => {
                        delete next[itemId];
                    });
                    return next;
                });

                if (succeededIds.length > 0 || failedStockIds.size === 0) {
                    setApiFetchTrigger((t) => t + 1);
                }
            } else {
                throw new Error(resultData?.message || result?.message || "Failed to update stock items");
            }
        } catch (error) {
            toast({
                title: 'Error',
                description: error.message || 'Failed to update stock items',
                status: 'error',
                duration: 5000,
                isClosable: true,
            });
        }
    };


    // Format date for display
    const formatDate = (dateString) => (dateString ? formatDateDMY(dateString) : "-");

    const formatDateTime = (value) => {
        if (!value) return "-";
        const parsed = new Date(value);
        return Number.isNaN(parsed.getTime()) ? value : formatDateTimeDMYFull(parsed);
    };

    const renderText = (value) => {
        if (value === null || value === undefined || value === "" || value === false) {
            return "-";
        }
        return value;
    };

    const getClientViewFieldValues = (item) => {
        const currency = getDisplayName(item.currency_id || item.currency) || "-";
        const value = formatStockValueDisplay(item.value);
        const soNumber = item.so_id
            ? getSoNumberName(item.so_id)
            : (item.stock_so_number ? getSoNumberNameFromNumber(item.stock_so_number) : ensureSoPrefix(item.so_number)) || "-";

        return {
            client: getDisplayName(item.client_id || item.client) || "-",
            vessel: getDisplayName(item.vessel_id || item.vessel) || "-",
            warning: item.warning || "-",
            supplier: getDisplayName(item.supplier_id || item.supplier) || "-",
            po: item.po_text || "-",
            req_no: item.req_no || "-",
            stock_status: getStatusLabel(item.stock_status) || "-",
            boxes: item.item ?? item.items ?? item.item_id ?? item.stock_items_quantity ?? "-",
            kg: item.weight_kg ?? item.weight_kgs ?? "-",
            lwh_text: item.lwh_text || "-",
            t_1: formatStockT1Display(item.t_1),
            brand_issue: formatStockT1Display(item.brand_issue),
            narvi_stock_via_hub1: getStockViaHub1Display(item),
            narvi_stock_via_hub2: getStockViaHub2Display(item),
            destination: formatStockDestinationDisplay(item, "destination"),
            dg_un: item.dg_un || "-",
            so_number: soNumber,
            warehouse_id: item.warehouse_text || getDisplayName(item.warehouse_new) || item.warehouse_new || item.stock_warehouse || item.warehouse || "-",
            shipping_docs: item.shipping_doc || "-",
            export_doc_1: item.export_doc || "-",
            export_doc_2: item.export_doc_2 || "-",
            cur: currency,
            value,
            date_on_stock: formatDate(item.date_on_stock) || item.date_on_stock || item.stock_date || item.create_date || "-",
            origin: item.origin_text || "-",
            narvi_stock_ap_destination: formatStockDestinationDisplay(item, "ap"),
        };
    };

    const renderClientViewTableCell = (item, column, statusStyle, rowBg) => {
        if (column.type === "status") {
            return (
                <StockStatusBadge statusStyle={statusStyle}>
                    {getStatusLabel(item.stock_status)}
                </StockStatusBadge>
            );
        }
        if (column.type === "po") {
            return renderMultiLineLabels(item.po_text);
        }
        if (column.type === "req_no") {
            return renderMultiLineLabels(item.req_no);
        }
        if (column.type === "multiline") {
            const fieldValue = getClientViewFieldValues(item)[column.key];
            const display = renderText(fieldValue);
            return (
                <Text
                    color="inherit"
                    fontSize="sm"
                    whiteSpace="pre-wrap"
                    wordBreak="break-word"
                    title={display && display !== "-" ? String(display) : undefined}
                >
                    {display}
                </Text>
            );
        }
        return (
            <StockCellText {...cellText}>
                {renderText(getClientViewFieldValues(item)[column.key])}
            </StockCellText>
        );
    };

    const activeClientViewTableColumns = CLIENT_VIEW_TABLE_COLUMNS[clientViewFilterType] || CLIENT_VIEW_TABLE_COLUMNS.filter1;

    // Loading replaces the table (including headers) instead of overlaying it

    const showFatalLoadError = Boolean(error && stockList.length === 0);

    // Get selected data for each view
    const vesselViewClientData = vesselViewClient ? clients.find(c => String(c.id) === String(vesselViewClient)) : null;
    const vesselViewVesselData = vesselViewVessel ? vessels.find(v => String(v.id) === String(vesselViewVessel)) : null;
    const clientViewClientData = clientViewClient ? clients.find(c => String(c.id) === String(clientViewClient)) : null;

    const splitLines = (val) =>
        (val || "")
            .split(/\r?\n/)
            .map((v) => v.trim())
            .filter(Boolean);

    const renderMultiLineLabels = (value) => {
        const lines = splitLines(value);
        if (!lines.length) {
            return <StockCellText {...cellText}>-</StockCellText>;
        }
        return (
            <VStack align="start" spacing={1}>
                {lines.map((line, idx) => (
                    <Badge key={idx} colorScheme="blue" variant="subtle" title={line}>
                        {line}
                    </Badge>
                ))}
            </VStack>
        );
    };

    // Helper function to render editable cell
    const renderEditableCell = (item, field, value, type = "text", options = null, assignOptions = {}) => {
        const { fields: assignFieldsOverride, enabled: assignEnabled = true } = assignOptions;
        const isEditing = editingRowIds.has(item.id);
        const rowEditingData = editingRowData[item.id] || {};
        const currentValue = rowEditingData[field] !== undefined ? rowEditingData[field] : value;

        if (!isEditing) {
            return <StockCellText {...cellText}>{value || "-"}</StockCellText>;
        }

        const handleChange = (newValue) => {
            const nextValue = isStockOriginHubBackendField(field)
                ? normalizeStockOriginHubText(newValue)
                : newValue;
            setEditingRowData(prev => {
                const currentRowData = prev[item.id] || normalizeItemForEditing(item);
                return {
                    ...prev,
                    [item.id]: {
                        ...currentRowData,
                        [field]: nextValue
                    }
                };
            });
        };

        const wrapAssign = (content) => {
            if (!assignEnabled) return content;

            let fieldsToCopy = assignFieldsOverride;
            if (!fieldsToCopy) {
                if (type === "stock_destination_m2o") {
                    fieldsToCopy = ["narvi_stock_destination_id"];
                } else if (type === "stock_via_hub1") {
                    fieldsToCopy = ["narvi_stock_via_hub1_id"];
                } else if (type === "stock_via_hub2") {
                    fieldsToCopy = ["narvi_stock_via_hub2_id"];
                } else if (type === "stock_narvi_ap_destination") {
                    fieldsToCopy = ["narvi_stock_ap_destination_id"];
                } else if (field.includes("origin_id") || field === "origin_text") {
                    fieldsToCopy = ["origin_text", "origin_id"];
                } else {
                    fieldsToCopy = field;
                }
            }

            return wrapInlineAssignCell(item, fieldsToCopy, content);
        };

        // Handle searchable select for SO number field
        if (type === "so_number" || field.includes("so_number")) {
            const ordersForRow = [...shippingOrdersFromStock];
            const currentOrder = mapStockSoFieldToOrder(item.so_id);
            if (currentOrder && !ordersForRow.some((so) => String(so.id) === String(currentOrder.id))) {
                ordersForRow.push(currentOrder);
            }

            const soOptions = ordersForRow
                .filter(so => so && so.id)
                .map(so => ({
                    value: String(so.id),
                    label: so.so_id != null ? `SO-${so.so_id}` : ensureSoPrefix(so.so_number || so.name || so.id)
                }));

            return wrapAssign(
                <Box position="relative" zIndex={10}>
                    <SearchableSelect
                        value={currentValue ? String(currentValue) : ""}
                        onChange={(val) => handleChange(val)}
                        options={soOptions}
                        placeholder={soOptions.length === 0 ? "No SO numbers on this page" : "Select SO Number..."}
                        displayKey="label"
                        valueKey="value"
                        formatOption={(option) => option.label || `SO-${option.value}`}
                        isLoading={false}
                        bg={inputBg}
                        color={inputText}
                        borderColor={borderColor}
                    />
                </Box>
            );
        }

        if (type === "textarea") {
            return wrapAssign(
                <Textarea
                    value={currentValue || ""}
                    onChange={(e) => handleChange(e.target.value)}
                    size="sm"
                    rows={3}
                    bg={inputBg}
                    color={inputText}
                    borderColor={borderColor}
                    title={currentValue ? String(currentValue) : undefined}
                />
            );
        }

        // Handle origin field from stock list options (origin_text_options)
        if (field.includes("origin_id") || field === "origin_text") {
            const selectId =
                rowEditingData.origin_id !== undefined
                    ? rowEditingData.origin_id
                    : resolveOriginOptionId(item);
            const originText =
                rowEditingData.origin_text !== undefined
                    ? rowEditingData.origin_text
                    : normalizeStockOriginHubText(item.origin_text || "");
            return wrapAssign(
                <Box position="relative" zIndex={10} minW="160px">
                    <StockOriginCountrySelect
                        value={originText || ""}
                        selectedId={selectId}
                        onChange={(name, option) => {
                            const text = normalizeStockOriginHubText(name || "");
                            const match =
                                (option?.id != null && !String(option.id).startsWith("legacy-")
                                    ? option
                                    : null) ||
                                stockOriginTextOptions.find(
                                    (o) => normalizeStockOriginHubText(o.name || "") === text
                                );
                            const nextId =
                                match?.id != null && !String(match.id).startsWith("legacy-")
                                    ? match.id
                                    : null;
                            if (nextId != null) pinOption("origin", match);
                            setEditingRowData((prev) => ({
                                ...prev,
                                [item.id]: {
                                    ...(prev[item.id] || normalizeItemForEditing(item)),
                                    origin_id: nextId,
                                    origin_text: text,
                                },
                            }));
                        }}
                        options={getOptionsForValue(
                            "origin",
                            mergeStockIdNameOptions(stockOriginTextOptions, selectId, originText),
                            selectId
                        )}
                        placeholder="Select or type origin..."
                        onSearchChange={setQOriginText}

                        serverSideSearch
                        isLoading={isLoadingDestinationOptions}
                        bg={inputBg}
                        color={inputText}
                        borderColor={borderColor}
                    />
                </Box>
            );
        }

        if (type === "stock_destination_m2o") {
            const selectId =
                rowEditingData.narvi_stock_destination_id !== undefined
                    ? rowEditingData.narvi_stock_destination_id
                    : resolveStockLocationOptionId(item.narvi_stock_destination);
            return wrapAssign(
                <Box position="relative" zIndex={10} minW="160px">
                    <SearchableSelect
                        value={selectId != null && selectId !== "" ? String(selectId) : null}
                        onChange={(id) => {
                            const match = findOptionById("destination", stockDestinationOptions, id);
                            if (match) pinOption("destination", match);
                            setEditingRowData((prev) => ({
                                ...prev,
                                [item.id]: {
                                    ...(prev[item.id] || normalizeItemForEditing(item)),
                                    narvi_stock_destination_id: id,
                                },
                            }));
                        }}
                        options={getOptionsForValue("destination", stockDestinationOptions, selectId)}
                        placeholder="Select destination..."
                        displayKey="name"
                        valueKey="id"
                        formatOption={(option) => option.name || `Destination ${option.id}`}
                        onSearchChange={setQDestination}

                        serverSideSearch
                        isLoading={isLoadingDestinationOptions}
                        bg={inputBg}
                        color={inputText}
                        borderColor={borderColor}
                    />
                </Box>
            );
        }

        if (type === "stock_via_hub1" || type === "stock_via_hub2" || type === "stock_narvi_ap_destination") {
            const locationConfig = {
                stock_via_hub1: {
                    pinKey: "viaHub1",
                    idField: "narvi_stock_via_hub1_id",
                    itemKey: "narvi_stock_via_hub1",
                    options: editViaHub1Options,
                    setQ: setQEditViaHub1,
                    placeholder: "Select Via HUB 1...",
                },
                stock_via_hub2: {
                    pinKey: "viaHub2",
                    idField: "narvi_stock_via_hub2_id",
                    itemKey: "narvi_stock_via_hub2",
                    options: editViaHub2Options,
                    setQ: setQEditViaHub2,
                    placeholder: "Select Via HUB 2...",
                },
                stock_narvi_ap_destination: {
                    pinKey: "apDestination",
                    idField: "narvi_stock_ap_destination_id",
                    itemKey: "narvi_stock_ap_destination",
                    options: editApDestinationOptions,
                    setQ: setQEditApDestination,
                    placeholder: "Select AP destination...",
                },
            }[type];

            const selectId =
                rowEditingData[locationConfig.idField] !== undefined
                    ? rowEditingData[locationConfig.idField]
                    : resolveStockLocationOptionId(item[locationConfig.itemKey]);

            return wrapAssign(
                <Box position="relative" zIndex={10} minW="160px">
                    <SearchableSelect
                        value={selectId != null && selectId !== "" ? String(selectId) : null}
                        onChange={(id) => {
                            const match = findOptionById(locationConfig.pinKey, locationConfig.options, id);
                            if (match) pinOption(locationConfig.pinKey, match);
                            setEditingRowData((prev) => ({
                                ...prev,
                                [item.id]: {
                                    ...(prev[item.id] || normalizeItemForEditing(item)),
                                    [locationConfig.idField]: id,
                                },
                            }));
                        }}
                        options={getOptionsForValue(locationConfig.pinKey, locationConfig.options, selectId)}
                        placeholder={locationConfig.placeholder}
                        displayKey="name"
                        valueKey="id"
                        formatOption={(option) => option.name || `Option ${option.id}`}
                        onSearchChange={locationConfig.setQ}

                        serverSideSearch
                        isLoading={isLoadingEditHubs}
                        bg={inputBg}
                        color={inputText}
                        borderColor={borderColor}
                    />
                </Box>
            );
        }

        // Handle warehouse_id as free text textarea (not linked to warehouses)
        if (field === "warehouse_id" || field === "stock_warehouse") {
            return wrapAssign(
                <Textarea
                    value={currentValue || ""}
                    onChange={(e) => handleChange(e.target.value)}
                    size="sm"
                    rows={2}
                    resize="vertical"
                    bg={inputBg}
                    color={inputText}
                    borderColor={borderColor}
                    placeholder="Enter Warehouse ID"
                />
            );
        }

        switch (type) {
            case "select":
                return wrapAssign(
                    <Select
                        size="sm"
                        value={currentValue || ""}
                        onChange={(e) => handleChange(e.target.value)}
                        bg={inputBg}
                        color={inputText}
                        borderColor={borderColor}
                    >
                        <option value="">Select...</option>
                        {options && options.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                                {opt.label}
                            </option>
                        ))}
                    </Select>
                );
            case "date": {
                const isDateOnStock = field === "date_on_stock";
                const todayIso = getLocalTodayIso();
                return wrapAssign(
                    <DateField
                        size="sm"
                        value={currentValue ? new Date(currentValue).toISOString().split('T')[0] : ""}
                        max={isDateOnStock ? todayIso : undefined}
                        onChange={(e) =>
                            handleChange(isDateOnStock ? clampIsoDateToToday(e.target.value) : e.target.value)
                        }
                        bg={inputBg}
                        color={inputText}
                        borderColor={borderColor}
                        title={currentValue ? String(currentValue) : undefined}
                    />
                );
            }
            case "number":
                if (field === "value") {
                    return wrapAssign(
                        <StockValueInput
                            value={currentValue}
                            onChange={handleChange}
                            bg={inputBg}
                            color={inputText}
                            borderColor={borderColor}
                            minW="120px"
                        />
                    );
                }
                return wrapAssign(
                    <Input
                        type="number"
                        size="sm"
                        value={currentValue || ""}
                        onChange={(e) => handleChange(e.target.value)}
                        bg={inputBg}
                        color={inputText}
                        borderColor={borderColor}
                        title={currentValue != null && currentValue !== "" ? String(currentValue) : undefined}
                    />
                );
            default: {
                let displayValue = currentValue || "";
                const onChangeHandler = (e) => handleChange(e.target.value);

                return wrapAssign(
                    <Input
                        size="sm"
                        value={displayValue}
                        onChange={onChangeHandler}
                        bg={inputBg}
                        color={inputText}
                        borderColor={borderColor}
                        title={displayValue ? String(displayValue) : undefined}
                    />
                );
            }
        }
    };

    // Render table rows for a given stock list - columns vary by active tab
    const renderTableRows = (stockItems) => {
        return stockItems.map((item, index) => {
            const statusStyle = getStatusStyle(item.stock_status);
            const rowBg = statusStyle.bgColor || tableRowBg;
            const isEditing = editingRowIds.has(item.id);

            // Render cells based on active tab
            if (activeTab === 0) {
                // By Vessel view - match the image columns exactly
                return (
                    <Tr
                        key={item.id}
                        bg={rowBg}
                        borderBottom="1px"
                        borderColor={tableBorderColor}
                        sx={getColoredStatusRowSx(statusStyle, tableTextColor)}
                    >
                        <Td
                            borderRight="1px"
                            borderColor={tableBorderColor}
                            py="12px"
                            px="8px"
                            width="40px"
                            minW="40px"
                            maxW="40px"
                        >
                            <Checkbox
                                isChecked={selectedRows.has(item.id)}
                                onChange={(e) => handleRowSelect(item.id, e.target.checked)}
                                size="sm"
                                borderColor="gray.600"
                                sx={{
                                    "& .chakra-checkbox__control": {
                                        borderColor: "gray.600",
                                        _checked: {
                                            borderColor: "blue.500",
                                            bg: "blue.500",
                                        },
                                    },
                                }}
                            />
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "vessel_id", item.vessel_id || item.vessel, "select", vessels.map(v => ({ value: v.id, label: v.name }))) : <StockCellText {...cellText}>{getDisplayName(item.vessel_id || item.vessel)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "supplier_id", item.supplier_id, "select", vendors.map(v => ({ value: v.id, label: v.name }))) : <StockCellText {...cellText}>{getDisplayName(item.supplier_id || item.supplier)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing
                                ? renderEditableCell(item, "req_no", item.req_no, "textarea")
                                : renderMultiLineLabels(item.req_no)}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing
                                ? renderEditableCell(item, "po_text", item.po_text, "textarea")
                                : renderMultiLineLabels(item.po_text)}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "so_id", item.so_id || item.so_number || item.stock_so_number, "so_number") : (
                                <StockSoNumberLink
                                    item={item}
                                    label={(() => {
                                        const soValue = item.so_id ? getSoNumberName(item.so_id) : (item.stock_so_number ? getSoNumberNameFromNumber(item.stock_so_number) : ensureSoPrefix(item.so_number));
                                        return soValue || "-";
                                    })()}
                                    textProps={cellText}
                                />
                            )}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "si_number", item.si_number) : <StockCellText {...cellText}>{(() => {
                                return renderText(item.si_number) || "-";
                            })()}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "si_combined", item.si_combined) : <StockCellText {...cellText}>{(() => {
                                return renderText(item.si_combined) || "-";
                            })()}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "di_no", item.di_no) : <StockCellText {...cellText}>{(() => {
                                return renderText(item.di_no) || "-";
                            })()}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? (
                                wrapInlineAssignCell(item, "stock_status",
                                    <Select
                                        size="sm"
                                        value={(editingRowData[item.id] || {}).stock_status ?? item.stock_status ?? ""}
                                        onChange={(e) => setEditingRowData(prev => ({
                                            ...prev,
                                            [item.id]: {
                                                ...(prev[item.id] || normalizeItemForEditing(item)),
                                                stock_status: e.target.value,
                                            },
                                        }))}
                                        bg={inputBg}
                                        color={inputText}
                                        borderColor={borderColor}
                                    >
                                        {Object.entries(STATUS_CONFIG).map(([statusKey, config]) => (
                                            <option key={statusKey} value={statusKey}>{config.label}</option>
                                        ))}
                                    </Select>
                                )
                            ) : (
                                <StockStatusBadge statusStyle={statusStyle}>
                                    {getStatusLabel(item.stock_status)}
                                </StockStatusBadge>
                            )}
                        </Td>
                        <Td {...cellProps}>
                            {renderMultiLineLabels(getWarehouseDisplayText(item))}
                        </Td>
                        <Td {...cellProps} overflow="visible" position="relative" zIndex={1}>
                            {isEditing ? renderEditableCell(item, "origin_text", item.origin_text, "text") : <StockCellText {...cellText}>{item.origin_text || "-"}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "narvi_stock_via_hub1", null, "stock_via_hub1") : (
                                <StockCellText {...cellText}>{renderText(getStockViaHub1Display(item))}</StockCellText>
                            )}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "narvi_stock_via_hub2", null, "stock_via_hub2") : (
                                <StockCellText {...cellText}>{renderText(getStockViaHub2Display(item))}</StockCellText>
                            )}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? (
                                renderEditableCell(item, "narvi_stock_ap_destination", null, "stock_narvi_ap_destination")
                            ) : (
                                <StockCellText {...cellText}>{renderText(formatStockDestinationDisplay(item, "ap"))}</StockCellText>
                            )}
                        </Td>
                        <Td {...cellProps} overflow="visible" position="relative" zIndex={1}>
                            {isEditing ? (
                                renderEditableCell(item, "narvi_stock_destination", null, "stock_destination_m2o")
                            ) : (
                                <StockCellText {...cellText}>{renderText(formatStockDestinationDisplay(item, "destination"))}</StockCellText>
                            )}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "shipping_doc", item.shipping_doc, "textarea") : <StockCellText {...cellText}>{renderText(item.shipping_doc)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "export_doc", item.export_doc, "textarea") : <StockCellText {...cellText}>{renderText(item.export_doc)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "export_doc_2", item.export_doc_2, "textarea") : <StockCellText {...cellText}>{renderText(item.export_doc_2)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "exp_ready_in_stock", item.exp_ready_in_stock || item.ready_ex_supplier, "date") : <StockCellText {...cellText}>{formatDate(item.exp_ready_in_stock || item.ready_ex_supplier)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "date_on_stock", item.date_on_stock, "date") : <StockCellText {...cellText}>{formatDate(item.date_on_stock)}</StockCellText>}
                        </Td>
                        <Td {...cellProps} textAlign="center">
                            <StockCellText {...cellText}>{renderText(item.days_on_stock)}</StockCellText>
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "shipped_date", item.shipped_date, "date") : <StockCellText {...cellText}>{formatDate(item.shipped_date)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "delivered_date", item.delivered_date, "date") : <StockCellText {...cellText}>{formatDate(item.delivered_date)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "dg_un", item.dg_un) : <StockCellText {...cellText}>{renderText(item.dg_un)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "remarks", item.remarks, "textarea") : <StockCellText {...cellText}>{renderText(item.remarks)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "item", item.item || item.items || item.item_id || item.stock_items_quantity || "", "number") : <StockCellText {...cellText}>{renderText(item.item || item.items || item.item_id || item.stock_items_quantity || "-")}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "weight_kg", item.weight_kg ?? item.weight_kgs, "number") : <StockCellText {...cellText}>{renderText(item.weight_kg ?? item.weight_kgs)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "lwh_text", item.lwh_text, "textarea") : <StockCellText {...cellText}>{renderText(item.lwh_text)}</StockCellText>}
                        </Td>
                        <Td
                            {...cellProps}
                            cursor={!isEditing ? "pointer" : "default"}
                            onClick={!isEditing ? () => {
                                setSelectedDimensions(item.dimensions || []);
                                setSelectedDimensionTotals({
                                    courier: item.total_cw_courier,
                                    road: item.total_cw_road,
                                    lcl: item.total_cw_lcl,
                                });
                                onDimensionsModalOpen();
                            } : undefined}
                        >
                            {isEditing ? (
                                <StockCellText {...cellText}>{formatVolumeCbm(item.total_volume_cbm)}</StockCellText>
                            ) : (
                                <HStack spacing={2} align="center" justify="flex-start">
                                    <StockCellText {...cellText} color="blue.500" _hover={{ textDecoration: "underline" }}>
                                        {formatVolumeCbm(item.total_volume_cbm)}
                                    </StockCellText>
                                    <Tooltip label="View dimensions" hasArrow>
                                        <Icon as={MdVisibility} color="blue.500" boxSize={4} cursor="pointer" />
                                    </Tooltip>
                                </HStack>
                            )}
                        </Td>
                        <Td
                            {...cellProps}
                            cursor={!isEditing ? "pointer" : "default"}
                            onClick={!isEditing ? () => {
                                setSelectedDimensions(item.dimensions || []);
                                setSelectedDimensionTotals({
                                    courier: item.total_cw_courier,
                                    road: item.total_cw_road,
                                    lcl: item.total_cw_lcl,
                                });
                                onDimensionsModalOpen();
                            } : undefined}
                        >
                            {isEditing ? (
                                renderEditableCell(item, "total_cw_air_freight", item.total_cw_air_freight, "number")
                            ) : (
                                <HStack spacing={2} align="center" justify="flex-start">
                                    <StockCellText {...cellText} color="blue.500" _hover={{ textDecoration: "underline" }}>
                                        {renderText(item.total_cw_air_freight)}
                                    </StockCellText>
                                    <Tooltip label="View dimensions" hasArrow>
                                        <Icon as={MdVisibility} color="blue.500" boxSize={4} cursor="pointer" />
                                    </Tooltip>
                                </HStack>
                            )}
                        </Td>
                        <Td {...cellProps} overflow="visible" position="relative" zIndex={1}>
                            {isEditing ? renderEditableCell(item, "currency_id", item.currency_id || item.currency, "searchable") : <StockCellText {...cellText}>{getDisplayName(item.currency_id || item.currency)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "value", item.value, "number") : <StockCellText {...cellText}>{formatStockValueDisplay(item.value)}</StockCellText>}
                        </Td>
                        <Td {...cellProps} overflow="visible" position="relative" zIndex={1}>
                            {isEditing ? renderEditableCell(item, "client_id", item.client_id || item.client, "searchable") : <StockCellText {...cellText}>{getDisplayName(item.client_id || item.client)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "internal_remark", item.internal_remark || "", "textarea") : <StockCellText {...cellText}>{renderText(item.internal_remark || "")}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            <StockListAttachmentsCell
                                attachments={item.attachments}
                                stockItemId={item.id || item.stock_item_id}
                                onPreviewAll={openGallery}
                                onDownloadFile={handleDownloadFile}
                                onOpenPreviousReports={(entries, stockItemId) =>
                                    setStockReportHistoryContext({ entries, stockItemId })
                                }
                            />
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "stock_item_id", item.stock_item_id || item.stock_id, "text", null, { enabled: false }) : <StockCellText {...cellText}>{renderText(item.stock_item_id || item.stock_id)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? (
                                <HStack spacing="2">
                                    <IconButton
                                        icon={<Icon as={MdCheck} />}
                                        size="sm"
                                        colorScheme="green"
                                        variant="ghost"
                                        aria-label="Save"
                                        onClick={() => handleEditSave(item)}
                                    />
                                    <IconButton
                                        icon={<Icon as={MdCancel} />}
                                        size="sm"
                                        colorScheme="red"
                                        variant="ghost"
                                        aria-label="Cancel"
                                        onClick={() => handleEditCancelRow(item.id)}
                                    />
                                </HStack>
                            ) : (
                                <HStack spacing="2">
                                    <IconButton
                                        icon={<Icon as={MdEdit} />}
                                        size="sm"
                                        colorScheme="blue"
                                        variant="ghost"
                                        aria-label="Edit"
                                        onClick={() => handleEditStart(item)}
                                    />
                                </HStack>
                            )}
                        </Td>
                    </Tr>
                );
            } else if (activeTab === 1) {
                // By Client view columns - match the image exactly
                return (
                    <Tr
                        key={item.id}
                        bg={rowBg}
                        borderBottom="1px"
                        borderColor={tableBorderColor}
                        sx={getColoredStatusRowSx(statusStyle, tableTextColor)}
                    >
                        <Td borderRight="1px" borderColor={tableBorderColor} py="12px" px="8px" width="40px" minW="40px" maxW="40px">
                            <Checkbox
                                isChecked={selectedRows.has(item.id)}
                                onChange={(e) => handleRowSelect(item.id, e.target.checked)}
                                size="sm"
                                borderColor="gray.600"
                                sx={{
                                    "& .chakra-checkbox__control": {
                                        borderColor: "gray.600",
                                        _checked: {
                                            borderColor: "blue.500",
                                        },
                                    },
                                }}
                            />
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "stock_item_id", item.stock_item_id || item.stock_id, "text", null, { enabled: false }) : <StockCellText {...cellText}>{renderText(item.stock_item_id || item.stock_id)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? (
                                wrapInlineAssignCell(item, "stock_status",
                                    <Select
                                        size="sm"
                                        value={(editingRowData[item.id] || {}).stock_status ?? item.stock_status ?? ""}
                                        onChange={(e) => setEditingRowData(prev => ({
                                            ...prev,
                                            [item.id]: {
                                                ...(prev[item.id] || normalizeItemForEditing(item)),
                                                stock_status: e.target.value,
                                            },
                                        }))}
                                        bg={inputBg}
                                        color={inputText}
                                        borderColor={borderColor}
                                    >
                                        {Object.entries(STATUS_CONFIG).map(([statusKey, config]) => (
                                            <option key={statusKey} value={statusKey}>{config.label}</option>
                                        ))}
                                    </Select>
                                )
                            ) : (
                                <StockStatusBadge statusStyle={statusStyle}>
                                    {getStatusLabel(item.stock_status)}
                                </StockStatusBadge>
                            )}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "exp_ready_in_stock", item.exp_ready_in_stock, "date") : <StockCellText {...cellText}>{formatDate(item.exp_ready_in_stock)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "date_on_stock", item.date_on_stock, "date") : <StockCellText {...cellText}>{formatDate(item.date_on_stock)}</StockCellText>}
                        </Td>
                        <Td {...cellProps} textAlign="center">
                            <StockCellText {...cellText}>{renderText(item.days_on_stock)}</StockCellText>
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "shipped_date", item.shipped_date, "date") : <StockCellText {...cellText}>{formatDate(item.shipped_date)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "delivered_date", item.delivered_date, "date") : <StockCellText {...cellText}>{formatDate(item.delivered_date)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {renderMultiLineLabels(getWarehouseDisplayText(item))}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "supplier_id", item.supplier_id, "select", vendors.map(v => ({ value: v.id, label: v.name }))) : <StockCellText {...cellText}>{getDisplayName(item.supplier_id || item.supplier)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing
                                ? renderEditableCell(item, "req_no", item.req_no, "textarea")
                                : renderMultiLineLabels(item.req_no)}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing
                                ? renderEditableCell(item, "po_text", item.po_text, "textarea")
                                : renderMultiLineLabels(item.po_text)}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "details", item.details || item.item_desc) : <StockCellText {...cellText}>{renderText(item.details || item.item_desc)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "dg_un", item.dg_un) : <StockCellText {...cellText}>{renderText(item.dg_un)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "item", item.item || item.items || item.item_id || item.stock_items_quantity || "", "number") : <StockCellText {...cellText}>{renderText(item.item || item.items || item.item_id || item.stock_items_quantity || "-")}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "weight_kg", item.weight_kg ?? item.weight_kgs, "number") : <StockCellText {...cellText}>{renderText(item.weight_kg ?? item.weight_kgs)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            <StockCellText {...cellText}>{formatVolumeCbm(item.volume_cbm)}</StockCellText>
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "currency_id", item.currency_id, "select", currencies.map(c => ({ value: c.id, label: c.name }))) : <StockCellText {...cellText}>{getDisplayName(item.currency_id || item.currency)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "value", item.value, "number") : <StockCellText {...cellText}>{formatStockValueDisplay(item.value)}</StockCellText>}
                        </Td>
                        <Td {...cellProps} overflow="visible" position="relative" zIndex={1}>
                            {isEditing ? renderEditableCell(item, "origin_text", item.origin_text, "text") : <StockCellText {...cellText}>{item.origin_text || "-"}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "narvi_stock_via_hub1", null, "stock_via_hub1") : (
                                <StockCellText {...cellText}>{renderText(getStockViaHub1Display(item))}</StockCellText>
                            )}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "narvi_stock_via_hub2", null, "stock_via_hub2") : (
                                <StockCellText {...cellText}>{renderText(getStockViaHub2Display(item))}</StockCellText>
                            )}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? (
                                renderEditableCell(item, "narvi_stock_ap_destination", null, "stock_narvi_ap_destination")
                            ) : (
                                <StockCellText {...cellText}>{renderText(formatStockDestinationDisplay(item, "ap"))}</StockCellText>
                            )}
                        </Td>
                        <Td {...cellProps} overflow="visible" position="relative" zIndex={1}>
                            {isEditing ? (
                                renderEditableCell(item, "narvi_stock_destination", null, "stock_destination_m2o")
                            ) : (
                                <StockCellText {...cellText}>{renderText(formatStockDestinationDisplay(item, "destination"))}</StockCellText>
                            )}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "shipping_doc", item.shipping_doc) : <StockCellText {...cellText}>{renderText(item.shipping_doc)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "export_doc", item.export_doc) : <StockCellText {...cellText}>{renderText(item.export_doc)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "export_doc_2", item.export_doc_2) : <StockCellText {...cellText}>{renderText(item.export_doc_2)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "remarks", item.remarks) : <StockCellText {...cellText}>{renderText(item.remarks)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "vessel_id", item.vessel_id || item.vessel, "select", vessels.map(v => ({ value: v.id, label: v.name }))) : <StockCellText {...cellText}>{getDisplayName(item.vessel_id || item.vessel)}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "so_id", item.so_id || item.so_number || item.stock_so_number, "so_number") : (
                                <StockSoNumberLink
                                    item={item}
                                    label={(() => {
                                        const soValue = item.so_id ? getSoNumberName(item.so_id) : (item.stock_so_number ? getSoNumberNameFromNumber(item.stock_so_number) : ensureSoPrefix(item.so_number));
                                        return soValue || "-";
                                    })()}
                                    textProps={cellText}
                                />
                            )}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "si_number", item.si_number) : <StockCellText {...cellText}>{(() => {
                                return renderText(item.si_number) || "-";
                            })()}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "si_combined", item.si_combined) : <StockCellText {...cellText}>{(() => {
                                return renderText(item.si_combined) || "-";
                            })()}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? renderEditableCell(item, "di_no", item.di_no) : <StockCellText {...cellText}>{(() => {
                                return renderText(item.di_no) || "-";
                            })()}</StockCellText>}
                        </Td>
                        <Td {...cellProps}>
                            <StockListAttachmentsCell
                                attachments={item.attachments}
                                stockItemId={item.id || item.stock_item_id}
                                onPreviewAll={openGallery}
                                onDownloadFile={handleDownloadFile}
                                onOpenPreviousReports={(entries, stockItemId) =>
                                    setStockReportHistoryContext({ entries, stockItemId })
                                }
                            />
                        </Td>
                        <Td {...cellProps}>
                            {isEditing ? (
                                <HStack spacing="2">
                                    <IconButton
                                        icon={<Icon as={MdCheck} />}
                                        size="sm"
                                        colorScheme="green"
                                        variant="ghost"
                                        aria-label="Save"
                                        onClick={() => handleEditSave(item)}
                                    />
                                    <IconButton
                                        icon={<Icon as={MdCancel} />}
                                        size="sm"
                                        colorScheme="red"
                                        variant="ghost"
                                        aria-label="Cancel"
                                        onClick={() => handleEditCancelRow(item.id)}
                                    />
                                </HStack>
                            ) : (
                                <HStack spacing="2">
                                    <IconButton
                                        icon={<Icon as={MdEdit} />}
                                        size="sm"
                                        colorScheme="blue"
                                        variant="ghost"
                                        aria-label="Edit"
                                        onClick={() => handleEditStart(item)}
                                    />
                                </HStack>
                            )}
                        </Td>
                    </Tr>
                );
            }
        });
    };

    return (
        <Box pt={{ base: "130px", md: "80px", xl: "80px" }}>
            {showFatalLoadError && (
                <Box px="6" pb="4">
                    <Alert status="error">
                        <AlertIcon />
                        <Box flex="1">
                            <AlertTitle>Error loading stock list!</AlertTitle>
                            <AlertDescription>{error}</AlertDescription>
                        </Box>
                        <Button
                            onClick={() => setApiFetchTrigger((t) => t + 1)}
                            leftIcon={<Icon as={MdRefresh} />}
                            size="sm"
                            ml="4"
                        >
                            Retry
                        </Button>
                    </Alert>
                </Box>
            )}
            <Card
                direction="column"
                w="100%"
                px="0px"
                overflowX={{ sm: "scroll", lg: "hidden" }}
            >
                {/* Header */}
                <Flex px="25px" justify="space-between" mt="20px" mb="20px" align="center">
                    <HStack spacing="3">
                        {isMainDb ? (
                            <VStack align="flex-start" spacing="1">
                                <HStack spacing="3">
                                    <Text color={textColor} fontSize="22px" fontWeight="700" lineHeight="100%">
                                        StockDB Main
                                    </Text>
                                    <Badge colorScheme="blue" borderRadius="full" px="3" py="1" fontSize="xs">
                                        {total_count > 0 ? total_count : stockList.length} items
                                    </Badge>
                                </HStack>
                                <Text fontSize="sm" color={tableTextColorSecondary}>
                                    Master stock database — search, filter and select items to edit or export.
                                </Text>
                            </VStack>
                        ) : (
                            <Text
                                color={textColor}
                                fontSize="22px"
                                fontWeight="700"
                                lineHeight="100%"
                            >
                                Stock List Management
                            </Text>
                        )}
                    </HStack>
                    <HStack spacing="3">
                        {activeTab === 0 && (
                            <>
                                <DebouncedTextFilterInput
                                    key={textFilterResetKey}
                                    value={stockViewSearchFilter}
                                    onChange={(next) => commitTextFilter(setStockViewSearchFilter, next)}
                                    placeholder="Search all fields..."
                                    bg={inputBg}
                                    color={inputText}
                                    borderColor={borderColor}
                                    showSearchIcon
                                    clearAriaLabel="Clear search all fields"
                                    groupProps={{ w: "220px", minW: "180px" }}
                                />
                                <Button
                                    leftIcon={<Icon as={MdFilterList} />}
                                    onClick={() => setShowFilters(!showFilters)}
                                    colorScheme="blue"
                                    variant={showFilters ? "solid" : "outline"}
                                    size="sm"
                                >
                                    {showFilters ? "Hide Filters" : "Filters"}
                                    {isMainDb && !showFilters && hasStockViewFilters && (
                                        <Badge ml="2" colorScheme="red" borderRadius="full" fontSize="10px">
                                            active
                                        </Badge>
                                    )}
                                </Button>
                                <Menu>
                                    <MenuButton
                                        as={Button}
                                        size="sm"
                                        leftIcon={<Icon as={MdSort} />}
                                        colorScheme={sortOption !== 'none' ? "blue" : "gray"}
                                        variant={sortOption !== 'none' ? "solid" : "outline"}
                                    >
                                        {getStockSortButtonLabel(sortOption)}
                                    </MenuButton>
                                    <MenuList>
                                        <StockHubSortMenuItems
                                            sortOption={sortOption}
                                            onSelect={setSortOption}
                                        />
                                        <MenuItem onClick={() => setSortOption('via_vessel')}>
                                            Sort by VIA VESSEL (Alphabetically)
                                        </MenuItem>
                                        <MenuItem onClick={() => setSortOption('status')}>
                                            Sort by Stock Status
                                        </MenuItem>
                                        <MenuItem onClick={() => setSortOption('via_hub_status')}>
                                            Sort by VIA HUB + Status
                                        </MenuItem>
                                        <MenuItem onClick={() => setSortOption('via_vessel_status')}>
                                            Sort by VIA VESSEL + Status
                                        </MenuItem>
                                        <MenuItem onClick={() => setSortOption('via_vessel_via_hub_status')}>
                                            Sort by VIA VESSEL + VIA HUB + Status
                                        </MenuItem>
                                        <MenuItem onClick={() => setSortOption('none')}>
                                            No Sort
                                        </MenuItem>
                                    </MenuList>
                                </Menu>
                            </>
                        )}
                        <IconButton
                            size="sm"
                            icon={<Icon as={MdRefresh} />}
                            variant="ghost"
                            aria-label="Refresh"
                            onClick={() => setApiFetchTrigger((t) => t + 1)}
                        />
                    </HStack>
                </Flex>

                {/* Tabs Section - COMMENTED OUT FOR NOW */}
                {false && (
                    <Box px="25px" mb="20px">
                        <Tabs index={activeTab} onChange={setActiveTab} variant="enclosed" colorScheme="blue">
                            <TabList>
                                <Tab>Stocklist By Vessel</Tab>
                                <Tab>Stocklist By Client</Tab>
                            </TabList>

                            <TabPanels>
                                {/* Tab 1: Stocklist By Vessel */}
                                <TabPanel px="0" pt="20px">
                                    {/* Filters for By Vessel View */}
                                    <Box mb="20px">

                                        {/* Filters Box - Side by Side */}
                                        {(!vesselViewVesselData || !vesselViewClientData) && (
                                            <Box mb="20px" p="4" bg={cardBg} borderRadius="md" border="1px" borderColor={borderColor}>
                                                <Flex direction={{ base: "column", md: "row" }} gap="4" align="flex-start">
                                                    {/* Vessel Filter */}
                                                    {!vesselViewVesselData && (
                                                        <Box w="220px" minW="200px">
                                                            <Flex justify="space-between" align="center" mb="12px">
                                                                <Text fontSize="sm" fontWeight="600" color={textColor}>
                                                                    Filter by Vessel
                                                                </Text>
                                                            </Flex>
                                                            <SearchableSelect
                                                                value={vesselViewVessel}
                                                                onChange={(value) => setVesselViewVessel(value)}
                                                                options={vesselViewVesselOptions}
                                                                placeholder="Select Vessel"
                                                                displayKey="name"
                                                                valueKey="id"
                                                                formatOption={(option) => option.name || String(option.id ?? "")}
                                                                isLoading={isLoadingVesselViewVessels}
                                                                bg={inputBg}
                                                                color={inputText}
                                                                borderColor={borderColor}
                                                            />
                                                        </Box>
                                                    )}

                                                    {/* Client Filter */}
                                                    {!vesselViewClientData && (
                                                        <Box w="220px" minW="200px">
                                                            <Flex justify="space-between" align="center" mb="12px">
                                                                <Text fontSize="sm" fontWeight="600" color={textColor}>
                                                                    Filter by Client
                                                                </Text>
                                                            </Flex>
                                                            <SearchableSelect
                                                                value={vesselViewClient}
                                                                onChange={(value) => {
                                                                    setVesselViewClient(value);
                                                                    setVesselViewVessel(null);
                                                                }}
                                                                options={clients}
                                                                placeholder="Select Client"
                                                                displayKey="name"
                                                                valueKey="id"
                                                                formatOption={(option) => option.name || `Client ${option.id}`}
                                                                isLoading={false}
                                                                bg={inputBg}
                                                                color={inputText}
                                                                borderColor={borderColor}
                                                            />
                                                        </Box>
                                                    )}
                                                </Flex>
                                                <StatusFilterRow
                                                    statusEntries={Object.entries(STATUS_CONFIG)}
                                                    isChecked={(statusKey) => vesselViewStatuses.has(statusKey)}
                                                    onToggle={handleVesselViewStatusToggle}
                                                    borderColor={borderColor}
                                                    textColor={textColor}
                                                />
                                            </Box>
                                        )}

                                        {/* Orange Bar - Vessel Name and Client Name */}
                                        {(vesselViewVesselData || vesselViewClientData) && (
                                            <Box mb="20px" p="4" bg={orangeBannerBg} borderRadius="md">
                                                <VStack spacing="2" align="stretch">
                                                    {vesselViewVesselData && (
                                                        <HStack justify="space-between" align="center">
                                                            <Text fontSize="sm" fontWeight="700" color="white">
                                                                Vessel Name: {vesselViewVesselData.name}
                                                            </Text>
                                                            <Button
                                                                size="xs"
                                                                leftIcon={<Icon as={MdClose} />}
                                                                colorScheme="whiteAlpha"
                                                                variant="solid"
                                                                onClick={() => setVesselViewVessel(null)}
                                                            >
                                                                Clear
                                                            </Button>
                                                        </HStack>
                                                    )}
                                                    {vesselViewClientData && (
                                                        <HStack justify="space-between" align="center">
                                                            <Text fontSize="sm" fontWeight="700" color="white">
                                                                Client Name: {vesselViewClientData.name}
                                                            </Text>
                                                            <Button
                                                                size="xs"
                                                                leftIcon={<Icon as={MdClose} />}
                                                                colorScheme="whiteAlpha"
                                                                variant="solid"
                                                                onClick={() => setVesselViewClient(null)}
                                                            >
                                                                Clear
                                                            </Button>
                                                        </HStack>
                                                    )}
                                                </VStack>
                                                {vesselViewVesselData && vesselViewClientData ? (
                                                    <StatusFilterRow
                                                        statusEntries={Object.entries(STATUS_CONFIG)}
                                                        isChecked={(statusKey) => vesselViewStatuses.has(statusKey)}
                                                        onToggle={handleVesselViewStatusToggle}
                                                        borderColor="whiteAlpha.400"
                                                        textColor="white"
                                                    />
                                                ) : null}
                                            </Box>
                                        )}


                                    </Box>
                                </TabPanel>

                                {/* Tab 2: Stocklist By Client */}
                                <TabPanel px="0" pt="20px">
                                    {/* Basic Filters Section - Similar to Stock View / Edit */}
                                    <Box px="25px" mb="20px">
                                        <Card bg={cardBg} p="4" border="1px" borderColor={borderColor}>
                                            <VStack spacing="4" align="stretch">
                                                {/* Basic Filters */}
                                                <Box>
                                                    <HStack mb="3" justify="space-between">
                                                        <HStack>
                                                            <Icon as={MdFilterList} color="blue.500" />
                                                            <Text fontSize="md" fontWeight="700" color={textColor}>Basic Filters</Text>
                                                        </HStack>
                                                        <HStack>
                                                            {hasClientViewFilters && (
                                                                <Button
                                                                    size="xs"
                                                                    leftIcon={<Icon as={MdClose} />}
                                                                    colorScheme="red"
                                                                    variant="ghost"
                                                                    onClick={clearClientViewFilters}
                                                                >
                                                                    Clear All
                                                                </Button>
                                                            )}
                                                        </HStack>
                                                    </HStack>
                                                    <Flex direction={{ base: "column", md: "row" }} gap="3" wrap="wrap">
                                                        {/* Client Filter */}
                                                        <Box w="220px" minW="200px">
                                                            <HStack spacing="1">
                                                                <Box flex="1">
                                                                    <SearchableSelect
                                                                        value={clientViewClient}
                                                                        onChange={(value) => {
                                                                            setClientViewClient(value);
                                                                            setClientViewVesselFilter(null);
                                                                        }}
                                                                        options={clients}
                                                                        placeholder="Filter by Client"
                                                                        displayKey="name"
                                                                        valueKey="id"
                                                                        formatOption={(option) => option.name || `Client ${option.id}`}
                                                                        isLoading={false}
                                                                        bg={inputBg}
                                                                        color={inputText}
                                                                        borderColor={borderColor}
                                                                    />
                                                                </Box>
                                                                {clientViewClient && (
                                                                    <IconButton
                                                                        size="sm"
                                                                        icon={<Icon as={MdClose} />}
                                                                        colorScheme="red"
                                                                        variant="ghost"
                                                                        onClick={() => setClientViewClient(null)}
                                                                        aria-label="Clear client filter"
                                                                    />
                                                                )}
                                                            </HStack>
                                                        </Box>

                                                        {/* Vessel Filter */}
                                                        <Box w="220px" minW="200px">
                                                            <HStack spacing="1">
                                                                <Box flex="1">
                                                                    <SearchableSelect
                                                                        value={clientViewVesselFilter}
                                                                        onChange={(value) => setClientViewVesselFilter(value)}
                                                                        options={clientViewVesselOptions}
                                                                        placeholder="Filter by Vessel"
                                                                        displayKey="name"
                                                                        valueKey="id"
                                                                        formatOption={(option) => option.name || String(option.id ?? "")}
                                                                        isLoading={isLoadingClientViewVessels}
                                                                        bg={inputBg}
                                                                        color={inputText}
                                                                        borderColor={borderColor}
                                                                    />
                                                                </Box>
                                                            {clientViewVesselFilter && (
                                                                <IconButton
                                                                    size="sm"
                                                                    icon={<Icon as={MdClose} />}
                                                                    colorScheme="red"
                                                                    variant="ghost"
                                                                    onClick={() => setClientViewVesselFilter(null)}
                                                                    aria-label="Clear vessel filter"
                                                                />
                                                            )}
                                                        </HStack>
                                                    </Box>

                                                    {/* HUB 1 Filter */}
                                                    <Box w="220px" minW="200px">
                                                        <HStack spacing="1">
                                                            <Box flex="1">
                                                                <SearchableSelect
                                                                    value={clientViewViaHub1 != null ? String(clientViewViaHub1) : null}
                                                                    onChange={(id) => {
                                                                        const match = findOptionById("viaHub1", stockViaHub1Options, id);
                                                                        if (match) pinOption("viaHub1", match);
                                                                        setClientViewViaHub1(id);
                                                                    }}
                                                                    onSearchChange={setQViaHub1}

                                                                    serverSideSearch
                                                                    options={getOptionsForValue("viaHub1", stockViaHub1Options, clientViewViaHub1)}
                                                                    placeholder="Filter by HUB 1"
                                                                    displayKey="name"
                                                                    valueKey="id"
                                                                    formatOption={(option) => option.name || `Option ${option.id}`}
                                                                    isLoading={isLoadingDestinationOptions}
                                                                    bg={inputBg}
                                                                    color={inputText}
                                                                    borderColor={borderColor}
                                                                />
                                                            </Box>
                                                            {clientViewViaHub1 && (
                                                                <IconButton
                                                                    size="sm"
                                                                    icon={<Icon as={MdClose} />}
                                                                    colorScheme="red"
                                                                    variant="ghost"
                                                                    onClick={() => setClientViewViaHub1(null)}
                                                                    aria-label="Clear HUB 1 filter"
                                                                />
                                                            )}
                                                        </HStack>
                                                    </Box>
                                                </Flex>
                                                <StatusFilterRow
                                                    statusEntries={Object.entries(STATUS_CONFIG)}
                                                    isChecked={(statusKey) => clientViewStatuses.has(statusKey)}
                                                    onToggle={handleClientViewStatusToggle}
                                                    borderColor={borderColor}
                                                    textColor={textColor}
                                                />
                                                </Box>
                                            </VStack>
                                        </Card>
                                    </Box>

                                    {/* Filters for By Client View */}
                                    <Flex direction={{ base: "column", lg: "row" }} gap="4" mb="20px" align="flex-start">
                                        <Box flex="0 0 auto" minW={{ base: "100%", lg: "400px" }}>
                                            {/* Client Filter - Two Input Fields */}
                                            <Box mb="20px" p="4" bg={cardBg} borderRadius="md" border="1px" borderColor={borderColor}>

                                                <Flex direction="row" gap="4" align="stretch">
                                                    {/* Client ID Input */}
                                                    <FormControl w="220px" minW="200px">
                                                        <Flex justify="space-between" align="center" >
                                                            <FormLabel fontSize="xs" fontWeight="600" color={textColor} mb="8px">
                                                                Filter by Client ID
                                                            </FormLabel>
                                                            {clientViewClient && (
                                                                <Button
                                                                    size="xs"
                                                                    leftIcon={<Icon as={MdClose} />}
                                                                    colorScheme="red"
                                                                    variant="ghost"
                                                                    onClick={() => setClientViewClient(null)}
                                                                >
                                                                    Clear Filter
                                                                </Button>
                                                            )}
                                                        </Flex>
                                                        <SearchableSelect
                                                            value={clientViewClient}
                                                            onChange={(value) => {
                                                                setClientViewClient(value);
                                                                setClientViewVesselFilter(null);
                                                                // Client name will auto-fill via clientViewClientData
                                                            }}
                                                            options={clients}
                                                            placeholder="Select Client ID"
                                                            displayKey="id"
                                                            valueKey="id"
                                                            formatOption={(option) => `${option.id}`}
                                                            isLoading={false}
                                                            bg={inputBg}
                                                            color={inputText}
                                                            borderColor={borderColor}
                                                            padding="18px"
                                                        />
                                                    </FormControl>

                                                    {/* Client Name Input (Auto-filled, Read-only) */}
                                                    <FormControl w="220px" minW="200px">
                                                        <FormLabel fontSize="xs" fontWeight="600" color={textColor} mb="8px">
                                                            Client Name
                                                        </FormLabel>
                                                        <Input
                                                            value={clientViewClientData ? clientViewClientData.name : ""}
                                                            placeholder="Client name will auto-fill when ID is selected"
                                                            isReadOnly
                                                            bg={inputBg}
                                                            color={inputText}
                                                            borderColor={borderColor}
                                                            _focus={{ borderColor: borderColor }}
                                                        />
                                                    </FormControl>
                                                </Flex>
                                            </Box>

                                            {/* Client and Vessel Text Search Filters */}
                                            <Box mb="20px" p="4" bg={cardBg} borderRadius="md" border="1px" borderColor={borderColor}>
                                                <Text fontSize="sm" fontWeight="700" color={textColor} mb="12px">
                                                    SEARCH BY CLIENT OR VESSEL NAME
                                                </Text>
                                                <Flex direction="row" gap="4" align="stretch">
                                                    {/* Client Name Search */}
                                                    <FormControl w="220px" minW="200px">
                                                        <FormLabel fontSize="xs" fontWeight="600" color={textColor} mb="8px">
                                                            Search by Client Name
                                                        </FormLabel>
                                                        <HStack spacing="1">
                                                            <InputGroup size="md">
                                                                <InputLeftElement pointerEvents="none">
                                                                    <Icon as={MdSearch} color="gray.400" />
                                                                </InputLeftElement>
                                                                <Input
                                                                    value={clientViewSearchClient}
                                                                    onChange={(e) => setClientViewSearchClient(e.target.value)}
                                                                    placeholder="Type client name to search..."
                                                                    bg={inputBg}
                                                                    color={inputText}
                                                                    borderColor={borderColor}
                                                                    pl="10"
                                                                />
                                                            </InputGroup>
                                                            {clientViewSearchClient && (
                                                                <IconButton
                                                                    size="sm"
                                                                    icon={<Icon as={MdClose} />}
                                                                    colorScheme="red"
                                                                    variant="ghost"
                                                                    onClick={() => setClientViewSearchClient("")}
                                                                    aria-label="Clear client search"
                                                                />
                                                            )}
                                                        </HStack>
                                                    </FormControl>

                                                    {/* Vessel Name Search */}
                                                    <FormControl w="220px" minW="200px">
                                                        <FormLabel fontSize="xs" fontWeight="600" color={textColor} mb="8px">
                                                            Search by Vessel Name
                                                        </FormLabel>
                                                        <HStack spacing="1">
                                                            <InputGroup size="md">
                                                                <InputLeftElement pointerEvents="none">
                                                                    <Icon as={MdSearch} color="gray.400" />
                                                                </InputLeftElement>
                                                                <Input
                                                                    value={clientViewSearchVessel}
                                                                    onChange={(e) => setClientViewSearchVessel(e.target.value)}
                                                                    placeholder="Type vessel name to search..."
                                                                    bg={inputBg}
                                                                    color={inputText}
                                                                    borderColor={borderColor}
                                                                    pl="10"
                                                                />
                                                            </InputGroup>
                                                            {clientViewSearchVessel && (
                                                                <IconButton
                                                                    size="sm"
                                                                    icon={<Icon as={MdClose} />}
                                                                    colorScheme="red"
                                                                    variant="ghost"
                                                                    onClick={() => setClientViewSearchVessel("")}
                                                                    aria-label="Clear vessel search"
                                                                />
                                                            )}
                                                        </HStack>
                                                    </FormControl>
                                                </Flex>
                                            </Box>
                                        </Box>
                                    </Flex>
                                </TabPanel>

                            </TabPanels>
                        </Tabs>
                    </Box>
                )}

                {/* Tabs for Stock View and Client View */}
                <Box px="25px" mb="20px">
                    <Tabs isLazy index={isMainDb ? 0 : activeTab} onChange={isMainDb ? undefined : setActiveTab} variant="enclosed" colorScheme="blue">
                        <Flex justify="space-between" align="center" mb={isMainDb ? "0" : "4"}>
                            <TabList flex="1" display={isMainDb ? "none" : undefined}>
                                <Tab>Stock View / Edit</Tab>
                                <Tab>Stocklist view for clients</Tab>
                            </TabList>
                            {activeTab === 1 && (
                                <HStack spacing="3" ml="4">
                                    <Button
                                        size="sm"
                                        leftIcon={<Icon as={MdViewModule} />}
                                        colorScheme={clientViewFilterType === 'filter1' ? 'blue' : 'gray'}
                                        variant={clientViewFilterType === 'filter1' ? 'solid' : 'outline'}
                                        onClick={() => setClientViewFilterType('filter1')}
                                    >
                                        Filter 1
                                    </Button>
                                    <Button
                                        size="sm"
                                        leftIcon={<Icon as={MdViewList} />}
                                        colorScheme={clientViewFilterType === 'filter2' ? 'blue' : 'gray'}
                                        variant={clientViewFilterType === 'filter2' ? 'solid' : 'outline'}
                                        onClick={() => setClientViewFilterType('filter2')}
                                    >
                                        Filter 2
                                    </Button>
                                    <Button
                                        size="sm"
                                        leftIcon={<Icon as={MdViewList} />}
                                        colorScheme={clientViewFilterType === 'filter3' ? 'blue' : 'gray'}
                                        variant={clientViewFilterType === 'filter3' ? 'solid' : 'outline'}
                                        onClick={() => setClientViewFilterType('filter3')}
                                    >
                                        Filter 3
                                    </Button>
                                    {clientViewSelectedRows.size > 0 && (
                                        <>
                                            <Button
                                                size="sm"
                                                leftIcon={<Icon as={MdContentCopy} />}
                                                colorScheme="green"
                                                variant="outline"
                                                onClick={handleCopySelectedRows}
                                            >
                                                Copy Selected ({clientViewSelectedRows.size})
                                            </Button>
                                            <Button
                                                size="sm"
                                                leftIcon={<Icon as={MdContentCopy} />}
                                                colorScheme="purple"
                                                variant="outline"
                                                onClick={handleCopyCostRequestClientView}
                                            >
                                                Copy for request of cost
                                            </Button>
                                            <Button
                                                size="sm"
                                                leftIcon={<Icon as={MdNumbers} />}
                                                colorScheme="blue"
                                                variant="outline"
                                                onClick={onSelectedTotalsModalOpen}
                                            >
                                                Selected totals
                                            </Button>
                                        </>
                                    )}
                                </HStack>
                            )}
                        </Flex>

                        <TabPanels>
                            {/* Tab 1: Stock View / Edit */}
                            <TabPanel px="0" pt={isMainDb ? "0" : "20px"}>
                                {/* Basic Filters Section */}
                                <Collapse in={showFilters} animateOpacity>
                                    <Box mb="20px">
                                        <Card
                                            bg={cardBg}
                                            p="4"
                                            border="1px"
                                            borderColor={borderColor}
                                            {...(isMainDb ? { borderRadius: "lg", boxShadow: "sm" } : {})}
                                        >
                                            <VStack spacing="4" align="stretch">
                                                {/* Basic Filters */}
                                                <Box>
                                                    <HStack mb="3" justify="space-between">
                                                        <HStack>
                                                            <Icon as={MdFilterList} color="blue.500" />
                                                            <Text fontSize="md" fontWeight="700" color={textColor}>Basic Filters</Text>
                                                        </HStack>
                                                        <HStack>
                                                            {hasStockViewFilters && (
                                                                <Button
                                                                    size="xs"
                                                                    leftIcon={<Icon as={MdClose} />}
                                                                    colorScheme="red"
                                                                    variant="ghost"
                                                                    onClick={clearStockViewFilters}
                                                                >
                                                                    Clear All
                                                                </Button>
                                                            )}
                                                        </HStack>
                                                    </HStack>
                                                    <Flex direction={{ base: "column", md: "row" }} gap="3" wrap="wrap">
                                                        {/* Stock Item ID Filter */}
                                                        {renderStockViewTextFilter({
                                                            value: stockViewStockItemId,
                                                            placeholder: "Filter by Stock Item ID",
                                                            setter: setStockViewStockItemId,
                                                        })}

                                                        {/* Client Filter */}
                                                        <Box w="220px" minW="200px">
                                                            <HStack spacing="1">
                                                                <Box flex="1">
                                                                    <SearchableSelect
                                                                        value={stockViewClient}
                                                                        onChange={(value) => {
                                                                            setStockViewClient(value);
                                                                            setStockViewVessel(null);
                                                                        }}
                                                                        onSearchChange={(text) => setExtraQuery("q_client", text)}
                                                                        serverSideSearch
                                                                        options={clientFilterOptions}
                                                                        placeholder="Filter by Client"
                                                                        displayKey="name"
                                                                        valueKey="id"
                                                                        formatOption={(option) => option.name || `Client ${option.id}`}
                                                                        fallbackDisplay={
                                                                            clients.find((c) => String(c.id) === String(stockViewClient))?.name || ""
                                                                        }
                                                                        isLoading={isLoadingDestinationOptions}
                                                                        bg={inputBg}
                                                                        color={inputText}
                                                                        borderColor={borderColor}
                                                                    />
                                                                </Box>
                                                                {stockViewClient && (
                                                                    <IconButton
                                                                        size="sm"
                                                                        icon={<Icon as={MdClose} />}
                                                                        colorScheme="red"
                                                                        variant="ghost"
                                                                        onClick={() => setStockViewClient(null)}
                                                                        aria-label="Clear client filter"
                                                                    />
                                                                )}
                                                            </HStack>
                                                        </Box>

                                                        {/* Vessel Filter */}
                                                        <Box w="220px" minW="200px">
                                                            <HStack spacing="1">
                                                                <Box flex="1">
                                                                    <SearchableSelect
                                                                        value={stockViewVessel}
                                                                        onChange={(value) => setStockViewVessel(value)}
                                                                        onSearchChange={(text) => setExtraQuery("q_vessel", text)}
                                                                        serverSideSearch
                                                                        options={vesselFilterOptions}
                                                                        placeholder="Filter by Vessel"
                                                                        displayKey="name"
                                                                        valueKey="id"
                                                                        formatOption={(option) => option.name || String(option.id ?? "")}
                                                                        fallbackDisplay={
                                                                            vessels.find((v) => String(v.id) === String(stockViewVessel))?.name || ""
                                                                        }
                                                                        isLoading={isLoadingDestinationOptions}
                                                                        bg={inputBg}
                                                                        color={inputText}
                                                                        borderColor={borderColor}
                                                                    />
                                                                </Box>
                                                                {stockViewVessel && (
                                                                    <IconButton
                                                                        size="sm"
                                                                        icon={<Icon as={MdClose} />}
                                                                        colorScheme="red"
                                                                        variant="ghost"
                                                                        onClick={() => setStockViewVessel(null)}
                                                                        aria-label="Clear vessel filter"
                                                                    />
                                                                )}
                                                            </HStack>
                                                        </Box>

                                                        {/* Status Filter */}
                                                        <Box w="220px" minW="200px">
                                                            <HStack spacing="1">
                                                                <Box flex="1">
                                                                    <Select
                                                                        value={stockViewStatus}
                                                                        onChange={(e) => setStockViewStatus(e.target.value)}
                                                                        bg={inputBg}
                                                                        color={inputText}
                                                                        borderColor={borderColor}
                                                                    >
                                                                        <option value="">All Statuses</option>
                                                                        {stockViewStatusFilterOptions.map((opt) => (
                                                                            <option key={opt.value} value={opt.value}>
                                                                                {opt.label}
                                                                            </option>
                                                                        ))}
                                                                    </Select>
                                                                </Box>
                                                                {stockViewStatus && (
                                                                    <IconButton
                                                                        size="sm"
                                                                        icon={<Icon as={MdClose} />}
                                                                        colorScheme="red"
                                                                        variant="ghost"
                                                                        onClick={() => setStockViewStatus("")}
                                                                        aria-label="Clear status filter"
                                                                    />
                                                                )}
                                                            </HStack>
                                                        </Box>

                                                        {/* Date on Stock Filter (opens range modal) */}
                                                        <Box w="220px" minW="200px">
                                                            <HStack spacing="1">
                                                                <Button
                                                                    size="sm"
                                                                    w="100%"
                                                                    variant={createDateFrom || createDateTo ? "solid" : "outline"}
                                                                    colorScheme={createDateFrom || createDateTo ? "blue" : "gray"}
                                                                    leftIcon={<Icon as={MdDateRange} />}
                                                                    onClick={onCreateDateModalOpen}
                                                                >
                                                                    {createDateFrom || createDateTo ? "Edit Date Filter" : "Filter by Dates"}
                                                                </Button>
                                                            </HStack>
                                                        </Box>

                                                        {/* Days on Stock Filter (min and max range) */}
                                                        <Box w="220px" minW="200px">
                                                            <HStack spacing="1">
                                                                <Tooltip label="Filter by days on stock (min to max). Single value will be treated as minimum." hasArrow>
                                                                    <Button
                                                                        size="sm"
                                                                        w="100%"
                                                                        variant={daysRangeFrom || daysRangeTo ? "solid" : "outline"}
                                                                        colorScheme={daysRangeFrom || daysRangeTo ? "blue" : "gray"}
                                                                        leftIcon={<Icon as={MdNumbers} />}
                                                                        onClick={onDaysRangeModalOpen}
                                                                    >
                                                                        {daysRangeFrom || daysRangeTo ? "Edit Days Filter" : "Filter by Days"}
                                                                    </Button>
                                                                </Tooltip>
                                                            </HStack>
                                                        </Box>

                                                        {/* Warehouse ID Filter */}
                                                        {renderStockViewTextFilter({
                                                            value: stockViewFilterWarehouseNew,
                                                            placeholder: "Filter by Warehouse ID",
                                                            setter: setStockViewFilterWarehouseNew,
                                                        })}

                                                        {/* SO Number Filter */}
                                                        {renderStockViewTextFilter({
                                                            value: stockViewFilterSO,
                                                            placeholder: "Filter by SO Number",
                                                            setter: setStockViewFilterSO,
                                                        })}

                                                        {/* SI Number Filter */}
                                                        {renderStockViewTextFilter({
                                                            value: stockViewFilterSI,
                                                            placeholder: "Filter by SI Number",
                                                            setter: setStockViewFilterSI,
                                                        })}

                                                        {/* SI Combined Filter */}
                                                        {renderStockViewTextFilter({
                                                            value: stockViewFilterSICombined,
                                                            placeholder: "Filter by SI Combined",
                                                            setter: setStockViewFilterSICombined,
                                                        })}

                                                        {/* DI Number Filter */}
                                                        {renderStockViewTextFilter({
                                                            value: stockViewFilterDI,
                                                            placeholder: "Filter by DI Number",
                                                            setter: setStockViewFilterDI,
                                                        })}

                                                        {/* Via HUB 1 Filter */}
                                                        <Box w="220px" minW="200px">
                                                            <HStack spacing="1">
                                                                <Box flex="1">
                                                                    <SearchableSelect
                                                                        value={stockViewViaHub1 != null ? String(stockViewViaHub1) : null}
                                                                        onChange={(id) => {
                                                                            const match = findOptionById("viaHub1", stockViaHub1Options, id);
                                                                            if (match) pinOption("viaHub1", match);
                                                                            setStockViewViaHub1(id);
                                                                        }}
                                                                        onSearchChange={setQViaHub1}

                                                                        serverSideSearch
                                                                        options={getOptionsForValue("viaHub1", stockViaHub1Options, stockViewViaHub1)}
                                                                        placeholder="Filter by Via HUB 1"
                                                                        displayKey="name"
                                                                        valueKey="id"
                                                                        formatOption={(option) => option.name || `Option ${option.id}`}
                                                                        isLoading={isLoadingDestinationOptions}
                                                                        bg={inputBg}
                                                                        color={inputText}
                                                                        borderColor={borderColor}
                                                                    />
                                                                </Box>
                                                                {stockViewViaHub1 && (
                                                                    <IconButton
                                                                        size="sm"
                                                                        icon={<Icon as={MdClose} />}
                                                                        colorScheme="red"
                                                                        variant="ghost"
                                                                        onClick={() => setStockViewViaHub1(null)}
                                                                        aria-label="Clear Via HUB 1 filter"
                                                                    />
                                                                )}
                                                            </HStack>
                                                        </Box>

                                                        {/* Via HUB 2 Filter */}
                                                        <Box w="220px" minW="200px">
                                                            <HStack spacing="1">
                                                                <Box flex="1">
                                                                    <SearchableSelect
                                                                        value={stockViewViaHub2 != null ? String(stockViewViaHub2) : null}
                                                                        onChange={(id) => {
                                                                            const match = findOptionById("viaHub2", stockViaHub2Options, id);
                                                                            if (match) pinOption("viaHub2", match);
                                                                            setStockViewViaHub2(id);
                                                                        }}
                                                                        onSearchChange={setQViaHub2}

                                                                        serverSideSearch
                                                                        options={getOptionsForValue("viaHub2", stockViaHub2Options, stockViewViaHub2)}
                                                                        placeholder="Filter by Via HUB 2"
                                                                        displayKey="name"
                                                                        valueKey="id"
                                                                        formatOption={(option) => option.name || `Option ${option.id}`}
                                                                        isLoading={isLoadingDestinationOptions}
                                                                        bg={inputBg}
                                                                        color={inputText}
                                                                        borderColor={borderColor}
                                                                    />
                                                                </Box>
                                                                {stockViewViaHub2 && (
                                                                    <IconButton
                                                                        size="sm"
                                                                        icon={<Icon as={MdClose} />}
                                                                        colorScheme="red"
                                                                        variant="ghost"
                                                                        onClick={() => setStockViewViaHub2(null)}
                                                                        aria-label="Clear Via HUB 2 filter"
                                                                    />
                                                                )}
                                                            </HStack>
                                                        </Box>

                                                        {/* AP Destination Filter */}
                                                        <Box w="220px" minW="200px">
                                                            <HStack spacing="1">
                                                                <Box flex="1">
                                                                    <SearchableSelect
                                                                        value={stockViewApDestination != null ? String(stockViewApDestination) : null}
                                                                        onChange={(id) => {
                                                                            const match = findOptionById("apDestination", stockNarviApDestinationOptions, id);
                                                                            if (match) pinOption("apDestination", match);
                                                                            setStockViewApDestination(id);
                                                                        }}
                                                                        onSearchChange={setQNarviApDestination}

                                                                        serverSideSearch
                                                                        options={getOptionsForValue("apDestination", stockNarviApDestinationOptions, stockViewApDestination)}
                                                                        placeholder="Filter by AP Destination"
                                                                        displayKey="name"
                                                                        valueKey="id"
                                                                        formatOption={(option) => option.name || `Option ${option.id}`}
                                                                        isLoading={isLoadingDestinationOptions}
                                                                        bg={inputBg}
                                                                        color={inputText}
                                                                        borderColor={borderColor}
                                                                    />
                                                                </Box>
                                                                {stockViewApDestination && (
                                                                    <IconButton
                                                                        size="sm"
                                                                        icon={<Icon as={MdClose} />}
                                                                        colorScheme="red"
                                                                        variant="ghost"
                                                                        onClick={() => setStockViewApDestination(null)}
                                                                        aria-label="Clear AP Destination filter"
                                                                    />
                                                                )}
                                                            </HStack>
                                                        </Box>

                                                        {/* Origin Filter */}
                                                        <Box w="220px" minW="200px">
                                                            <HStack spacing="1">
                                                                <Box flex="1">
                                                                    <SearchableSelect
                                                                        value={stockViewOriginFilterId != null ? String(stockViewOriginFilterId) : null}
                                                                        onChange={(id) => {
                                                                            if (id == null || id === "") {
                                                                                setStockViewOrigin(null);
                                                                                return;
                                                                            }
                                                                            const match = findOptionById("origin", stockOriginTextOptions, id);
                                                                            if (match) pinOption("origin", match);
                                                                            setStockViewOrigin(
                                                                                match?.name
                                                                                    ? normalizeStockOriginHubText(match.name)
                                                                                    : null
                                                                            );
                                                                        }}
                                                                        onSearchChange={setQOriginText}

                                                                        serverSideSearch
                                                                        options={getOptionsForValue("origin", stockOriginTextOptions, stockViewOriginFilterId)}
                                                                        placeholder="Filter by Origin"
                                                                        displayKey="name"
                                                                        valueKey="id"
                                                                        formatOption={(option) => option.name || `Option ${option.id}`}
                                                                        isLoading={isLoadingDestinationOptions}
                                                                        bg={inputBg}
                                                                        color={inputText}
                                                                        borderColor={borderColor}
                                                                    />
                                                                </Box>
                                                                {stockViewOrigin && (
                                                                    <IconButton
                                                                        size="sm"
                                                                        icon={<Icon as={MdClose} />}
                                                                        colorScheme="red"
                                                                        variant="ghost"
                                                                        onClick={() => setStockViewOrigin(null)}
                                                                        aria-label="Clear Origin filter"
                                                                    />
                                                                )}
                                                            </HStack>
                                                        </Box>
                                                        {/* Req No Filter */}
                                                        {renderStockViewTextFilter({
                                                            value: stockViewFilterReqNo,
                                                            placeholder: "Filter by Req No...",
                                                            setter: setStockViewFilterReqNo,
                                                        })}
                                                        {/* PO Number Filter */}
                                                        {renderStockViewTextFilter({
                                                            value: stockViewFilterPO,
                                                            placeholder: "Filter by PO number...",
                                                            setter: setStockViewFilterPO,
                                                        })}
                                                        {/* Has Destination Filter */}
                                                        <Box w="220px" minW="200px" display="flex" alignItems="center">
                                                            <Checkbox
                                                                size="md"
                                                                colorScheme="blue"
                                                                isChecked={stockViewHasDestination}
                                                                onChange={(e) => setStockViewHasDestination(e.target.checked)}
                                                            >
                                                                <Text fontSize="sm" color={textColor} fontWeight="500">
                                                                    Has destination
                                                                </Text>
                                                            </Checkbox>
                                                        </Box>
                                                        {/* Brand Issue Filter */}
                                                        <Box w="220px" minW="200px" display="flex" alignItems="center">
                                                            <Checkbox
                                                                size="md"
                                                                colorScheme="blue"
                                                                isChecked={stockViewBrandIssue}
                                                                onChange={(e) => setStockViewBrandIssue(e.target.checked)}
                                                            >
                                                                <Text fontSize="sm" color={textColor} fontWeight="500">
                                                                    Brand issue (X)
                                                                </Text>
                                                            </Checkbox>
                                                        </Box>
                                                    </Flex>
                                                    <StatusFilterRow
                                                        statusEntries={Object.entries(STATUS_CONFIG).filter(([statusKey]) => {
                                                            if (stockViewActiveFilter === "false") {
                                                                return ARCHIVE_STOCK_STATUSES.includes(statusKey);
                                                            }
                                                            return !ARCHIVE_STOCK_STATUSES.includes(statusKey);
                                                        })}
                                                        isChecked={(statusKey) => vesselViewStatuses.has(statusKey)}
                                                        onToggle={handleVesselViewStatusToggle}
                                                        borderColor={borderColor}
                                                        textColor={textColor}
                                                    />
                                                </Box>

                                                {/* Sorting Info Box */}
                                                {sortOption !== 'none' && (
                                                    <Box mt="2" p="3" bg={sortInfoBg} borderRadius="md" border="1px" borderColor={sortInfoBorder}>
                                                        <Text fontSize="xs" color={textColor} fontWeight="600" mb="1">Sorting Order:</Text>
                                                        <Text fontSize="xs" color={textColor} opacity={0.8} whiteSpace="pre-line">
                                                            {getStockSortDescription(sortOption)}
                                                        </Text>
                                                    </Box>
                                                )}

                                                {/* Results Count */}
                                                <Text fontSize="sm" color={tableTextColorSecondary}>
                                                    {isViewingSelected
                                                        ? `${allFilteredItems.length} selected items`
                                                        : `${allFilteredItems.length} of ${total_count > 0 ? total_count : stockList.length} stock items`}
                                                    {(stockViewClient || stockViewVessel || stockViewStatus || stockViewStockItemId || stockViewDateOnStock || stockViewDaysOnStock || stockViewViaHub1 || stockViewViaHub2 || stockViewApDestination || stockViewOrigin || stockViewFilterSO || stockViewFilterSI || stockViewFilterSICombined || stockViewFilterDI || stockViewFilterPO || stockViewFilterReqNo || stockViewFilterWarehouseNew || stockViewSearchFilter || stockViewHasDestination || stockViewBrandIssue || vesselViewStatuses.size > 0 || isViewingSelected) && " (filtered)"}
                                                </Text>
                                            </VStack>
                                        </Card>
                                    </Box>
                                </Collapse>

                                {/* Active items toggle, Fetch all, Select All and Bulk Action Buttons */}
                                <Flex px="25px" mb="20px" align="center" gap="4" flexWrap="wrap">
                                    <HStack spacing="2" align="center">
                                        <Text fontSize="sm" color={textColor} fontWeight="600">
                                            Active items
                                        </Text>
                                        <Switch
                                            size="md"
                                            colorScheme="green"
                                            isChecked={stockViewActiveFilter !== "false"}
                                            onChange={(e) => {
                                                const next = e.target.checked ? "true" : "false";
                                                setStockViewActiveFilter(next);
                                                if (stockViewStatus && isArchiveStockStatus(stockViewStatus) !== (next === "false")) {
                                                    setStockViewStatus("");
                                                }
                                            }}
                                        />
                                        <Text fontSize="xs" color={tableTextColorSecondary}>
                                            {stockViewActiveFilter === "false"
                                                ? "Showing released / shipped / delivered / cancelled"
                                                : "Showing active items"}
                                        </Text>
                                    </HStack>
                                    <HStack spacing="2" align="center" opacity={canFetchAllStockList ? 1 : 0.5}>
                                        <Text fontSize="sm" color={textColor} fontWeight="600">
                                            Fetch all
                                        </Text>
                                        <Switch
                                            size="md"
                                            colorScheme="green"
                                            isChecked={listUsesFetchAll}
                                            isDisabled={!canFetchAllStockList}
                                            onChange={(e) => {
                                                if (!canFetchAllStockList) return;
                                                setFetchAllStockList(e.target.checked);
                                                setIsViewingSelected(false);
                                                setStockViewPage(1);
                                                setClientViewPage(1);
                                                setApiFetchTrigger((t) => t + 1);
                                            }}
                                        />
                                        <Text fontSize="xs" color={tableTextColorSecondary}>
                                            {!canFetchAllStockList
                                                ? "Apply a filter to enable fetch all"
                                                : listUsesFetchAll
                                                    ? "Loading all matching records"
                                                    : "Loading 40 records per page"}
                                        </Text>
                                    </HStack>
                                    {allFilteredItems.length > 0 && (
                                        <Button
                                            leftIcon={<Icon as={allPageItemsSelected ? MdCheckBox : MdCheckBoxOutlineBlank} />}
                                            colorScheme="blue"
                                            size="sm"
                                            variant={allPageItemsSelected ? "solid" : "outline"}
                                            onClick={() => handleSelectAll(!allPageItemsSelected)}
                                        >
                                            {allPageItemsSelected ? "Deselect Page" : `Select Page (${displayedItems.length})`}
                                        </Button>
                                    )}
                                    {selectedRows.size > 0 && (
                                        <>
                                            <Badge colorScheme="blue" fontSize="sm" px="2" py="1" borderRadius="md">
                                                {formatSelectionLabel(selectedRows.size, selectedOnPageCount)}
                                            </Badge>
                                            <Button
                                                leftIcon={<Icon as={MdVisibility} />}
                                                colorScheme={isViewingSelected ? "blue" : "green"}
                                                size="sm"
                                                onClick={handleBulkView}
                                            >
                                                {isViewingSelected ? "Show All" : "View Selected"}
                                            </Button>
                                            <Tooltip label={stockViewEditLimitMessage} isDisabled={!stockViewEditLimitMessage} hasArrow shouldWrapChildren>
                                                <Button
                                                    leftIcon={<Icon as={MdEdit} />}
                                                    colorScheme="red"
                                                    size="sm"
                                                    onClick={handleNavigateToEdit}
                                                    isDisabled={Boolean(stockViewEditLimitMessage)}
                                                    isLoading={isEditSelectedLoading}
                                                >
                                                    Edit Selected
                                                </Button>
                                            </Tooltip>
                                            <Button
                                                leftIcon={<Icon as={MdContentCopy} />}
                                                colorScheme="teal"
                                                size="sm"
                                                variant="outline"
                                                onClick={handleCopyStockViewSelectedRows}
                                            >
                                                Copy Selected
                                            </Button>
                                            <Button
                                                leftIcon={<Icon as={MdContentCopy} />}
                                                colorScheme="purple"
                                                size="sm"
                                                variant="outline"
                                                onClick={handleCopyCostRequestStockView}
                                            >
                                                Copy for request of cost
                                            </Button>
                                            <Button
                                                leftIcon={<Icon as={MdPrint} />}
                                                colorScheme="blue"
                                                size="sm"
                                                variant="outline"
                                                onClick={handlePrintStockViewSelected}
                                            >
                                                Export PDF
                                            </Button>
                                            <Button
                                                leftIcon={<Icon as={MdDownload} />}
                                                colorScheme="green"
                                                size="sm"
                                                variant="outline"
                                                onClick={handleExportStockViewSelectedExcel}
                                            >
                                                Export Excel
                                            </Button>
                                            <Button
                                                leftIcon={<Icon as={MdPictureAsPdf} />}
                                                colorScheme="blue"
                                                variant="outline"
                                                size="sm"
                                                onClick={() => openMergePdf("all")}
                                            >
                                                Merge PDF
                                            </Button>
                                            <Button
                                                leftIcon={<Icon as={MdPictureAsPdf} />}
                                                colorScheme="blue"
                                                variant="outline"
                                                size="sm"
                                                onClick={() => openMergePdf("cipl")}
                                            >
                                                CIPL PDF
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                onClick={handleClearStockViewSelection}
                                            >
                                                Clear Selection
                                            </Button>
                                        </>
                                    )}
                                </Flex>

                                {/* View Selected notices: source, missing items, items now on an instruction or archived */}
                                {isViewingSelected && (
                                    <VStack align="stretch" spacing="2" px="25px" mb="20px">
                                        <Alert status="info" borderRadius="md">
                                            <AlertIcon />
                                            <Box flex="1">
                                                <AlertDescription>
                                                    Viewing {stockViewSelectedItems.length} selected items from all searches. Filters are not applied.
                                                </AlertDescription>
                                                {selectedViewUsesSnapshots && (
                                                    <Text fontSize="sm">
                                                        Showing items as they were when you selected them. Values edited since may be out of date.
                                                    </Text>
                                                )}
                                            </Box>
                                            <Button size="sm" onClick={handleBulkView}>Show All</Button>
                                        </Alert>
                                        {selectedViewStatus === "error" && (
                                            <Alert status="error" borderRadius="md">
                                                <AlertIcon />
                                                <AlertDescription flex="1">
                                                    {selectedViewErrorText || describeStockLoadErrors([])}
                                                </AlertDescription>
                                                <Button size="sm" onClick={() => setSelectedViewReloadKey((key) => key + 1)}>Retry</Button>
                                            </Alert>
                                        )}
                                        {stockViewMissingIds.length > 0 && (
                                            <Alert status="warning" borderRadius="md">
                                                <AlertIcon />
                                                <AlertDescription flex="1">
                                                    {stockViewMissingIds.length} selected items could not be found: ID {stockViewMissingIds.slice(0, 10).join(", ")}
                                                    {stockViewMissingIds.length > 10 ? ` and ${stockViewMissingIds.length - 10} more` : ""}
                                                </AlertDescription>
                                                <Button size="sm" onClick={() => removeFromStockViewSelection(stockViewMissingIds)}>
                                                    Remove from selection
                                                </Button>
                                            </Alert>
                                        )}
                                        {(stockViewSelectedStatusGroups.onInstruction.length > 0 || stockViewSelectedStatusGroups.archived.length > 0) && (
                                            <Alert status="warning" borderRadius="md">
                                                <AlertIcon />
                                                <AlertDescription flex="1">
                                                    {[
                                                        stockViewSelectedStatusGroups.onInstruction.length > 0
                                                            ? `${stockViewSelectedStatusGroups.onInstruction.length} on a Shipping or Delivery Instruction`
                                                            : null,
                                                        stockViewSelectedStatusGroups.archived.length > 0
                                                            ? `${stockViewSelectedStatusGroups.archived.length} released, shipped, delivered or cancelled`
                                                            : null,
                                                    ].filter(Boolean).join("; ")}
                                                </AlertDescription>
                                                <Button
                                                    size="sm"
                                                    onClick={() => removeFromStockViewSelection(
                                                        [...stockViewSelectedStatusGroups.onInstruction, ...stockViewSelectedStatusGroups.archived].map(getStockRowKey)
                                                    )}
                                                >
                                                    Remove these from selection
                                                </Button>
                                            </Alert>
                                        )}
                                    </VStack>
                                )}

                                {/* Table with fields in exact order from image */}
                                <Box
                                    overflowX="auto"
                                    overflowY="auto"
                                    position="relative"
                                    minH="400px"
                                    maxH={isMainDb ? "calc(100vh - 260px)" : "800px"}
                                    {...(isMainDb ? { border: "1px", borderColor, borderRadius: "lg", boxShadow: "sm" } : {})}
                                    sx={{
                                        "&::-webkit-scrollbar": { width: "8px", height: "8px" },
                                        "&::-webkit-scrollbar-track": { background: "gray.100", borderRadius: "4px" },
                                        "&::-webkit-scrollbar-thumb": { background: "gray.300", borderRadius: "4px" },
                                        "&::-webkit-scrollbar-thumb:hover": { background: "gray.400" },
                                    }}
                                >
                                    {isLoading || selectedViewLoading ? (
                                        stockTableLoading
                                    ) : displayedItems.length === 0 ? (
                                        <Center py="60px" px="25px">
                                            <VStack spacing="4" maxW="400px" p="6" bg={tableRowBgAlt} borderRadius="lg" border="1px" borderColor={borderColor}>
                                                <Icon as={MdInventory2} boxSize="14" color={emptyPanelIconColor} />
                                                <Text color={tableTextColor} fontWeight="600">
                                                    {hasStockViewFilters ? "No stock items match your filter criteria." : "No stock items available."}
                                                </Text>
                                                {hasStockViewFilters && (
                                                    <>
                                                        <Text color={tableTextColorSecondary} fontSize="sm" textAlign="center">
                                                            Try adjusting your filters to see more results.
                                                        </Text>
                                                        <Button
                                                            size="sm"
                                                            leftIcon={<Icon as={MdClose} />}
                                                            colorScheme="red"
                                                            variant="outline"
                                                            onClick={clearStockViewFilters}
                                                        >
                                                            Clear All
                                                        </Button>
                                                    </>
                                                )}
                                            </VStack>
                                        </Center>
                                    ) : (
                                        <StockViewDataTable
                                            displayedItems={displayedItems}
                                            selectedRows={selectedRows}
                                            showCancelReason={stockViewActiveFilter === "false"}
                                            cellProps={cellProps}
                                            headerProps={headerProps}
                                            stickyBody={stockViewStickyBodyProps}
                                            stickyHeader={stockViewStickyHeaderProps}
                                            tableHeaderBg={tableHeaderBg}
                                            tableBorderColor={tableBorderColor}
                                            tableRowBg={tableRowBg}
                                            tableTextColor={tableTextColor}
                                            plainColors={isMainDb}
                                            tableRowBgAlt={isMainDb ? mainDbRowBgAlt : tableRowBgAlt}
                                            tableRowHoverBg={isMainDb ? mainDbRowHoverBg : tableRowHoverBg}
                                            shippingOrders={shippingOrdersFromStock}
                                            emptyFilters={stockViewEmptyFilters}
                                            onEmptyFilterChange={handleColumnEmptyFilter}
                                            onSelectAll={handleSelectAll}
                                            onSelect={handleRowSelect}
                                            onEdit={handleEditItem}
                                            onOpenDimensions={onOpenDimensions}
                                            onPreviewAll={onPreviewAll}
                                            onDownloadFile={handleDownloadFile}
                                            onOpenPreviousReports={onOpenPreviousReports}
                                        />
                                    )}
                                </Box>

                                {/* Pagination Controls for Stock View / Edit */}
                                {allFilteredItems.length > 0 && isViewingSelected && (
                                    <Box px="25px" py={4}>
                                        <Text fontSize="sm" color={textColor}>
                                            Showing all {allFilteredItems.length} selected items
                                        </Text>
                                    </Box>
                                )}
                                {allFilteredItems.length > 0 && !isViewingSelected && stockViewUsesFetchAll && (
                                    <Box px="25px" py={4}>
                                        <Text fontSize="sm" color={textColor}>
                                            Showing all {allFilteredItems.length} matching records (fetch all)
                                        </Text>
                                    </Box>
                                )}
                                {allFilteredItems.length > 0 && !isViewingSelected && !stockViewUsesFetchAll && (() => {
                                    const totalDisplay = total_count > 0 ? total_count : allFilteredItems.length;
                                    const apiTotalPages = total_pages > 0 ? total_pages : Math.ceil((total_count || 0) / PAGE_SIZE);
                                    const startRow = total_count > 0 ? (stockViewPage - 1) * PAGE_SIZE + 1 : 1;
                                    const endRow = total_count > 0 ? Math.min(stockViewPage * PAGE_SIZE, total_count) : allFilteredItems.length;

                                    return (
                                        <Box px="25px" py={4}>
                                            <Flex justify="space-between" align="center" flexWrap="wrap" gap={4}>
                                                <HStack spacing={3}>
                                                    <Text fontSize="sm" color={textColor}>
                                                        Showing {startRow}-{endRow} of {totalDisplay} items
                                                    </Text>
                                                </HStack>

                                                {/* Pagination buttons */}
                                                <HStack spacing={2}>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => setStockViewPage(1)}
                                                        isDisabled={!has_previous || stockViewPage === 1}
                                                        bg={inputBg}
                                                        color={inputText}
                                                        borderColor={borderColor}
                                                    >
                                                        First
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => setStockViewPage(stockViewPage - 1)}
                                                        isDisabled={!has_previous}
                                                        bg={inputBg}
                                                        color={inputText}
                                                        borderColor={borderColor}
                                                    >
                                                        Previous
                                                    </Button>

                                                    {/* Page numbers */}
                                                    <HStack spacing={1}>
                                                        {Array.from({ length: Math.min(5, apiTotalPages) }, (_, i) => {
                                                            let pageNum;
                                                            if (apiTotalPages <= 5) {
                                                                pageNum = i + 1;
                                                            } else if (stockViewPage <= 3) {
                                                                pageNum = i + 1;
                                                            } else if (stockViewPage >= apiTotalPages - 2) {
                                                                pageNum = apiTotalPages - 4 + i;
                                                            } else {
                                                                pageNum = stockViewPage - 2 + i;
                                                            }

                                                            return (
                                                                <Button
                                                                    key={pageNum}
                                                                    size="sm"
                                                                    variant={stockViewPage === pageNum ? "solid" : "outline"}
                                                                    colorScheme={stockViewPage === pageNum ? "blue" : "gray"}
                                                                    onClick={() => setStockViewPage(pageNum)}
                                                                    bg={stockViewPage === pageNum ? undefined : inputBg}
                                                                    color={stockViewPage === pageNum ? undefined : inputText}
                                                                    borderColor={borderColor}
                                                                >
                                                                    {pageNum}
                                                                </Button>
                                                            );
                                                        })}
                                                    </HStack>

                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => setStockViewPage(stockViewPage + 1)}
                                                        isDisabled={!has_next}
                                                        bg={inputBg}
                                                        color={inputText}
                                                        borderColor={borderColor}
                                                    >
                                                        Next
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => setStockViewPage(apiTotalPages)}
                                                        isDisabled={!has_next || stockViewPage === apiTotalPages}
                                                        bg={inputBg}
                                                        color={inputText}
                                                        borderColor={borderColor}
                                                    >
                                                        Last
                                                    </Button>
                                                </HStack>
                                            </Flex>
                                        </Box>
                                    );
                                })()}
                            </TabPanel>

                            {/* Tab 2: Stocklist view for clients */}
                            <TabPanel px="0" pt="20px">
                                {/* Basic Filters Section - Similar to Stock View / Edit */}
                                <Box px="25px" mb="20px">
                                    <Card bg={cardBg} p="4" border="1px" borderColor={borderColor}>
                                        <VStack spacing="4" align="stretch">
                                            {/* Basic Filters */}
                                            <Box>
                                                <HStack mb="3" justify="space-between">
                                                    <HStack>
                                                        <Icon as={MdFilterList} color="blue.500" />
                                                        <Text fontSize="md" fontWeight="700" color={textColor}>Basic Filters</Text>
                                                    </HStack>
                                                    <HStack spacing="2">
                                                        {/* Client view sorting menu */}
                                                        <Menu>
                                                            <MenuButton
                                                                as={Button}
                                                                size="xs"
                                                                leftIcon={<Icon as={MdSort} />}
                                                                colorScheme="blue"
                                                                variant="solid"
                                                            >
                                                                {getClientStockSortButtonLabel(clientSortOption)}
                                                            </MenuButton>
                                                            <MenuList>
                                                                <StockHubSortMenuItems
                                                                    sortOption={clientSortOption}
                                                                    onSelect={setClientSortOption}
                                                                />
                                                                <MenuItem onClick={() => setClientSortOption("via_vessel")}>
                                                                    Sort by VIA VESSEL (Alphabetically)
                                                                </MenuItem>
                                                                <MenuItem onClick={() => setClientSortOption("status")}>
                                                                    Sort by Stock Status
                                                                </MenuItem>
                                                                <MenuItem onClick={() => setClientSortOption("via_hub_status")}>
                                                                    Sort by VIA HUB + Status
                                                                </MenuItem>
                                                                <MenuItem onClick={() => setClientSortOption("via_vessel_status")}>
                                                                    Sort by VIA VESSEL + Status
                                                                </MenuItem>
                                                                <MenuItem onClick={() => setClientSortOption("via_vessel_via_hub_status")}>
                                                                    Sort by VIA VESSEL + VIA HUB + Status
                                                                </MenuItem>
                                                                <MenuItem onClick={() => setClientSortOption("none")}>
                                                                    No Sort
                                                                </MenuItem>
                                                            </MenuList>
                                                        </Menu>

                                                        {hasClientViewFilters && (
                                                            <Button
                                                                size="xs"
                                                                leftIcon={<Icon as={MdClose} />}
                                                                colorScheme="red"
                                                                variant="ghost"
                                                                onClick={clearClientViewFilters}
                                                            >
                                                                Clear All
                                                            </Button>
                                                        )}
                                                    </HStack>
                                                </HStack>
                                                <Flex direction={{ base: "column", md: "row" }} gap="3" wrap="wrap">
                                                    {/* Client Filter */}
                                                    <Box w="220px" minW="200px">
                                                        <HStack spacing="1">
                                                            <Box flex="1">
                                                                <SearchableSelect
                                                                    value={clientViewClient}
                                                                    onChange={(value) => {
                                                                        setClientViewClient(value);
                                                                        setClientViewVesselFilter(null);
                                                                    }}
                                                                    options={clients}
                                                                    placeholder="Filter by Client"
                                                                    displayKey="name"
                                                                    valueKey="id"
                                                                    formatOption={(option) => option.name || `Client ${option.id}`}
                                                                    isLoading={false}
                                                                    bg={inputBg}
                                                                    color={inputText}
                                                                    borderColor={borderColor}
                                                                />
                                                            </Box>
                                                            {clientViewClient && (
                                                                <IconButton
                                                                    size="sm"
                                                                    icon={<Icon as={MdClose} />}
                                                                    colorScheme="red"
                                                                    variant="ghost"
                                                                    onClick={() => setClientViewClient(null)}
                                                                    aria-label="Clear client filter"
                                                                />
                                                            )}
                                                        </HStack>
                                                    </Box>

                                                    {/* Vessel Filter */}
                                                    <Box w="220px" minW="200px">
                                                        <HStack spacing="1">
                                                            <Box flex="1">
                                                                <SearchableSelect
                                                                    value={clientViewVesselFilter}
                                                                    onChange={(value) => setClientViewVesselFilter(value)}
                                                                    options={clientViewVesselOptions}
                                                                    placeholder="Filter by Vessel"
                                                                    displayKey="name"
                                                                    valueKey="id"
                                                                    formatOption={(option) => option.name || String(option.id ?? "")}
                                                                    isLoading={isLoadingClientViewVessels}
                                                                    bg={inputBg}
                                                                    color={inputText}
                                                                    borderColor={borderColor}
                                                                />
                                                            </Box>
                                                            {clientViewVesselFilter && (
                                                                <IconButton
                                                                    size="sm"
                                                                    icon={<Icon as={MdClose} />}
                                                                    colorScheme="red"
                                                                    variant="ghost"
                                                                    onClick={() => setClientViewVesselFilter(null)}
                                                                    aria-label="Clear vessel filter"
                                                                />
                                                            )}
                                                        </HStack>
                                                    </Box>

                                                    {/* HUB 1 Filter */}
                                                    <Box w="220px" minW="200px">
                                                        <HStack spacing="1">
                                                            <Box flex="1">
                                                                <SearchableSelect
                                                                    value={clientViewViaHub1 != null ? String(clientViewViaHub1) : null}
                                                                    onChange={(id) => {
                                                                        const match = findOptionById("viaHub1", stockViaHub1Options, id);
                                                                        if (match) pinOption("viaHub1", match);
                                                                        setClientViewViaHub1(id);
                                                                    }}
                                                                    onSearchChange={setQViaHub1}

                                                                    serverSideSearch
                                                                    options={getOptionsForValue("viaHub1", stockViaHub1Options, clientViewViaHub1)}
                                                                    placeholder="Filter by HUB 1"
                                                                    displayKey="name"
                                                                    valueKey="id"
                                                                    formatOption={(option) => option.name || `Option ${option.id}`}
                                                                    isLoading={isLoadingDestinationOptions}
                                                                    bg={inputBg}
                                                                    color={inputText}
                                                                    borderColor={borderColor}
                                                                />
                                                            </Box>
                                                            {clientViewViaHub1 && (
                                                                <IconButton
                                                                    size="sm"
                                                                    icon={<Icon as={MdClose} />}
                                                                    colorScheme="red"
                                                                    variant="ghost"
                                                                    onClick={() => setClientViewViaHub1(null)}
                                                                    aria-label="Clear HUB 1 filter"
                                                                />
                                                            )}
                                                        </HStack>
                                                    </Box>

                                                    {/* Date on Stock Filter (opens range modal) */}
                                                    <Box w="220px" minW="200px">
                                                        <HStack spacing="1">
                                                            <Button
                                                                size="sm"
                                                                w="100%"
                                                                variant={createDateFrom || createDateTo ? "solid" : "outline"}
                                                                colorScheme={createDateFrom || createDateTo ? "blue" : "gray"}
                                                                leftIcon={<Icon as={MdDateRange} />}
                                                                onClick={onCreateDateModalOpen}
                                                            >
                                                                {createDateFrom || createDateTo ? "Edit Date Filter" : "Filter by Dates"}
                                                            </Button>
                                                        </HStack>
                                                    </Box>

                                                </Flex>
                                                <StatusFilterRow
                                                    statusEntries={Object.entries(STATUS_CONFIG)}
                                                    isChecked={(statusKey) => clientViewStatuses.has(statusKey)}
                                                    onToggle={handleClientViewStatusToggle}
                                                    borderColor={borderColor}
                                                    textColor={textColor}
                                                />
                                                {/* Results Count + Fetch all */}
                                                <HStack spacing="4" align="center" flexWrap="wrap" mt="3">
                                                    <Text fontSize="sm" color={tableTextColorSecondary}>
                                                        {clientIsViewingSelected
                                                            ? `${filteredAndSortedStock.length} selected items`
                                                            : `${filteredAndSortedStock.length} of ${total_count > 0 ? total_count : stockList.length} stock items`}
                                                        {(clientViewClient || clientViewVesselFilter || clientViewViaHub1 || clientViewSearchClient || clientViewSearchVessel || createDateFrom || createDateTo || clientViewStatuses.size > 0 || clientIsViewingSelected) && " (filtered)"}
                                                    </Text>
                                                    <HStack spacing="2" align="center" opacity={canFetchAllStockList ? 1 : 0.5}>
                                                        <Text fontSize="sm" color={textColor} fontWeight="600">
                                                            Fetch all
                                                        </Text>
                                                        <Switch
                                                            size="md"
                                                            colorScheme="green"
                                                            isChecked={listUsesFetchAll}
                                                            isDisabled={!canFetchAllStockList}
                                                            onChange={(e) => {
                                                                if (!canFetchAllStockList) return;
                                                                setFetchAllStockList(e.target.checked);
                                                                setClientIsViewingSelected(false);
                                                                setStockViewPage(1);
                                                                setClientViewPage(1);
                                                                setApiFetchTrigger((t) => t + 1);
                                                            }}
                                                        />
                                                        <Text fontSize="xs" color={tableTextColorSecondary}>
                                                            {!canFetchAllStockList
                                                                ? "Apply a filter to enable fetch all"
                                                                : listUsesFetchAll
                                                                    ? "Loading all matching records"
                                                                    : "Loading 40 records per page"}
                                                        </Text>
                                                    </HStack>
                                                </HStack>
                                            </Box>
                                        </VStack>
                                    </Card>
                                </Box>

                                {/* Selection Controls */}
                                <Box px="25px" mb="4">
                                    <Flex justify="space-between" align="center">
                                        <HStack spacing={3}>
                                            <Button
                                                size="sm"
                                                leftIcon={<Icon as={MdCheckBox} />}
                                                colorScheme="blue"
                                                variant="outline"
                                                onClick={handleClientViewSelectAllClick}
                                                isDisabled={filteredAndSortedStock.length === 0}
                                            >
                                                Select All
                                            </Button>
                                            <Button
                                                size="sm"
                                                leftIcon={<Icon as={MdCheckBoxOutlineBlank} />}
                                                colorScheme="gray"
                                                variant="outline"
                                                onClick={handleClientViewClearSelection}
                                                isDisabled={clientViewSelectedRows.size === 0}
                                            >
                                                Clear Selection
                                            </Button>
                                            {clientViewSelectedRows.size > 0 && (
                                                <>
                                                    <Badge colorScheme="blue" fontSize="sm" px="2" py="1" borderRadius="md">
                                                        {formatSelectionLabel(clientViewSelectedRows.size, clientSelectedOnPageCount)}
                                                    </Badge>
                                                    <Button
                                                        size="sm"
                                                        leftIcon={<Icon as={MdVisibility} />}
                                                        colorScheme={clientIsViewingSelected ? "blue" : "green"}
                                                        onClick={handleClientViewBulkView}
                                                    >
                                                        {clientIsViewingSelected ? "Show All" : "View Selected"}
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        leftIcon={<Icon as={MdPrint} />}
                                                        colorScheme="blue"
                                                        variant="outline"
                                                        onClick={handlePrintClientViewSelected}
                                                    >
                                                        Export PDF
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        leftIcon={<Icon as={MdDownload} />}
                                                        colorScheme="green"
                                                        variant="outline"
                                                        onClick={handleExportClientViewSelectedExcel}
                                                    >
                                                        Export Excel
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        leftIcon={<Icon as={MdContentCopy} />}
                                                        colorScheme="purple"
                                                        variant="outline"
                                                        onClick={handleCopyCostRequestClientView}
                                                    >
                                                        Copy for request of cost
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        leftIcon={<Icon as={MdNumbers} />}
                                                        colorScheme="blue"
                                                        variant="outline"
                                                        onClick={onSelectedTotalsModalOpen}
                                                    >
                                                        Selected totals
                                                    </Button>
                                                </>
                                            )}
                                        </HStack>
                                    </Flex>
                                </Box>

                                {/* View Selected notices: source, missing items, items now on an instruction or archived */}
                                {clientIsViewingSelected && (
                                    <VStack align="stretch" spacing="2" px="25px" mb="20px">
                                        <Alert status="info" borderRadius="md">
                                            <AlertIcon />
                                            <Box flex="1">
                                                <AlertDescription>
                                                    Viewing {clientViewSelectedItems.length} selected items from all searches. Filters are not applied.
                                                </AlertDescription>
                                                {clientSelectedViewUsesSnapshots && (
                                                    <Text fontSize="sm">
                                                        Showing items as they were when you selected them. Values edited since may be out of date.
                                                    </Text>
                                                )}
                                            </Box>
                                            <Button size="sm" onClick={handleClientViewBulkView}>Show All</Button>
                                        </Alert>
                                        {clientSelectedViewStatus === "error" && (
                                            <Alert status="error" borderRadius="md">
                                                <AlertIcon />
                                                <AlertDescription flex="1">
                                                    {clientSelectedViewErrorText || describeStockLoadErrors([])}
                                                </AlertDescription>
                                                <Button size="sm" onClick={() => setClientSelectedViewReloadKey((key) => key + 1)}>Retry</Button>
                                            </Alert>
                                        )}
                                        {clientViewMissingIds.length > 0 && (
                                            <Alert status="warning" borderRadius="md">
                                                <AlertIcon />
                                                <AlertDescription flex="1">
                                                    {clientViewMissingIds.length} selected items could not be found: ID {clientViewMissingIds.slice(0, 10).join(", ")}
                                                    {clientViewMissingIds.length > 10 ? ` and ${clientViewMissingIds.length - 10} more` : ""}
                                                </AlertDescription>
                                                <Button size="sm" onClick={() => removeFromClientViewSelection(clientViewMissingIds)}>
                                                    Remove from selection
                                                </Button>
                                            </Alert>
                                        )}
                                        {(clientViewSelectedStatusGroups.onInstruction.length > 0 || clientViewSelectedStatusGroups.archived.length > 0) && (
                                            <Alert status="warning" borderRadius="md">
                                                <AlertIcon />
                                                <AlertDescription flex="1">
                                                    {[
                                                        clientViewSelectedStatusGroups.onInstruction.length > 0
                                                            ? `${clientViewSelectedStatusGroups.onInstruction.length} on a Shipping or Delivery Instruction`
                                                            : null,
                                                        clientViewSelectedStatusGroups.archived.length > 0
                                                            ? `${clientViewSelectedStatusGroups.archived.length} released, shipped, delivered or cancelled`
                                                            : null,
                                                    ].filter(Boolean).join("; ")}
                                                </AlertDescription>
                                                <Button
                                                    size="sm"
                                                    onClick={() => removeFromClientViewSelection(
                                                        [...clientViewSelectedStatusGroups.onInstruction, ...clientViewSelectedStatusGroups.archived].map(getStockRowKey)
                                                    )}
                                                >
                                                    Remove these from selection
                                                </Button>
                                            </Alert>
                                        )}
                                    </VStack>
                                )}

                                {/* Table with fields for client view only */}
                                <Box
                                    overflowX="auto"
                                    overflowY="auto"
                                    position="relative"
                                    minH="400px"
                                    maxH="calc(100vh - 280px)"
                                    sx={{
                                        "&::-webkit-scrollbar": { width: "8px", height: "8px" },
                                        "&::-webkit-scrollbar-track": { background: "gray.100", borderRadius: "4px" },
                                        "&::-webkit-scrollbar-thumb": { background: "gray.300", borderRadius: "4px" },
                                        "&::-webkit-scrollbar-thumb:hover": { background: "gray.400" },
                                    }}
                                >
                                    {isLoading || clientSelectedViewLoading ? (
                                        stockTableLoading
                                    ) : filteredAndSortedStock.length === 0 ? (
                                        <Center py="60px" px="25px">
                                            <VStack spacing="4" maxW="400px" p="6" bg={tableRowBgAlt} borderRadius="lg" border="1px" borderColor={borderColor}>
                                                <Icon as={MdInventory2} boxSize="14" color={emptyPanelIconColor} />
                                                <Text color={tableTextColor} fontWeight="600">
                                                    {hasClientViewFilters ? "No stock items match your filter criteria." : "No stock items available."}
                                                </Text>
                                                {hasClientViewFilters && (
                                                    <>
                                                        <Text color={tableTextColorSecondary} fontSize="sm" textAlign="center">
                                                            Try adjusting your filters to see more results.
                                                        </Text>
                                                        <Button
                                                            size="sm"
                                                            leftIcon={<Icon as={MdClose} />}
                                                            colorScheme="red"
                                                            variant="outline"
                                                            onClick={clearClientViewFilters}
                                                        >
                                                            Clear All
                                                        </Button>
                                                    </>
                                                )}
                                            </VStack>
                                        </Center>
                                    ) : (
                                        <ClientViewDataTable
                                            displayedItems={displayedItems}
                                            selectedRows={clientViewSelectedRows}
                                            columns={activeClientViewTableColumns}
                                            cellProps={cellProps}
                                            headerProps={headerProps}
                                            tableHeaderBg={tableHeaderBg}
                                            tableRowBg={tableRowBg}
                                            tableTextColor={tableTextColor}
                                            shippingOrders={clientViewShippingOrders}
                                            onSelectAll={handleClientViewSelectAll}
                                            onToggle={handleClientViewRowToggle}
                                            onPrint={handlePrintClientViewRow}
                                        />
                                    )}
                                </Box>

                                {/* Pagination Controls for Client View */}
                                {allFilteredItems.length > 0 && clientIsViewingSelected && (
                                    <Box px="25px" py={4}>
                                        <Text fontSize="sm" color={textColor}>
                                            Showing all {allFilteredItems.length} selected items
                                        </Text>
                                    </Box>
                                )}
                                {allFilteredItems.length > 0 && !clientIsViewingSelected && clientViewUsesFetchAll && (
                                    <Box px="25px" py={4}>
                                        <Text fontSize="sm" color={textColor}>
                                            Showing all {allFilteredItems.length} matching records (fetch all)
                                        </Text>
                                    </Box>
                                )}
                                {allFilteredItems.length > 0 && !clientIsViewingSelected && !clientViewUsesFetchAll && (() => {
                                    const totalDisplay = total_count > 0 ? total_count : allFilteredItems.length;
                                    const apiTotalPages = total_pages > 0 ? total_pages : Math.ceil((total_count || 0) / PAGE_SIZE);
                                    const startRow = total_count > 0 ? (clientViewPage - 1) * PAGE_SIZE + 1 : 1;
                                    const endRow = total_count > 0 ? Math.min(clientViewPage * PAGE_SIZE, total_count) : allFilteredItems.length;

                                    return (
                                        <Box px="25px" py={4}>
                                            <Flex justify="space-between" align="center" flexWrap="wrap" gap={4}>
                                                <HStack spacing={3}>
                                                    <Text fontSize="sm" color={textColor}>
                                                        Showing {startRow}-{endRow} of {totalDisplay} items
                                                    </Text>
                                                </HStack>

                                                {/* Pagination buttons */}
                                                <HStack spacing={2}>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => setClientViewPage(1)}
                                                        isDisabled={!has_previous || clientViewPage === 1}
                                                        bg={inputBg}
                                                        color={inputText}
                                                        borderColor={borderColor}
                                                    >
                                                        First
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => setClientViewPage(clientViewPage - 1)}
                                                        isDisabled={!has_previous}
                                                        bg={inputBg}
                                                        color={inputText}
                                                        borderColor={borderColor}
                                                    >
                                                        Previous
                                                    </Button>

                                                    {/* Page numbers */}
                                                    <HStack spacing={1}>
                                                        {Array.from({ length: Math.min(5, apiTotalPages) }, (_, i) => {
                                                            let pageNum;
                                                            if (apiTotalPages <= 5) {
                                                                pageNum = i + 1;
                                                            } else if (clientViewPage <= 3) {
                                                                pageNum = i + 1;
                                                            } else if (clientViewPage >= apiTotalPages - 2) {
                                                                pageNum = apiTotalPages - 4 + i;
                                                            } else {
                                                                pageNum = clientViewPage - 2 + i;
                                                            }

                                                            return (
                                                                <Button
                                                                    key={pageNum}
                                                                    size="sm"
                                                                    variant={clientViewPage === pageNum ? "solid" : "outline"}
                                                                    colorScheme={clientViewPage === pageNum ? "blue" : "gray"}
                                                                    onClick={() => setClientViewPage(pageNum)}
                                                                    bg={clientViewPage === pageNum ? undefined : inputBg}
                                                                    color={clientViewPage === pageNum ? undefined : inputText}
                                                                    borderColor={borderColor}
                                                                >
                                                                    {pageNum}
                                                                </Button>
                                                            );
                                                        })}
                                                    </HStack>

                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => setClientViewPage(clientViewPage + 1)}
                                                        isDisabled={!has_next}
                                                        bg={inputBg}
                                                        color={inputText}
                                                        borderColor={borderColor}
                                                    >
                                                        Next
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => setClientViewPage(apiTotalPages)}
                                                        isDisabled={!has_next || clientViewPage === apiTotalPages}
                                                        bg={inputBg}
                                                        color={inputText}
                                                        borderColor={borderColor}
                                                    >
                                                        Last
                                                    </Button>
                                                </HStack>
                                            </Flex>
                                        </Box>
                                    );
                                })()}
                            </TabPanel>
                        </TabPanels>
                    </Tabs>
                </Box>

                {/* Remove bulk actions and old table - keeping only status filter and new table above */}
                {false && (
                    <>
                        {/* Bulk Action Buttons - Show one set at a time */}
                        {(selectedRows.size > 0 || editingRowIds.size > 0) && (
                            <Flex px="25px" mb="20px" align="center" gap="3">
                                {editingRowIds.size > 0 ? (
                                    <>
                                        <Text fontSize="sm" color={textColor} fontWeight="600">
                                            {editingRowIds.size} item(s) being edited
                                        </Text>
                                        <Button
                                            leftIcon={<Icon as={MdCheck} />}
                                            colorScheme="green"
                                            size="sm"
                                            onClick={handleBulkSave}
                                        >
                                            Save All ({editingRowIds.size})
                                        </Button>
                                        <Button
                                            leftIcon={<Icon as={MdCancel} />}
                                            colorScheme="red"
                                            size="sm"
                                            onClick={handleEditCancel}
                                        >
                                            Cancel All
                                        </Button>
                                    </>
                                ) : (
                                    <>
                                        {selectedRows.size > 0 && (
                                            <>
                                                <Text fontSize="sm" color={textColor} fontWeight="600">
                                                    {selectedRows.size} item(s) selected
                                                </Text>
                                                <Button
                                                    leftIcon={<Icon as={MdVisibility} />}
                                                    colorScheme={isViewingSelected ? "blue" : "green"}
                                                    size="sm"
                                                    onClick={handleBulkView}
                                                >
                                                    {isViewingSelected ? "Show All" : "View Selected"}
                                                </Button>
                                                <Button
                                                    leftIcon={<Icon as={MdEdit} />}
                                                    colorScheme="red"
                                                    size="sm"
                                                    onClick={handleBulkEdit}
                                                >
                                                    Edit Selected
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() => {
                                                        setSelectedRows(new Set());
                                                        setIsViewingSelected(false);
                                                    }}
                                                >
                                                    Clear Selection
                                                </Button>
                                            </>
                                        )}
                                    </>
                                )}
                            </Flex>
                        )}

                        {/* Table Container */}
                        <Box pr="25px" overflowX="auto" position="relative" minH="400px">
                            {isLoading ? (
                                stockTableLoading
                            ) : filteredAndSortedStock.length === 0 ? (
                                <Center py="80px" px="25px">
                                    <VStack
                                        spacing="5"
                                        maxW="400px"
                                        p="8"
                                        bg={tableRowBgAlt}
                                        borderRadius="lg"
                                        border="1px"
                                        borderColor={borderColor}
                                    >
                                        <Icon as={MdInventory2} boxSize="16" color={emptyPanelIconColor} />
                                        <VStack spacing="1">
                                            <Text color={tableTextColor} fontSize="lg" fontWeight="600">
                                                No stock items found
                                            </Text>
                                            <Text color={tableTextColorSecondary} fontSize="sm" textAlign="center">
                                                {(() => {
                                                    const hasStockViewFilters = stockViewStockItemId || stockViewClient || stockViewVessel || stockViewStatus || stockViewDateOnStock || stockViewDaysOnStock || stockViewViaHub1 || stockViewViaHub2 || stockViewApDestination || stockViewOrigin || stockViewFilterSO || stockViewFilterSI || stockViewFilterSICombined || stockViewFilterDI || stockViewFilterPO || stockViewFilterReqNo || stockViewFilterWarehouseNew || stockViewSearchFilter || stockViewHasDestination || stockViewBrandIssue || vesselViewVessel || vesselViewClient || vesselViewStatuses.size > 0 || isViewingSelected;
                                                    const hasClientViewFilters = clientViewClient || clientViewVesselFilter || clientViewViaHub1 || clientViewSearchClient || clientViewSearchVessel || clientViewStatuses.size > 0 || isViewingSelected;
                                                    if (activeTab === 0) {
                                                        return hasStockViewFilters
                                                            ? "Try adjusting your filters or status selections to see more results."
                                                            : "No stock items are available yet.";
                                                    } else {
                                                        return hasClientViewFilters
                                                            ? "Try adjusting your filters or status selections to see more results."
                                                            : "No stock items are available yet.";
                                                    }
                                                })()}
                                            </Text>
                                        </VStack>
                                    </VStack>
                                </Center>
                            ) : (
                                <Table variant="unstyled" size="sm" ml="25px">
                                    <Thead bg={tableHeaderBg}>
                                        <Tr>
                                            <Th
                                                borderRight="1px"
                                                borderColor={tableBorderColor}
                                                py="12px"
                                                px="8px"
                                                fontSize="12px"
                                                fontWeight="600"
                                                textTransform="uppercase"
                                                width="40px"
                                                minW="40px"
                                                maxW="40px"
                                                color="#000000"
                                            >
                                                <Checkbox
                                                    isChecked={allPageItemsSelected}
                                                    isIndeterminate={somePageItemsSelected && !allPageItemsSelected}
                                                    onChange={(e) => handleSelectAll(e.target.checked)}
                                                    size="sm"
                                                    borderColor="gray.600"
                                                    colorScheme="blue"
                                                    sx={{
                                                        "& .chakra-checkbox__control": {
                                                            borderColor: "gray.600",
                                                            _checked: {
                                                                borderColor: "blue.500",
                                                                bg: "blue.500",
                                                            },
                                                        },
                                                    }}
                                                />
                                            </Th>
                                            {activeTab === 0 ? (
                                                <>
                                                    <Th {...headerProps}>VESSEL</Th>
                                                    <Th {...headerProps}>SUPPLIER</Th>
                                                    <Th {...headerProps}>REQ NO</Th>
                                                    <Th {...headerProps}>PO NUMBER</Th>
                                                    <Th {...headerProps}>SO NUMBER</Th>
                                                    <Th {...headerProps}>SI NUMBER</Th>
                                                    <Th {...headerProps}>SI COMBINED</Th>
                                                    <Th {...headerProps}>DI NUMBER</Th>
                                                    <Th {...headerProps}>STOCK STATUS</Th>
                                                    <Th {...headerProps}>WAREHOUSE ID</Th>
                                                    <Th {...headerProps}>ORIGIN</Th>
                                                    <Th {...headerProps}>HUB 1</Th>
                                                    <Th {...headerProps}>HUB 2</Th>
                                                    <Th {...headerProps}>AP DESTINATION</Th>
                                                    <Th {...headerProps}>DESTINATION</Th>
                                                    <Th {...headerProps}>SHIPPING DOCS</Th>
                                                    <Th {...headerProps}>EXPORT DOC 1</Th>
                                                    <Th {...headerProps}>EXPORT DOC 2</Th>
                                                    <Th {...headerProps}>EXP READY FROM SUPPLIER</Th>
                                                    <Th {...headerProps}>DATE ON STOCK</Th>
                                                    <Th {...headerProps} textAlign="center">DAYS ON STOCK</Th>
                                                    <Th {...headerProps}>SHIPPED DATE</Th>
                                                    <Th {...headerProps}>DELIVERED DATE</Th>
                                                    <Th {...headerProps}>DG/UN NUMBER</Th>
                                                    <Th {...headerProps}>REMARKS</Th>
                                                    <Th {...headerProps}>BOXES</Th>
                                                    <Th {...headerProps}>ACTUAL WEIGHT</Th>
                                                    <Th {...headerProps}>LWH TEXT</Th>
                                                    <Th {...headerProps}>TOTAL VOLUME CBM</Th>
                                                    <Th {...headerProps}>TOTAL CW AIR FREIGHT</Th>
                                                    <Th {...headerProps}>CURRENCY</Th>
                                                    <Th {...headerProps}>VALUE</Th>
                                                    <Th {...headerProps}>CLIENT</Th>
                                                    <Th {...headerProps}>INTERNAL REMARKS</Th>
                                                    <Th {...headerProps}>FILES</Th>
                                                    <Th {...headerProps}>STOCKITEMID</Th>
                                                    <Th {...headerProps}>ACTIONS</Th>
                                                </>
                                            ) : (
                                                <>
                                                    <Th {...headerProps}>STOCK_ID</Th>
                                                    <Th {...headerProps}>STOCK STATUS</Th>
                                                    <Th {...headerProps}>EXPECTED READY</Th>
                                                    <Th {...headerProps}>DATE ON STOCK</Th>
                                                    <Th {...headerProps} textAlign="center">DAYS ON STOCK</Th>
                                                    <Th {...headerProps}>SHIPPED DATE</Th>
                                                    <Th {...headerProps}>DELIVERED DATE</Th>
                                                    <Th {...headerProps}>WAREHOUSE ID</Th>
                                                    <Th {...headerProps}>SUPPLIER</Th>
                                                    <Th {...headerProps}>REQ NO</Th>
                                                    <Th {...headerProps}>PO#</Th>
                                                    <Th {...headerProps}>DG/UN NUMBER</Th>
                                                    <Th {...headerProps}>BOXES</Th>
                                                    <Th {...headerProps}>KG</Th>
                                                    <Th {...headerProps}>CBM</Th>
                                                    <Th {...headerProps}>CUR</Th>
                                                    <Th {...headerProps}>VALUE</Th>
                                                    <Th {...headerProps}>ORIGIN</Th>
                                                    <Th {...headerProps}>HUB 1</Th>
                                                    <Th {...headerProps}>HUB 2</Th>
                                                    <Th {...headerProps}>AP DEST</Th>
                                                    <Th {...headerProps}>DESTINATION</Th>
                                                    <Th {...headerProps}>SHIPPING DOC</Th>
                                                    <Th {...headerProps}>EXPORT DOC 1</Th>
                                                    <Th {...headerProps}>EXPORT DOC 2</Th>
                                                    <Th {...headerProps}>REMARKS</Th>
                                                    <Th {...headerProps}>VESSEL</Th>
                                                    <Th {...headerProps}>SO NUMBER</Th>
                                                    <Th {...headerProps}>SI NUMBER</Th>
                                                    <Th {...headerProps}>SIC NUMBER</Th>
                                                    <Th {...headerProps}>DI NUMBER</Th>
                                                    <Th {...headerProps}>FILES</Th>
                                                    <Th {...headerProps}>ACTIONS</Th>
                                                </>
                                            )}
                                        </Tr>
                                    </Thead>
                                    <Tbody>
                                        {renderTableRows(paginatedStock)}
                                    </Tbody>
                                </Table>
                            )}
                        </Box>

                        {/* Results Summary and Pagination */}
                        {filteredAndSortedStock.length > 0 && (
                            <Flex px="25px" justify="space-between" align="center" py="20px" wrap="wrap" gap="4">
                                {/* Records per page selector and info */}
                                <HStack spacing={3}>
                                    <Text fontSize="sm" color={tableTextColorSecondary}>
                                        Records per page:
                                    </Text>
                                    <Select
                                        size="sm"
                                        w="80px"
                                        value={itemsPerPage}
                                        onChange={(e) => setItemsPerPage(Number(e.target.value))}
                                        bg={inputBg}
                                        color={inputText}
                                        borderColor={borderColor}
                                    >
                                        <option value={10}>10</option>
                                        <option value={25}>25</option>
                                        <option value={50}>50</option>
                                        <option value={100}>100</option>
                                    </Select>
                                    <Text fontSize="sm" color={tableTextColorSecondary}>
                                        Showing {startIndex + 1} to {Math.min(endIndex, filteredAndSortedStock.length)} of {filteredAndSortedStock.length} stock items
                                        {(() => {
                                            if (activeTab === 0) {
                                                return (vesselViewVessel || vesselViewClient || vesselViewStatuses.size > 0 || isViewingSelected) ? " (filtered)" : "";
                                            } else {
                                                return (clientViewClient || clientViewVesselFilter || clientViewViaHub1 || clientViewSearchClient || clientViewSearchVessel || clientViewStatuses.size > 0 || isViewingSelected) ? " (filtered)" : "";
                                            }
                                        })()}
                                        {filteredAndSortedStock.length !== stockList.length && ` of ${stockList.length} total`}
                                    </Text>
                                </HStack>

                                {/* Pagination buttons */}
                                <HStack spacing={2}>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => setCurrentPage(1)}
                                        isDisabled={currentPage === 1}
                                    >
                                        First
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                                        isDisabled={currentPage === 1}
                                    >
                                        Previous
                                    </Button>

                                    {/* Page numbers */}
                                    <HStack spacing={1}>
                                        {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                                            let pageNum;
                                            if (totalPages <= 5) {
                                                pageNum = i + 1;
                                            } else if (currentPage <= 3) {
                                                pageNum = i + 1;
                                            } else if (currentPage >= totalPages - 2) {
                                                pageNum = totalPages - 4 + i;
                                            } else {
                                                pageNum = currentPage - 2 + i;
                                            }

                                            return (
                                                <Button
                                                    key={pageNum}
                                                    size="sm"
                                                    variant={currentPage === pageNum ? "solid" : "outline"}
                                                    colorScheme={currentPage === pageNum ? "blue" : "gray"}
                                                    onClick={() => setCurrentPage(pageNum)}
                                                >
                                                    {pageNum}
                                                </Button>
                                            );
                                        })}
                                    </HStack>

                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                                        isDisabled={currentPage >= totalPages}
                                    >
                                        Next
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => setCurrentPage(totalPages)}
                                        isDisabled={currentPage === totalPages}
                                    >
                                        Last
                                    </Button>
                                </HStack>
                            </Flex>
                        )}
                    </>
                )}
            </Card>

            <Modal isOpen={isSelectedTotalsModalOpen} onClose={onSelectedTotalsModalClose} size="lg" isCentered>
                <ModalOverlay bg="blackAlpha.600" backdropFilter="blur(4px)" />
                <ModalContent>
                    <ModalHeader
                        fontSize="xl"
                        fontWeight="bold"
                        pb={3}
                        borderBottom="1px"
                        borderColor={borderColor}
                    >
                        <HStack spacing={2}>
                            <Icon as={MdNumbers} color="blue.500" />
                            <Text>Selected totals</Text>
                            <Badge colorScheme="blue" fontSize="sm" px={2} py={1} borderRadius="full">
                                {clientViewSelectedItems.length} {clientViewSelectedItems.length === 1 ? "item" : "items"}
                            </Badge>
                        </HStack>
                    </ModalHeader>
                    <ModalCloseButton />
                    <ModalBody py={6}>
                        <Table variant="simple" size="sm">
                            <Thead>
                                <Tr>
                                    <Th borderColor={borderColor}>BOXES</Th>
                                    <Th borderColor={borderColor}>KILOS</Th>
                                    <Th borderColor={borderColor}>TOTAL VOLUME (CBM)</Th>
                                </Tr>
                            </Thead>
                            <Tbody>
                                <Tr>
                                    <Td borderColor={borderColor} fontWeight="700">{formatStockTotalBoxes(clientViewSelectedTotals.boxes)}</Td>
                                    <Td borderColor={borderColor} fontWeight="700">{formatStockTotalKilos(clientViewSelectedTotals.kilos)}</Td>
                                    <Td borderColor={borderColor} fontWeight="700">{formatVolumeCbm(clientViewSelectedTotals.cbm)}</Td>
                                </Tr>
                            </Tbody>
                        </Table>
                        <Table variant="simple" size="sm" mt={6}>
                            <Thead>
                                <Tr>
                                    <Th borderColor={borderColor}>CURRENCY</Th>
                                    <Th borderColor={borderColor} isNumeric>TOTAL VALUE</Th>
                                </Tr>
                            </Thead>
                            <Tbody>
                                {selectedValueTotals.rows.map((row) => (
                                    <Tr key={row.currency}>
                                        <Td borderColor={borderColor} fontWeight="700">{row.currency}</Td>
                                        <Td borderColor={borderColor} fontWeight="700" isNumeric>{formatStockValueDisplay(row.total)}</Td>
                                    </Tr>
                                ))}
                            </Tbody>
                        </Table>
                        {selectedValueTotals.missingCount > 0 && (
                            <Text mt={2} fontSize="sm" color="orange.500">
                                {selectedValueTotals.missingCount} selected {selectedValueTotals.missingCount === 1 ? "item has" : "items have"} no value and {selectedValueTotals.missingCount === 1 ? "is" : "are"} not included.
                            </Text>
                        )}
                    </ModalBody>
                    <ModalFooter borderTop="1px" borderColor={borderColor}>
                        <Button variant="ghost" mr={3} onClick={onSelectedTotalsModalClose}>
                            Close
                        </Button>
                        <Button
                            leftIcon={<Icon as={MdContentCopy} />}
                            colorScheme="green"
                            onClick={handleCopyClientViewSelectedTotals}
                        >
                            Copy table
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Dimensions View Modal */}
            <Modal isOpen={isDimensionsModalOpen} onClose={onDimensionsModalClose} size="2xl">
                <ModalOverlay bg="blackAlpha.600" backdropFilter="blur(4px)" />
                <ModalContent>
                    <ModalHeader
                        fontSize="xl"
                        fontWeight="bold"
                        pb={3}
                        borderBottom="1px"
                        borderColor={borderColor}
                    >
                        <HStack spacing={2}>
                            <Icon as={MdVisibility} color="blue.500" />
                            <Text>Dimensions Details</Text>
                            {selectedDimensions && selectedDimensions.length > 0 && (
                                <Badge colorScheme="blue" fontSize="sm" px={2} py={1} borderRadius="full">
                                    {selectedDimensions.length} {selectedDimensions.length === 1 ? 'Dimension' : 'Dimensions'}
                                </Badge>
                            )}
                        </HStack>
                    </ModalHeader>
                    <ModalCloseButton />
                    <ModalBody py={6}>
                        {selectedDimensions && selectedDimensions.length > 0 ? (
                            <VStack spacing={4} align="stretch">
                                {selectedDimensions.map((dim, index) => (
                                    <Box
                                        key={dim.id || index}
                                        p={4}
                                        border="1px"
                                        borderColor={borderColor}
                                        borderRadius="lg"
                                        bg={tableRowBgAlt}
                                        _hover={{
                                            borderColor: dimFocusBorder,
                                            boxShadow: "md",
                                            transform: "translateY(-2px)",
                                            transition: "all 0.2s"
                                        }}
                                    >
                                        <Flex justify="space-between" align="center" mb={3}>
                                            <HStack spacing={2}>
                                                <Badge colorScheme="blue" fontSize="sm" px={2} py={1}>
                                                    Dimension {index + 1}
                                                </Badge>
                                                {dim.id && (
                                                    <Badge colorScheme="gray" fontSize="xs" px={2} py={1}>
                                                        ID: {dim.id}
                                                    </Badge>
                                                )}
                                                {/* Calculation Method Badge */}
                                                <Badge
                                                    colorScheme={dim.calculation_method === "volume" ? "purple" : "blue"}
                                                    fontSize="xs"
                                                    px={2}
                                                    py={1}
                                                >
                                                    Method: {dim.calculation_method === "volume" ? "Volume" : "LWH"}
                                                </Badge>
                                            </HStack>
                                        </Flex>
                                        {/* Conditional display based on calculation_method */}
                                        {dim.calculation_method === "lwh" || !dim.calculation_method ? (
                                            <Grid templateColumns="repeat(3, 1fr)" gap={4} mb={3}>
                                                <Box>
                                                    <Text fontSize="xs" color={tableTextColorSecondary} mb={1}>
                                                        Length
                                                    </Text>
                                                    <Text fontSize="lg" fontWeight="semibold" color={textColor}>
                                                        {renderText(dim.length_cm)} <Text as="span" fontSize="sm" color={tableTextColorSecondary}>cm</Text>
                                                    </Text>
                                                </Box>
                                                <Box>
                                                    <Text fontSize="xs" color={tableTextColorSecondary} mb={1}>
                                                        Width
                                                    </Text>
                                                    <Text fontSize="lg" fontWeight="semibold" color={textColor}>
                                                        {renderText(dim.width_cm)} <Text as="span" fontSize="sm" color={tableTextColorSecondary}>cm</Text>
                                                    </Text>
                                                </Box>
                                                <Box>
                                                    <Text fontSize="xs" color={tableTextColorSecondary} mb={1}>
                                                        Height
                                                    </Text>
                                                    <Text fontSize="lg" fontWeight="semibold" color={textColor}>
                                                        {renderText(dim.height_cm)} <Text as="span" fontSize="sm" color={tableTextColorSecondary}>cm</Text>
                                                    </Text>
                                                </Box>
                                            </Grid>
                                        ) : (
                                            <Box mb={3}>
                                                <Text fontSize="xs" color={tableTextColorSecondary} mb={1}>
                                                    Volume Dimension
                                                </Text>
                                                <Text fontSize="lg" fontWeight="semibold" color={textColor}>
                                                    {renderText(dim.volume_dim) || "-"}
                                                </Text>
                                            </Box>
                                        )}
                                        <Divider my={3} />
                                        <Grid templateColumns="repeat(2, 1fr)" gap={4}>
                                            <Box>
                                                <Text fontSize="xs" color={tableTextColorSecondary} mb={1}>
                                                    Volume (CBM)
                                                </Text>
                                                <Text fontSize="md" fontWeight="semibold" color="blue.500">
                                                    {formatVolumeCbm(dim.volume_cbm ?? dim.volume_dim) || "-"}
                                                </Text>
                                            </Box>
                                            <Box>
                                                <Text fontSize="xs" color={tableTextColorSecondary} mb={1}>
                                                    CW Air Freight
                                                </Text>
                                                <Text fontSize="md" fontWeight="semibold" color="green.500">
                                                    {renderText(dim.cw_air_freight) || "-"}
                                                </Text>
                                            </Box>
                                            <Box>
                                                <Text fontSize="xs" color={tableTextColorSecondary} mb={1}>
                                                    CW Courier
                                                </Text>
                                                <Text fontSize="md" fontWeight="semibold" color="green.500">
                                                    {renderText(dim.cw_courier) || "-"}
                                                </Text>
                                            </Box>
                                            <Box>
                                                <Text fontSize="xs" color={tableTextColorSecondary} mb={1}>
                                                    CW Road
                                                </Text>
                                                <Text fontSize="md" fontWeight="semibold" color="green.500">
                                                    {renderText(dim.cw_road) || "-"}
                                                </Text>
                                            </Box>
                                            <Box>
                                                <Text fontSize="xs" color={tableTextColorSecondary} mb={1}>
                                                    CW LCL
                                                </Text>
                                                <Text fontSize="md" fontWeight="semibold" color="green.500">
                                                    {renderText(dim.cw_lcl) || "-"}
                                                </Text>
                                            </Box>
                                            <Box>
                                                <Text fontSize="xs" color={tableTextColorSecondary} mb={1}>
                                                    Actual weight (kg)
                                                </Text>
                                                <Text fontSize="md" fontWeight="semibold" color="orange.500">
                                                    {renderText(dim.weight_kg) || "-"}
                                                </Text>
                                            </Box>
                                        </Grid>
                                    </Box>
                                ))}
                                {/* Summary Section */}
                                {selectedDimensions.length > 1 && (
                                    <>
                                        <Divider />
                                        <Box
                                            p={4}
                                            bg={sortInfoBg}
                                            borderRadius="lg"
                                            border="1px"
                                            borderColor={sortInfoBorder}
                                        >
                                            <Text fontSize="sm" fontWeight="bold" color={dimSummaryTitleColor} mb={3}>
                                                Total Summary
                                            </Text>
                                            <Grid templateColumns="repeat(3, 1fr)" gap={4}>
                                                <Box>
                                                    <Text fontSize="xs" color={dimSummaryLabelColor} mb={1}>
                                                        Total Volume (CBM)
                                                    </Text>
                                                    <Text fontSize="lg" fontWeight="bold" color={dimSummaryTitleColor}>
                                                        {selectedDimensions.reduce((sum, dim) => sum + (parseFloat(dim.volume_cbm ?? dim.volume_dim) || 0), 0).toFixed(3)}
                                                    </Text>
                                                </Box>
                                                <Box>
                                                    <Text fontSize="xs" color={dimSummaryLabelColor} mb={1}>
                                                        Total CW Air Freight
                                                    </Text>
                                                    <Text fontSize="lg" fontWeight="bold" color={dimSummaryTitleColor}>
                                                        {selectedDimensions.reduce((sum, dim) => sum + (parseFloat(dim.cw_air_freight) || 0), 0).toFixed(1)}
                                                    </Text>
                                                </Box>
                                                <Box>
                                                    <Text fontSize="xs" color={dimSummaryLabelColor} mb={1}>
                                                        Total CW Courier
                                                    </Text>
                                                    <Text fontSize="lg" fontWeight="bold" color={dimSummaryTitleColor}>
                                                        {renderText(selectedDimensionTotals.courier) || "-"}
                                                    </Text>
                                                </Box>
                                                <Box>
                                                    <Text fontSize="xs" color={dimSummaryLabelColor} mb={1}>
                                                        Total CW Road
                                                    </Text>
                                                    <Text fontSize="lg" fontWeight="bold" color={dimSummaryTitleColor}>
                                                        {renderText(selectedDimensionTotals.road) || "-"}
                                                    </Text>
                                                </Box>
                                                <Box>
                                                    <Text fontSize="xs" color={dimSummaryLabelColor} mb={1}>
                                                        Total CW LCL
                                                    </Text>
                                                    <Text fontSize="lg" fontWeight="bold" color={dimSummaryTitleColor}>
                                                        {renderText(selectedDimensionTotals.lcl) || "-"}
                                                    </Text>
                                                </Box>
                                                <Box>
                                                    <Text fontSize="xs" color={dimSummaryLabelColor} mb={1}>
                                                        Total actual weight (kg)
                                                    </Text>
                                                    <Text fontSize="lg" fontWeight="bold" color={dimSummaryTitleColor}>
                                                        {selectedDimensions.reduce((sum, dim) => sum + (parseFloat(dim.weight_kg) || 0), 0).toFixed(2)}
                                                    </Text>
                                                </Box>
                                            </Grid>
                                        </Box>
                                    </>
                                )}
                            </VStack>
                        ) : (
                            <VStack spacing={4} py={8}>
                                <Icon as={MdVisibility} boxSize={12} color={modalMutedIconColor} />
                                <Text fontSize="lg" fontWeight="medium" color={tableTextColorSecondary}>
                                    No dimensions available
                                </Text>
                                <Text fontSize="sm" color={tableTextColorSecondary} textAlign="center">
                                    This stock item does not have any dimensions recorded.
                                </Text>
                            </VStack>
                        )}
                    </ModalBody>
                    <ModalFooter borderTop="1px" borderColor={borderColor}>
                        <Button onClick={onDimensionsModalClose} colorScheme="blue">
                            Close
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Date on Stock Range Filter Modal for Stock View / Edit */}
            <Modal isOpen={isCreateDateModalOpen} onClose={onCreateDateModalClose} size="sm">
                <ModalOverlay />
                <ModalContent>
                    <ModalHeader>Filter by Date on Stock</ModalHeader>
                    <ModalCloseButton />
                    <ModalBody>
                        <VStack spacing={4} align="stretch">
                            <Text fontSize="sm" color={tableTextColorSecondary}>
                                Choose a Date on Stock range (from – to). This shows items whose Date on Stock falls within that range.
                            </Text>
                            <HStack spacing={3}>
                                <Box flex="1">
                                    <Text fontSize="sm" mb={1}>Start date</Text>
                                    <DateField
                                        size="sm"
                                        value={createDateFrom}
                                        onChange={(e) => setCreateDateFrom(e.target.value)}
                                        bg={inputBg}
                                        color={inputText}
                                        borderColor={borderColor}
                                    />
                                </Box>
                                <Box flex="1">
                                    <Text fontSize="sm" mb={1}>End date</Text>
                                    <DateField
                                        size="sm"
                                        value={createDateTo}
                                        onChange={(e) => setCreateDateTo(e.target.value)}
                                        bg={inputBg}
                                        color={inputText}
                                        borderColor={borderColor}
                                    />
                                </Box>
                            </HStack>
                        </VStack>
                    </ModalBody>
                    <ModalFooter>
                        <HStack spacing={3}>
                            {(createDateFrom || createDateTo) && (
                                <Button
                                    variant="ghost"
                                    colorScheme="red"
                                    onClick={() => {
                                        setCreateDateFrom("");
                                        setCreateDateTo("");
                                        requestStockListRefresh();
                                        onCreateDateModalClose();
                                    }}
                                >
                                    Clear
                                </Button>
                            )}
                            <Button
                                onClick={() => {
                                    // Reset to first page and trigger API fetch with new date range
                                    setStockViewPage(1);
                                    setClientViewPage(1);
                                    setApiFetchTrigger((t) => t + 1);
                                    onCreateDateModalClose();
                                }}
                                colorScheme="blue"
                            >
                                Apply
                            </Button>
                        </HStack>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Days on Stock Range Filter Modal for Stock View / Edit */}
            <Modal isOpen={isDaysRangeModalOpen} onClose={onDaysRangeModalClose} size="sm">
                <ModalOverlay />
                <ModalContent>
                    <ModalHeader>Filter by Days on Stock</ModalHeader>
                    <ModalCloseButton />
                    <ModalBody>
                        <VStack spacing={4} align="stretch">
                            <Text fontSize="sm" color={tableTextColorSecondary}>
                                Choose a Days on Stock range (min – max). This shows items whose days on stock fall within that range.
                                Leaving max empty will search from the minimum upwards.
                            </Text>
                            <HStack spacing={3}>
                                <Box flex="1">
                                    <Text fontSize="sm" mb={1}>Min days</Text>
                                    <Input
                                        type="number"
                                        size="sm"
                                        value={daysRangeFrom}
                                        onChange={(e) => setDaysRangeFrom(e.target.value)}
                                        bg={inputBg}
                                        color={inputText}
                                        borderColor={borderColor}
                                    />
                                </Box>
                                <Box flex="1">
                                    <Text fontSize="sm" mb={1}>Max days</Text>
                                    <Input
                                        type="number"
                                        size="sm"
                                        value={daysRangeTo}
                                        onChange={(e) => setDaysRangeTo(e.target.value)}
                                        bg={inputBg}
                                        color={inputText}
                                        borderColor={borderColor}
                                    />
                                </Box>
                            </HStack>
                        </VStack>
                    </ModalBody>
                    <ModalFooter>
                        <HStack spacing={3}>
                            {(daysRangeFrom || daysRangeTo) && (
                                <Button
                                    variant="ghost"
                                    colorScheme="red"
                                    onClick={() => {
                                        setDaysRangeFrom("");
                                        setDaysRangeTo("");
                                        requestStockListRefresh();
                                        onDaysRangeModalClose();
                                    }}
                                >
                                    Clear
                                </Button>
                            )}
                            <Button
                                onClick={() => {
                                    // Reset to first page and trigger API fetch with new days range
                                    setStockViewPage(1);
                                    setClientViewPage(1);
                                    setApiFetchTrigger((t) => t + 1);
                                    onDaysRangeModalClose();
                                }}
                                colorScheme="blue"
                            >
                                Apply
                            </Button>
                        </HStack>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            <StockReportHistoryModal
                isOpen={!!stockReportHistoryContext}
                onClose={() => setStockReportHistoryContext(null)}
                entries={stockReportHistoryContext?.entries ?? []}
                rowIndex={0}
                stockItemId={stockReportHistoryContext?.stockItemId ?? null}
                showFileActions
                allowDelete={false}
                onPreviewAll={openGallery}
                onDownloadFile={handleDownloadFile}
            />

            {galleryModal}
            {mergePdfRequest && (
                <StockMergePdfModal
                    isOpen
                    onClose={() => setMergePdfRequest(null)}
                    ids={mergePdfRequest.ids}
                    preset={mergePdfRequest.preset}
                    title={mergePdfRequest.preset === "cipl" ? "CIPL PDF" : "Merge PDF"}
                />
            )}

            <Modal isOpen={isPdfPreviewOpen} onClose={handleClosePdfPreview} size="full" scrollBehavior="inside">
                <ModalOverlay />
                <ModalContent
                    m={0}
                    maxW="100vw"
                    h="100vh"
                    maxH="100vh"
                    borderRadius={0}
                    display="flex"
                    flexDirection="column"
                >
                    <ModalHeader flexShrink={0}>{pdfPreviewTitle || "Stocklist PDF"}</ModalHeader>
                    <ModalCloseButton />
                    <ModalBody p={0} flex="1" minH={0} overflow="hidden" display="flex" flexDirection="column">
                        {isPdfPreviewLoading ? (
                            <Flex align="center" justify="center" flex="1" minH={0}>
                                <Spinner size="lg" />
                            </Flex>
                        ) : pdfPreviewUrl ? (
                            <Box flex="1" minH={0} w="100%" display="flex">
                                <iframe
                                    ref={pdfPreviewIframeRef}
                                    title="Stocklist PDF preview"
                                    src={pdfPreviewUrl}
                                    style={{ border: "none", width: "100%", flex: 1, minHeight: 0 }}
                                />
                            </Box>
                        ) : (
                            <Flex align="center" justify="center" flex="1" minH={0}>
                                <Text color="gray.500">No preview available.</Text>
                            </Flex>
                        )}
                    </ModalBody>
                    <ModalFooter gap={2} flexWrap="wrap" flexShrink={0}>
                        <Button
                            leftIcon={<Icon as={MdPrint} />}
                            onClick={handlePrintFromPdfPreview}
                            isDisabled={!pdfPreviewUrl || isPdfPreviewLoading}
                        >
                            Print
                        </Button>
                        <Button
                            colorScheme="blue"
                            leftIcon={<Icon as={MdPictureAsPdf} />}
                            onClick={handleDownloadFromPdfPreview}
                            isDisabled={!pdfPreviewUrl || isPdfPreviewLoading}
                        >
                            Download
                        </Button>
                        <Button variant="ghost" onClick={handleClosePdfPreview}>
                            Close
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

        </Box>
    );
}


