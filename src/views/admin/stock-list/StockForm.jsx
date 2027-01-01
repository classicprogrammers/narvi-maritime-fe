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
    MdChevronLeft,
    MdSave,
    MdAdd,
    MdContentCopy,
    MdDelete,
    MdAttachFile,
    MdClose as MdRemove,
    MdPictureAsPdf,
    MdVisibility,
} from "react-icons/md";
import { useSaveWithDraft } from "../../../hooks/useSaveWithDraft";
import { useResumeDraft } from "../../../hooks/useResumeDraft";
import { makeDraftId } from "../../../utils/drafts";
import {
    buildStockDraftLabel,
    buildStockFormState,
    isStockActionFailure,
    isStockSaveFailure,
    resolveStockRowDraftSource,
    withActionErrorMessage,
} from "../../../utils/stockDraft";
import { createStockItemApi } from "../../../api/stock";
import { normalizeStockStatusKey } from "../../../constants/stockStatus";
import { isStockT1Marked, STOCK_T1_HEADING, STOCK_T1_MARK, STOCK_BRAND_ISSUE_HEADING } from "../../../constants/stockT1";
import vesselsAPI from "../../../api/vessels";
import { useStock } from "../../../redux/hooks/useStock";
import { useUser } from "../../../redux/hooks/useUser";
import { useMasterData } from "../../../hooks/useMasterData";
import { getCached, MASTER_KEYS } from "../../../utils/masterDataCache";
import SearchableSelect from "../../../components/forms/SearchableSelect";
import DocumentTypeSelect from "../../../components/forms/DocumentTypeSelect";
import { setAttachmentDocumentType } from "../../../api/attachments";
import { DEFAULT_DOCUMENT_TYPE, withFileDocumentType } from "../../../utils/documentTypes";
import StockOriginCountrySelect from "../../../components/forms/StockOriginCountrySelect";
import StockIdNameSearchableSelect from "../../../components/forms/StockIdNameSearchableSelect";
import StockValueInput from "../../../components/forms/StockValueInput";
import useStockDestinationOptions from "../../../hooks/useStockDestinationOptions";
import useStockHubOptions from "../../../hooks/useStockHubOptions";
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
import { buildStockCreateLinePayload, normalizeCancelTextForForm, normalizeCancelTextForSave } from "../../../utils/stockCreatePayload";
import StockWarehousesModal, { warehousesToText, assignWarehouseToRows } from "../../../components/stock-list/StockWarehousesModal";
import { pickStockUpdateChangedFields, buildStockUpdateDimensionsOps, resolveDimensionsBaseline, buildStockUpdateWarehousesOps, resolveWarehousesBaseline, normalizeWarehousesFromStock, getServerWarehouses, filterNewPendingAttachments, filterNewAttachmentDeletes } from "../../../utils/stockUpdatePayload";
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
import { useStockAttachmentsGallery } from "../../../hooks/useStockAttachmentsGallery";
import { calculateVolumeCbmFromLwhCm, formatRowTotalVolumeCbm } from "../../../utils/stockVolume";
import StockReportHistoryModal from "../../../components/stock-list/StockReportHistoryModal";
import { isStockOriginHubFormField, normalizeStockOriginHubText } from "../../../utils/stockOriginHubText";
import { describeMissingClientVessel, isBlankStockRelation } from "../../../utils/stockClientVessel";
import EditModeNotice, { useEditModeColors } from "../../../components/forms/EditModeNotice";

export default function StockForm() {
    const history = useHistory();
    const location = useLocation();
    const { id } = useParams();
    const searchParams = new URLSearchParams(location.search);
    const bulkIds = searchParams.get('ids');
    const isBulkEdit = !!bulkIds;
    const isEditing = !!id || isBulkEdit;
    const toast = useToast();
    const { user } = useUser();
    const { updateStockItem, getStockList, updateLoading, stockList } = useStock();
    const { clients, vessels, suppliers, pics, currencies, refreshClients, refreshVessels } = useMasterData();
    const {
        destinationOptions,
        originTextOptions,
        isLoading: isLoadingLocationOptions,
        setQOriginText,
        setQDestination,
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
    const [isLoading, setIsLoading] = useState(isEditing);
    const [showClientVesselErrors, setShowClientVesselErrors] = useState(false);
    const [vesselOptionsByClientId, setVesselOptionsByClientId] = useState({});
    const [isLoadingVesselByClient, setIsLoadingVesselByClient] = useState({});
    const [selectedItems, setSelectedItems] = useState([]);
    const { saveWithDraft } = useSaveWithDraft();
    const draftSessionKeyRef = useRef(makeDraftId());
    const [currentItemIndex, setCurrentItemIndex] = useState(0);
    const hasFetchedCurrenciesRef = React.useRef(false);

    const textColor = useColorModeValue("gray.700", "white");
    const inputBg = useColorModeValue("gray.100", "gray.800");
    const brandHeadBg = useColorModeValue("gray.600", "gray.700");
    const brandHeadBorder = useColorModeValue("gray.500", "gray.600");
    const brandCellBorder = useColorModeValue("gray.200", "gray.600");
    const disabledFieldBg = useColorModeValue("gray.200", "gray.700");
    const inputText = useColorModeValue("gray.700", "gray.100");
    const borderColor = useColorModeValue("gray.200", "gray.700");
    const cardBg = useColorModeValue("white", "navy.800");
    const { editModeBg, editModeBorderColor } = useEditModeColors();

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
        // Allow multiple PO numbers via multi-line text (one per line)
        poNumber: "",
        reqNo: "",
        warehouseId: "",
        warehouses: [],
        shippingDoc: "",
        items: "",
        weightKgs: "",
        // Dimensions array structure
        dimensions: [{
            id: null,
            calculation_method: "lwh", // "lwh" or "volume"
            length_cm: "",
            width_cm: "",
            height_cm: "",
            volume_dim: "",
            volume_cbm: 0.0,
            cw_air_freight: 0.0,
        }],
        // Allow multiple LWH entries via multi-line text (one per line)
        lwhText: "",
        t1: "",
        brandIssue: "",
        details: "",
        warning: "",
        value: "",
        currency: "",
        origin_text: "",
        narviStockViaHub1: null,
        narviStockViaHub1Name: "",
        narviStockViaHub2: null,
        narviStockViaHub2Name: "",
        narviStockApDestination: null,
        narviStockApDestinationName: "",
        expReadyInStock: "", // Date field
        remarks: "",
        blank: "",
        clientAccess: true,
        cancelText: "",
        // Internal fields for API payload (auto-filled or calculated)
        vesselDestination: "", // Auto-filled from vessel
        vesselEta: "", // Auto-filled from vessel
        destination: "",
        destinationId: null,
        destinationSelect: "",
        apDestination: "", // legacy display fallback
        apDestinationId: null,
        apDestinationSelect: "",
        itemId: "",
        item: "",
        volumeCbm: "",
        attachments: [], // Array of { filename, mimetype, datas } for new uploads
        attachmentsToDelete: [], // Array of attachment IDs to delete (for updates)
        existingAttachments: [], // Array of existing attachments from API { id, filename, mimetype }
        stockStatusChangedBy: "",
        stockStatusPreviousForPayload: "",
    });

    // Form state - array of rows
    const [formRows, setFormRows] = useState([getEmptyRow()]);
    // Type given to the files picked next in each row (a file's type can still be changed in its own row)
    const [uploadTypes, setUploadTypes] = useState({});
    const formRowsRef = useRef(formRows);
    const getPayloadRef = useRef(() => ({}));
    const [stockReportPdfLoadingRowIndex, setStockReportPdfLoadingRowIndex] = useState(null);
    const [stockReportHistoryRowIndex, setStockReportHistoryRowIndex] = useState(null);
    const { openGallery, galleryModal } = useStockAttachmentsGallery();
    const [stockReportPreview, setStockReportPreview] = useState(null);
    const [stockReportPhase, setStockReportPhase] = useState("");
    const stockReportSnapshotRef = useRef(null);
    const {
        isOpen: isCancelReasonModalOpen,
        onOpen: onCancelReasonModalOpen,
        onClose: onCancelReasonModalClose,
    } = useDisclosure();
    const { isOpen: isWarehousesModalOpen, onOpen: onWarehousesModalOpen, onClose: onWarehousesModalClose } = useDisclosure();
    const [warehouseModalRowIndex, setWarehouseModalRowIndex] = useState(0);
    const [cancelReasonModal, setCancelReasonModal] = useState({
        rowIndex: null,
        previousStatus: "",
        text: "",
    });

    useEffect(() => {
        formRowsRef.current = formRows;
    }, [formRows]);

    const stockReportPdfHelpers = useMemo(
        () =>
            createStockPdfRowHelpers({
                clients,
                vessels,
                suppliers,
                pics,
                currencies,
                shippingOrders: [],
            }),
        [clients, vessels, suppliers, pics, currencies]
    );

    const statusChangeActorName = useMemo(
        () =>
            (user?.name && String(user.name).trim()) ||
            (user?.email && String(user.email).trim()) ||
            "",
        [user?.name, user?.email]
    );

    const getVesselOptionsForClient = useCallback(
        (clientId) => {
            const normalizedClientId = clientId == null || clientId === "" ? "" : String(clientId);
            if (!normalizedClientId) return vessels;
            const cachedClientVessels = vesselOptionsByClientId[normalizedClientId];
            if (Array.isArray(cachedClientVessels)) return cachedClientVessels;
            return vessels.filter((vessel) => String(vessel.client_id ?? vessel.client ?? "") === normalizedClientId);
        },
        [vesselOptionsByClientId, vessels]
    );

    const fetchVesselsForClient = useCallback(
        async (clientId) => {
            const normalizedClientId = clientId == null || clientId === "" ? "" : String(clientId);
            if (!normalizedClientId) return;
            if (Array.isArray(vesselOptionsByClientId[normalizedClientId])) return;
            try {
                setIsLoadingVesselByClient((prev) => ({ ...prev, [normalizedClientId]: true }));
                const response = await vesselsAPI.getVessels({ client_id: normalizedClientId, page_size: 200 });
                const clientVessels = Array.isArray(response?.vessels) ? response.vessels : [];
                setVesselOptionsByClientId((prev) => ({ ...prev, [normalizedClientId]: clientVessels }));
            } catch (error) {
                console.error("Failed to fetch vessels for client", normalizedClientId, error);
                setVesselOptionsByClientId((prev) => ({ ...prev, [normalizedClientId]: [] }));
            } finally {
                setIsLoadingVesselByClient((prev) => ({ ...prev, [normalizedClientId]: false }));
            }
        },
        [vesselOptionsByClientId]
    );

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
                    const rows = items.map((item) => {
                        const rowData = loadFormDataFromStock(item, true);
                        return rowData;
                    });
                    setFormRows(rows.length > 0 ? rows : [getEmptyRow()]);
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
        bulkIds,
        history,
        toast,
        ensureStockData,
    ]);

    // Resume from Drafts: overlay the draft rows after the form's own fetch (re-applied if the fetch re-runs)
    const { draft: resumedDraft } = useResumeDraft(["stockLegacyForm"], { ready: !isLoading });
    useEffect(() => {
        if (!resumedDraft) return;
        const draftRows = resumedDraft.formState?.formRows;
        if (!Array.isArray(draftRows) || draftRows.length === 0) return;
        const nextRows = draftRows.map((row) => ({ ...getEmptyRow(), ...row }));
        formRowsRef.current = nextRows;
        setFormRows(nextRows);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [resumedDraft]);

    // One draft per saved row, so a later success for another row never removes a failed row's draft
    const saveRowWithDraft = (row, mode, call, isFailure, requests) =>
        saveWithDraft({
            module: "stockLegacyForm",
            mode,
            recordId: mode === "update" ? row.stockId : undefined,
            sessionKey: `${draftSessionKeyRef.current}-${row.id}`,
            label: buildStockDraftLabel([row]),
            formState: buildStockFormState({ rows: [row] }),
            requests,
            call,
            isFailure,
            ...resolveStockRowDraftSource(resumedDraft, mode, row),
        });

    // Currencies and PICs come from cache (useMasterData). Ensure clients/vessels cache on mount.
    useEffect(() => {
        if (hasFetchedCurrenciesRef.current) return;
        hasFetchedCurrenciesRef.current = true;
        refreshClients();
        refreshVessels();
    }, [refreshClients, refreshVessels]);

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
    const hasSyncedSupplierRef = React.useRef(false);

    useEffect(() => {
        const uniqueClientIds = [...new Set(formRows.map((row) => row.client).filter(Boolean).map((clientId) => String(clientId)))];
        uniqueClientIds.forEach((clientId) => {
            fetchVesselsForClient(clientId);
        });
    }, [formRows, fetchVesselsForClient]);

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
                const fallbackMatch = clientsList.find((client) => String(client.name)?.toLowerCase() === normalizedValue.toLowerCase());
                if (fallbackMatch) return { ...row, client: String(fallbackMatch.id) };
                return row;
            })
        );
    }, [formRows]);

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
                if (exactMatch) {
                    const updatedRow = { ...row, vessel: String(exactMatch.id) };
                    const vesselDestId = exactMatch.destination_id || exactMatch.destination;
                    if (vesselDestId) {
                        const destId = String(vesselDestId);
                        updatedRow.destination = destId;
                        updatedRow.vesselDestination = destId;
                        updatedRow.apDestination = destId;
                    }
                    if (exactMatch.eta || exactMatch.eta_date) {
                        const etaDate = exactMatch.eta_date || exactMatch.eta;
                        updatedRow.vesselEta = etaDate instanceof Date ? etaDate.toISOString().split('T')[0] : (typeof etaDate === 'string' ? etaDate.split(' ')[0] : "");
                    }
                    return updatedRow;
                }
                const fallbackMatch = vesselsList.find((vessel) => String(vessel.name)?.toLowerCase() === normalizedValue.toLowerCase());
                if (fallbackMatch) {
                    const updatedRow = { ...row, vessel: String(fallbackMatch.id) };
                    const vesselDestId = fallbackMatch.destination_id || fallbackMatch.destination;
                    if (vesselDestId) {
                        const destId = String(vesselDestId);
                        updatedRow.destination = destId;
                        updatedRow.vesselDestination = destId;
                        updatedRow.apDestination = destId;
                    }
                    if (fallbackMatch.eta || fallbackMatch.eta_date) {
                        const etaDate = fallbackMatch.eta_date || fallbackMatch.eta;
                        updatedRow.vesselEta = etaDate instanceof Date ? etaDate.toISOString().split('T')[0] : (typeof etaDate === 'string' ? etaDate.split(' ')[0] : "");
                    }
                    return updatedRow;
                }
                return row;
            })
        );
    }, [formRows]);

    // Normalize supplier IDs when clients are loaded (run once after clients sync)
    useEffect(() => {
        if (!formRows.length || !hasSyncedClientsRef.current) return;
        const clientsList = getCached(MASTER_KEYS.CLIENTS) ?? [];
        if (!clientsList.length) return;
        if (hasSyncedSupplierRef.current) return;
        hasSyncedSupplierRef.current = true;
        setFormRows((prevRows) =>
            prevRows.map((row) => {
                if (!row.supplier || row.supplier === "" || row.supplier === false) return row;
                const normalizedValue = String(row.supplier);
                const exactMatch = clientsList.find((client) => String(client.id) === normalizedValue);
                if (exactMatch) return { ...row, supplier: String(exactMatch.id) };
                const fallbackMatch = clientsList.find((client) => String(client.name)?.toLowerCase() === normalizedValue.toLowerCase());
                if (fallbackMatch) return { ...row, supplier: String(fallbackMatch.id) };
                return row;
            })
        );
    }, [formRows]);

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

        // Helper to get field value, treating false as empty
        const getFieldValue = (value, fallback = "") => {
            if (value === null || value === undefined || value === false) return fallback;
            return value || fallback;
        };

        const rowData = {
            id: stock.id || Date.now() + Math.random(),
            stockId: stock.id || null, // Store the original stock ID for updates
            stockItemId: getFieldValue(stock.stock_item_id),
            client: normalizeId(stock.client_id) || normalizeId(stock.client) || "",
            vessel: normalizeId(stock.vessel_id) || normalizeId(stock.vessel) || "",
            pic: normalizeId(stock.pic_new) || normalizeId(stock.pic_id) || normalizeId(stock.pic) || null,
            stockStatus: normalizeStockStatusKey(getFieldValue(stock.stock_status)),
            supplier: normalizeId(stock.supplier_id) || normalizeId(stock.supplier) || "",
            poNumber: getFieldValue(stock.po_text),
            reqNo: getFieldValue(stock.req_no),
            warehouses: normalizeWarehousesFromStock(stock),
            warehouseId: warehousesToText(normalizeWarehousesFromStock(stock)),
            shippingDoc: getFieldValue(stock.shipping_doc),
            items: getFieldValue(stock.items) || getFieldValue(stock.item_desc),
            weightKgs: getFieldValue(stock.weight_kg ?? stock.weight_kgs, ""),
            // Load dimensions from API or create default
            dimensions: Array.isArray(stock.dimensions) && stock.dimensions.length > 0
                ? stock.dimensions.map(dim => ({
                    id: dim.id || null,
                    calculation_method: dim.calculation_method || "lwh",
                    length_cm: dim.length_cm || "",
                    width_cm: dim.width_cm || "",
                    height_cm: dim.height_cm || "",
                    volume_dim: dim.volume_dim || "",
                    volume_cbm: dim.volume_cbm || 0.0,
                    cw_air_freight: dim.cw_air_freight || 0.0,
                }))
                : [{
                    id: null,
                    calculation_method: (stock.length_cm || stock.width_cm || stock.height_cm) ? "lwh" : "volume",
                    length_cm: getFieldValue(stock.length_cm, ""),
                    width_cm: getFieldValue(stock.width_cm, ""),
                    height_cm: getFieldValue(stock.height_cm, ""),
                    volume_dim: getFieldValue(
                        stock.volume_no_dim ?? stock.volume_dim ?? stock.volume_cbm,
                        ""
                    ),
                    volume_cbm: getFieldValue(stock.volume_cbm, 0.0),
                    cw_air_freight: 0.0,
                }],
            lwhText: getFieldValue(stock.lwh_text),
            t1: isStockT1Marked(getFieldValue(stock.t_1)) ? "x" : "",
            brandIssue: isStockT1Marked(getFieldValue(stock.brand_issue)) ? "x" : "",
            details: getFieldValue(stock.details) || getFieldValue(stock.item_desc),
            warning: getFieldValue(stock.warning),
            value: normalizeStockValueForForm(getFieldValue(stock.value, "")),
            currency: normalizeId(stock.currency_id) || normalizeId(stock.currency) || "",
            origin_text: (() => {
                if (stock.origin_text && typeof stock.origin_text === 'string' && !/^\d+$/.test(stock.origin_text)) {
                    return normalizeStockOriginHubText(stock.origin_text);
                }
                const fromName = getStockLocationOptionName(stock.origin_text);
                if (fromName) return normalizeStockOriginHubText(fromName);
                const oid = resolveStockLocationOptionId(stock.origin_text);
                if (oid != null) {
                    const match = originTextOptions.find((o) => String(o.id) === String(oid));
                    if (match) return normalizeStockOriginHubText(match.name || "");
                }
                return "";
            })(),
            narviStockViaHub1: resolveStockLocationOptionId(stock.narvi_stock_via_hub1),
            narviStockViaHub1Name: getStockLocationOptionName(stock.narvi_stock_via_hub1),
            attachments: [], // New uploads will be added here
            attachmentsToDelete: [], // IDs of attachments to delete
            existingAttachments: Array.isArray(stock.attachments) ? stock.attachments : [], // Existing attachments from API
            stockStatusChangedBy: "",
            stockStatusPreviousForPayload: "",
            narviStockViaHub2: resolveStockLocationOptionId(stock.narvi_stock_via_hub2),
            narviStockViaHub2Name: getStockLocationOptionName(stock.narvi_stock_via_hub2),
            expReadyInStock: getFieldValue(stock.exp_ready_in_stock) || "",
            remarks: getFieldValue(stock.remarks),
            blank: getFieldValue(stock.blank, ""),
            clientAccess: Boolean(stock.client_access),
            cancelText: normalizeCancelTextForForm(stock.cancel_text),
            // Internal fields for API payload (auto-filled or from data)
            vesselDestination: normalizeId(stock.vessel_destination) || "",
            vesselEta: getFieldValue(stock.vessel_eta),
            destination: getStockLocationOptionName(stock.narvi_stock_destination),
            destinationId: resolveStockLocationOptionId(stock.narvi_stock_destination),
            destinationSelect: getStockLocationOptionName(stock.narvi_stock_destination),
            destinationName: getStockLocationOptionName(stock.narvi_stock_destination),
            narviStockApDestination: resolveStockLocationOptionId(stock.narvi_stock_ap_destination),
            narviStockApDestinationName: getStockLocationOptionName(stock.narvi_stock_ap_destination),
            itemId: normalizeId(stock.item_id) || "",
            item: stock.item || stock.items || stock.item_id || stock.stock_items_quantity || "",
            volumeCbm: getFieldValue(stock.volume_cbm, ""),
        };

        if (returnData) {
            return rowData;
        }
        setFormRows([rowData]);
    };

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
            fetchVesselsForClient(value);
        }
        setFormRows(prev => {
            const newRows = [...prev];
            const oldStatus = prev[rowIndex]?.stockStatus ?? "";
            const previousClient = prev[rowIndex]?.client == null ? "" : String(prev[rowIndex].client);
            let processedValue = value;
            if (isStockOriginHubFormField(field)) {
                processedValue = normalizeStockOriginHubText(value);
            }
            const updatedRow = {
                ...newRows[rowIndex],
                [field]: processedValue,
                stockReportLocked: false,
            };

            if (field === "client") {
                const nextClient = value == null ? "" : String(value);
                if (previousClient !== nextClient) {
                    updatedRow.vessel = "";
                    updatedRow.destination = "";
                    updatedRow.vesselDestination = "";
                    updatedRow.vesselEta = "";
                    updatedRow.apDestination = "";
                }
            }

            // Auto-fill vessel-related fields when vessel is selected
            if (field === "vessel" && value) {
                const selectedVessel =
                    getVesselOptionsForClient(updatedRow.client).find((v) => String(v.id) === String(value)) ||
                    vessels.find((v) => String(v.id) === String(value));
                if (selectedVessel) {
                    // Auto-fill destination and vessel_destination from vessel
                    const vesselDestinationId = selectedVessel.destination_id || selectedVessel.destination;
                    if (vesselDestinationId) {
                        const destId = String(vesselDestinationId);
                        updatedRow.destination = destId; // For destination field
                        updatedRow.vesselDestination = destId; // For vessel_destination field
                        updatedRow.apDestination = destId; // For ap_destination field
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

            // Calculate volume_cbm from dimensions if available - with strict method conditions
            if (field === "dimensions" && updatedRow.dimensions && updatedRow.dimensions[0]) {
                const dim = updatedRow.dimensions[0];
                const method = dim.calculation_method || "lwh";

                if (method === "lwh") {
                    // Only calculate from LWH if method is lwh
                    const length = toNumber(dim.length_cm || 0);
                    const width = toNumber(dim.width_cm || 0);
                    const height = toNumber(dim.height_cm || 0);
                    if (length > 0 && width > 0 && height > 0) {
                        const calculatedCbm = calculateVolumeCbmFromLwhCm(length, width, height);
                        updatedRow.dimensions[0].volume_cbm = calculatedCbm;
                        updatedRow.volumeCbm = calculatedCbm;
                    } else {
                        // Reset to 0 if any dimension is missing
                        updatedRow.dimensions[0].volume_cbm = 0.0;
                        updatedRow.volumeCbm = 0.0;
                    }
                } else if (method === "volume") {
                    // Only use volume_dim if method is volume
                    if (dim.volume_dim) {
                        const volumeValue = Number(Number(toNumber(dim.volume_dim)).toFixed(3)) || 0;
                        updatedRow.dimensions[0].volume_cbm = volumeValue;
                        updatedRow.volumeCbm = volumeValue;
                    } else {
                        updatedRow.dimensions[0].volume_cbm = 0.0;
                        updatedRow.volumeCbm = 0.0;
                    }
                }
            }

            if (field === "stockStatus") {
                const newStatus = value ?? "";
                if (String(oldStatus) !== String(newStatus) && String(newStatus).trim() !== "") {
                    updatedRow.stockStatusChangedBy = statusChangeActorName;
                    updatedRow.stockStatusPreviousForPayload = oldStatus;
                }
            }

            newRows[rowIndex] = updatedRow;
            return newRows;
        });
    };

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
            newRows[rowIndex] = updatedRow;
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
        handleInputChange(rowIndex, "stockStatus", nextStatus);
    };

    // Add new row
    const handleAddRow = () => {
        setFormRows(prev => [...prev, getEmptyRow()]);
    };

    // Copy/Repeat row
    const handleCopyRow = (rowIndex) => {
        setFormRows(prev => {
            const rowToCopy = prev[rowIndex];
            const newRow = {
                ...rowToCopy,
                id: Date.now() + Math.random(), // New unique ID
                stockReportLocked: false,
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

    const removeSOPrefix = (value) => {
        if (!value || value === "" || value === "-") return "";
        const str = String(value).trim();
        if (str.startsWith("SO-")) return str.substring(3);
        return str;
    };

    const removeSIPrefix = (value) => {
        if (!value || value === "" || value === "-") return "";
        const str = String(value).trim();
        if (str.startsWith("SI-")) return str.substring(3);
        return str;
    };

    const removeDIPrefix = (value) => {
        if (!value || value === "" || value === "-") return "";
        const str = String(value).trim();
        if (str.startsWith("DI-")) return str.substring(3);
        return str;
    };

    const removeSICombinedPrefix = (value) => {
        if (!value || value === "" || value === "-") return "";
        const str = String(value).trim();
        if (str.startsWith("SIC-")) return str.substring(4);
        if (str.startsWith("SI-C-")) return str.substring(5);
        if (str.startsWith("SI-")) return str.substring(3);
        return str;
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
            normalizeStockStatusKey,
            removeSOPrefix,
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

        // Update payload — create uses buildStockCreateLinePayload
        const payload = {
            stock_status: normalizeStockStatusKey(rowData.stockStatus) || "",
            stock_status_changed_by: rowData.stockStatusChangedBy || "",
            stock_status_previous: rowData.stockStatusPreviousForPayload ?? "",
            client_id: toClearableRelationId(rowData.client),
            supplier_id: toClearableRelationId(rowData.supplier),
            vessel_id: toClearableRelationId(rowData.vessel),
            // Send raw text plus parsed array of PO numbers (one per line)
            // PO numbers: raw text + array of lines
            po_text: rowData.poNumber || "",
            req_no: rowData.reqNo || "",
            pic_new: toClearableRelationId(rowData.pic),
            item_id: toClearableRelationId(rowData.itemId),
            item: rowData.item !== "" && rowData.item !== null && rowData.item !== undefined ? toNumber(rowData.item) || 0 : 0,
            currency_id: toClearableRelationId(rowData.currency),
            origin_text: normalizeStockOriginHubText(rowData.origin_text),
            narvi_stock_via_hub1: toStockLocationPayloadId(rowData.narviStockViaHub1),
            narvi_stock_via_hub2: toStockLocationPayloadId(rowData.narviStockViaHub2),
            ...buildNarviApDestinationSaveFields(rowData.narviStockApDestination),
            attachments: [], // filled below — only new pending files vs baseline
            attachment_to_delete: [], // filled below
            client_access: Boolean(rowData.clientAccess),
            warning: rowData.warning || "",
            t_1: rowData.t1 || "",
            brand_issue: rowData.brandIssue || "",
            remarks: rowData.remarks || "",
            cancel_text: normalizeCancelTextForSave(rowData.cancelText),
            weight_kg: toNumber(rowData.weightKgs) || 0,
            // Dimensions filled below with create/update/delete ops
            dimensions: undefined,
            // Legacy fields for backward compatibility (use first dimension if available)
            width_cm: rowData.dimensions?.[0]?.calculation_method === "lwh" ? (toNumber(rowData.dimensions[0].width_cm) || 0) : 0,
            length_cm: rowData.dimensions?.[0]?.calculation_method === "lwh" ? (toNumber(rowData.dimensions[0].length_cm) || 0) : 0,
            height_cm: rowData.dimensions?.[0]?.calculation_method === "lwh" ? (toNumber(rowData.dimensions[0].height_cm) || 0) : 0,
            volume_dim: rowData.dimensions?.[0]?.calculation_method === "volume" ? (toNumber(rowData.dimensions[0].volume_dim) || 0) : 0,
            // volume_cbm calculated by backend from dimensions
            // Send raw text plus parsed array of LWH entries (one per line)
            // LWH text: raw text + array of lines
            lwh_text: rowData.lwhText || "",
            cw_freight: 0,
            value: normalizeStockValueForSave(rowData.value),
            sl_create_datetime: new Date().toISOString().replace('T', ' ').slice(0, 19),
            extra: "",
            ...buildNarviDestinationSaveFields(rowData.destinationId),
            warehouses: undefined, // filled below with create/update/delete ops
            shipping_doc: rowData.shippingDoc || "",
            export_doc: "",
            exp_ready_in_stock: toClearableDateValue(rowData.expReadyInStock),
            shipped_date: false,
            delivered_date: false,
            details: rowData.details || "",
            vessel_destination: rowData.vesselDestination ? String(rowData.vesselDestination) : "",
            vessel_eta: toClearableDateValue(rowData.vesselEta),
        };

        // Also send parsed arrays so backend can use them as needed
        payload.po_text_array = poArray;
        payload.req_no_array = reqArray;
        payload.lwh_text_array = lwhArray;

        // Only include stock_item_id if it exists (for updates)
        if (rowData.stockItemId) {
            payload.stock_item_id = rowData.stockItemId;
        }

        // Include stock_id for update operations (never send id)
        if (includeStockId && rowData.stockId) {
            payload.stock_id = rowData.stockId;
        }

        const originalStock =
            selectedItems.find((s) => String(s.id) === String(rowData.stockId)) ||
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
            delete payload.dimensions;
            delete payload.warehouses;
            delete payload.sl_create_datetime;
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
            item: baselineRow.item !== "" && baselineRow.item !== null && baselineRow.item !== undefined
                ? toNumber(baselineRow.item) || 0
                : 0,
            currency_id: toClearableRelationId(baselineRow.currency),
            origin_text: normalizeStockOriginHubText(baselineRow.origin_text),
            narvi_stock_via_hub1: toStockLocationPayloadId(baselineRow.narviStockViaHub1),
            narvi_stock_via_hub2: toStockLocationPayloadId(baselineRow.narviStockViaHub2),
            ...buildNarviApDestinationSaveFields(baselineRow.narviStockApDestination),
            // Candidate already filtered to new pending only — empty baseline means "send if any"
            attachments: [],
            attachment_to_delete: [],
            client_access: Boolean(baselineRow.clientAccess),
            warning: baselineRow.warning || "",
            t_1: baselineRow.t1 || "",
            brand_issue: baselineRow.brandIssue || "",
            remarks: baselineRow.remarks || "",
            cancel_text: normalizeCancelTextForSave(baselineRow.cancelText),
            weight_kg: toNumber(baselineRow.weightKgs) || 0,
            dimensions: undefined,
            width_cm: baselineRow.dimensions?.[0]?.calculation_method === "lwh"
                ? (toNumber(baselineRow.dimensions[0].width_cm) || 0)
                : 0,
            length_cm: baselineRow.dimensions?.[0]?.calculation_method === "lwh"
                ? (toNumber(baselineRow.dimensions[0].length_cm) || 0)
                : 0,
            height_cm: baselineRow.dimensions?.[0]?.calculation_method === "lwh"
                ? (toNumber(baselineRow.dimensions[0].height_cm) || 0)
                : 0,
            volume_dim: baselineRow.dimensions?.[0]?.calculation_method === "volume"
                ? (toNumber(baselineRow.dimensions[0].volume_dim) || 0)
                : 0,
            lwh_text: baselineRow.lwhText || "",
            cw_freight: 0,
            value: normalizeStockValueForSave(baselineRow.value),
            extra: "",
            ...buildNarviDestinationSaveFields(baselineRow.destinationId),
            warehouses: undefined,
            shipping_doc: baselineRow.shippingDoc || "",
            export_doc: "",
            exp_ready_in_stock: toClearableDateValue(baselineRow.expReadyInStock),
            shipped_date: false,
            delivered_date: false,
            details: baselineRow.details || "",
            vessel_destination: baselineRow.vesselDestination ? String(baselineRow.vesselDestination) : "",
            vessel_eta: toClearableDateValue(baselineRow.vesselEta),
            po_text_array: splitLines(baselineRow.poNumber),
            req_no_array: splitLines(baselineRow.reqNo),
            lwh_text_array: splitLines(baselineRow.lwhText),
        };

        if (baselineRow.stockItemId) {
            baselinePayload.stock_item_id = baselineRow.stockItemId;
        }

        // Ignore always-now timestamp so it doesn't force a fake change
        delete payload.sl_create_datetime;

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
            saveRowBeforePdf: saveRowBeforeStockReportPdf,
        }),
        [stockReportPdfHelpers, statusChangeActorName, toast, saveRowBeforeStockReportPdf]
    );

    const openStockReportPreview = (rowIndex) => {
        const row = formRowsRef.current?.[rowIndex] ?? formRows[rowIndex];
        if (!row || row.stockReportLocked) return;
        stockReportSnapshotRef.current = cloneStockFormRow(row);
        setStockReportPreview({ rowIndex });
    };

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
                history.push("/admin/stock-list/stocks");
            }
        }
    };

    const handleSaveStockItem = async () => {
        try {
            const missingClientVessel = describeMissingClientVessel(formRows);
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

            if (isBulkEdit && selectedItems.length > 0) {
                // Bulk update - update each row separately with its own data
                let successCount = 0;
                let errorCount = 0;

                if (formRows.length === 0) {
                    throw new Error('No data to save');
                }

                // Update each row with its own stock_id
                for (const row of formRows) {
                    if (!row.stockId) {
                        console.warn('Row missing stockId, skipping:', row);
                        errorCount++;
                        continue;
                    }

                    try {
                        const payload = getPayload(row, true); // Include stock_id
                        const result = await saveRowWithDraft(
                            row,
                            "update",
                            async () => withActionErrorMessage(await updateStockItem(row.stockId, payload, {})),
                            isStockActionFailure,
                            [{ api: "updateStockItemApi", args: [row.stockId, payload] }]
                        );
                        if (result && result.success) {
                            successCount++;
                        } else {
                            errorCount++;
                            console.error(`Failed to update item ${row.stockId}:`, result?.error);
                        }
                    } catch (err) {
                        errorCount++;
                        console.error(`Failed to update item ${row.stockId}:`, err);
                    }
                }

                if (successCount > 0) {
                    toast({
                        title: 'Success',
                        description: `${successCount} stock item(s) updated successfully${errorCount > 0 ? `. ${errorCount} failed.` : ''}`,
                        status: 'success',
                        duration: 3000,
                        isClosable: true,
                    });
                    history.push("/admin/stock-list/main-db");
                } else {
                    throw new Error('Failed to update stock items');
                }
            } else if (isEditing && id) {
                // Update existing single item - use first row
                if (formRows.length === 0) {
                    throw new Error('No data to save');
                }
                const payload = getPayload(formRows[0], true); // Include stock_id
                const result = await saveRowWithDraft(
                    formRows[0],
                    "update",
                    async () => withActionErrorMessage(await updateStockItem(id, payload, {})),
                    isStockActionFailure,
                    [{ api: "updateStockItemApi", args: [id, payload] }]
                );
                if (result && result.success) {
                    const apiMessage = result.data?.result?.message;
                    toast({
                        title: 'Success',
                        description: apiMessage || 'Stock item updated successfully',
                        status: 'success',
                        duration: 3000,
                        isClosable: true,
                    });
                    history.push("/admin/stock-list/main-db");
                } else {
                    throw new Error(result?.error || 'Failed to update stock item');
                }
            } else {
                // Create / update: rows may already have stockId if saved during stock-report generation
                // Prefer ref so we see ids written after status-change PDF create before React re-renders.
                const rowsForSave =
                    Array.isArray(formRowsRef.current) && formRowsRef.current.length > 0
                        ? formRowsRef.current
                        : formRows;

                let successCount = 0;
                let errorCount = 0;

                for (const row of rowsForSave) {
                    const hasExistingStockId =
                        row?.stockId != null && row.stockId !== false && String(row.stockId).trim() !== "";
                    const hasExistingStockItemId =
                        row?.stockItemId != null &&
                        row.stockItemId !== false &&
                        String(row.stockItemId).trim() !== "";
                    try {
                        if (hasExistingStockId) {
                            const payload = getPayload(row, true);
                            const result = await saveRowWithDraft(
                                row,
                                "update",
                                async () => withActionErrorMessage(await updateStockItem(row.stockId, payload, {})),
                                isStockActionFailure,
                                [{ api: "updateStockItemApi", args: [row.stockId, payload] }]
                            );
                            if (result && result.success) {
                                successCount++;
                            } else {
                                errorCount++;
                                console.error("Failed to update stock item:", result?.error);
                            }
                        } else if (hasExistingStockItemId) {
                            // Already created during status-report flow but missing stockId — do not create again
                            errorCount++;
                            console.error(
                                "Stock item already created but missing stockId; skipping duplicate create:",
                                row.stockItemId
                            );
                        } else {
                            const payload = getPayload(row);
                            const result = await saveRowWithDraft(
                                row,
                                "create",
                                () => createStockItemApi(payload),
                                isStockSaveFailure,
                                [{ api: "createStockItemApi", args: [payload] }]
                            );
                            if (result && result.result) {
                                const resultData = result.result;

                                if ((resultData.error_count && resultData.error_count > 0) ||
                                    (resultData.errors && Array.isArray(resultData.errors) && resultData.errors.length > 0)) {
                                    errorCount++;
                                    const errorMessages = resultData.errors
                                        ? resultData.errors.map(err => err.message || `${err.field}: ${err.message || 'Unknown error'}`).join('; ')
                                        : resultData.message || 'Failed to create stock item';
                                    console.error('Failed to create stock item:', errorMessages);
                                } else if (resultData.status === 'success') {
                                    successCount++;
                                } else {
                                    errorCount++;
                                    console.error('Failed to create stock item:', resultData.message || 'Unknown error');
                                }
                            } else {
                                errorCount++;
                                console.error('Failed to create stock item: Invalid response');
                            }
                        }
                    } catch (err) {
                        errorCount++;
                        console.error('Failed to save stock item:', err.message || err);
                    }
                }

                if (successCount > 0) {
                    toast({
                        title: 'Success',
                        description: `${successCount} stock item(s) saved successfully${errorCount > 0 ? `. ${errorCount} failed.` : ''}`,
                        status: 'success',
                        duration: 3000,
                        isClosable: true,
                    });
                    history.push("/admin/stock-list/main-db");
                } else {
                    throw new Error('Failed to save stock item');
                }
            }
        } catch (error) {
            toast({
                title: 'Error',
                description: error.message || 'Failed to save stock item',
                status: 'error',
                duration: 5000,
                isClosable: true,
            });
        }
    };

    const handleBackToStockList = () => {
        history.push("/admin/stock-list/main-db");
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
        : isBulkEdit
            ? `${selectedItems.length || formRows.length} stock items`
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
                justify="space-between"
                align="center"
                borderBottom="1px"
                borderColor={borderColor}
            >
                <HStack spacing="4">
                    <Button
                        leftIcon={<Icon as={MdChevronLeft} />}
                        variant="outline"
                        size="sm"
                        onClick={handleBackToStockList}
                    >
                        Back
                    </Button>
                    <Text fontSize={{ base: "sm", md: "md" }} fontWeight="bold" color={textColor}>
                        {isBulkEdit
                            ? `Bulk Edit Stock Items (${currentItemIndex + 1} of ${selectedItems.length})`
                            : isEditing
                                ? "Edit Stock Item"
                                : "Create New Stock Item"}
                    </Text>
                </HStack>

                <HStack spacing="3">
                    {!isEditing && (
                        <Button
                            leftIcon={<Icon as={MdAdd} />}
                            colorScheme="blue"
                            size="sm"
                            onClick={handleAddRow}
                        >
                            Add Row
                        </Button>
                    )}
                    <Button
                        leftIcon={<Icon as={MdSave} />}
                        colorScheme={isEditing || isBulkEdit ? "green" : "blue"}
                        size="sm"
                        onClick={handleSaveStockItem}
                        isLoading={updateLoading}
                        loadingText={isEditing || isBulkEdit ? "Updating..." : "Creating..."}
                    >
                        {isBulkEdit
                            ? `Update All (${selectedItems.length} items)`
                            : isEditing
                                ? "Update Stock Item"
                                : `Save ${formRows.length} Item(s)`}
                    </Button>
                </HStack>
            </Flex>

            {/* Bulk Edit Navigation */}
            {isBulkEdit && selectedItems.length > 1 && (
                <Flex
                    bg={editModeBg}
                    px={{ base: "4", md: "6" }}
                    py="2"
                    justify="space-between"
                    align="center"
                    borderBottom="1px"
                    borderColor={borderColor}
                >
                    <HStack spacing="2">
                        <Button
                            size="xs"
                            onClick={() => {
                                if (currentItemIndex > 0) {
                                    const newIndex = currentItemIndex - 1;
                                    setCurrentItemIndex(newIndex);
                                    loadFormDataFromStock(selectedItems[newIndex]);
                                }
                            }}
                            isDisabled={currentItemIndex === 0}
                        >
                            Previous
                        </Button>
                        <Text fontSize="sm" color={textColor}>
                            Item {currentItemIndex + 1} of {selectedItems.length}
                        </Text>
                        <Button
                            size="xs"
                            onClick={() => {
                                if (currentItemIndex < selectedItems.length - 1) {
                                    const newIndex = currentItemIndex + 1;
                                    setCurrentItemIndex(newIndex);
                                    loadFormDataFromStock(selectedItems[newIndex]);
                                }
                            }}
                            isDisabled={currentItemIndex === selectedItems.length - 1}
                        >
                            Next
                        </Button>
                    </HStack>
                    <Text fontSize="xs" color="gray.500">
                        Changes will apply to all {selectedItems.length} selected items
                    </Text>
                </Flex>
            )}

            {/* Main Content Area - Horizontal Table Form */}
            <Box bg={isEditing ? editModeBg : cardBg} p={{ base: "4", md: "6" }} overflowX="auto" overflowY="visible">
                <Card w="100%" p="0" overflow="visible">
                    <Table variant="striped" size="sm" colorScheme="gray" minW="5000px">
                        <Thead>
                            <Tr>
                                {isEditing && (
                                    <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="80px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">ID</Th>
                                )}
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Client <Text as="span" color="red.300">*</Text></Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Vessel <Text as="span" color="red.300">*</Text></Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="100px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">PIC</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Supplier</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Req No</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">PO Number</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Warehouse ID</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Shipping Doc</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="150px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Pcs</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="100px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Actual weight</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Method</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="100px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Length cm</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="100px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Width cm</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="100px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Height cm</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Volume dim</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="100px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Total Volume CBM</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="100px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">CW Air Freight</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">LWH Text</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="150px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="none">{STOCK_T1_HEADING}</Th>
                                <Th bg={brandHeadBg} color="white" borderRight="1px" borderColor={brandHeadBorder} minW="150px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="none">{STOCK_BRAND_ISSUE_HEADING}</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="150px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">DG/UN Number</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="100px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Value</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="100px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Currency</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Origin</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">HUB 1</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">HUB 2</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="140px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Ready ex Supplier</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="200px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Warning ‼️⛔</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="200px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Remarks</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase"></Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Client Access</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Stock Status</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Files</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="200px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Cancel Reason</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" borderRight="1px" borderColor={useColorModeValue("gray.500", "gray.600")} minW="120px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase">Actions</Th>
                                <Th bg={useColorModeValue("gray.600", "gray.700")} color="white" minW="200px" px="8px" py="12px" fontSize="11px" fontWeight="600" textTransform="uppercase" textAlign="center">Stock Report</Th>
                            </Tr>
                        </Thead>
                        <Tbody>
                            {formRows.map((row, rowIndex) => (
                                <Tr key={row.id}>
                                    {isEditing && (
                                        <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                            <Input
                                                value={row.stockItemId || ""}
                                                isReadOnly
                                                size="sm"
                                                bg={useColorModeValue("gray.100", "gray.700")}
                                                color={inputText}
                                            />
                                        </Td>
                                    )}
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px" overflow="visible" position="relative" zIndex={1}>
                                        <SearchableSelect
                                            value={row.client}
                                            onChange={(value) => handleInputChange(rowIndex, "client", value)}
                                            options={clients}
                                            placeholder="Select Client *"
                                            displayKey="name"
                                            valueKey="id"
                                            formatOption={(option) => option.name || `Client ${option.id}`}
                                            isLoading={false}
                                            bg={inputBg}
                                            color={inputText}
                                            borderColor={showClientVesselErrors && isBlankStockRelation(row.client) ? "red.400" : borderColor}
                                            title="Required"
                                        />
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px" overflow="visible" position="relative" zIndex={1}>
                                        <Tooltip
                                            label="Select a client first. Vessel depends on the client."
                                            isDisabled={!isBlankStockRelation(row.client)}
                                            hasArrow
                                            placement="top"
                                        >
                                            <Box w="100%">
                                                <SearchableSelect
                                                    value={row.vessel}
                                                    onChange={(value) => handleInputChange(rowIndex, "vessel", value)}
                                                    options={isBlankStockRelation(row.client) ? [] : getVesselOptionsForClient(row.client)}
                                                    placeholder={isBlankStockRelation(row.client) ? "Select client first" : "Select Vessel *"}
                                                    displayKey="name"
                                                    valueKey="id"
                                                    formatOption={(option) => option.name || String(option.id ?? "")}
                                                    isDisabled={isBlankStockRelation(row.client)}
                                                    isLoading={Boolean(row.client && isLoadingVesselByClient[String(row.client)])}
                                                    bg={isBlankStockRelation(row.client) ? disabledFieldBg : inputBg}
                                                    color={inputText}
                                                    borderColor={showClientVesselErrors && isBlankStockRelation(row.vessel) ? "red.400" : borderColor}
                                                    title={isBlankStockRelation(row.client) ? "Select a client first" : "Required. Vessels are listed for the selected client."}
                                                />
                                            </Box>
                                        </Tooltip>
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px" overflow="visible" position="relative" zIndex={1}>
                                        <SearchableSelect
                                            value={row.pic ? String(row.pic) : null}
                                            onChange={(value) => {
                                                // Store the PIC ID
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
                                        />
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px" overflow="visible" position="relative" zIndex={1}>
                                        <SearchableSelect
                                            value={row.supplier}
                                            onChange={(value) => handleInputChange(rowIndex, "supplier", value)}
                                            options={clients}
                                            placeholder="Select Supplier"
                                            displayKey="name"
                                            valueKey="id"
                                            formatOption={(option) => option.name || `Supplier ${option.id}`}
                                            isLoading={false}
                                            bg={inputBg}
                                            color={inputText}
                                            borderColor={borderColor}
                                        />
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <Input
                                            value={row.reqNo || ""}
                                            onChange={(e) => handleInputChange(rowIndex, "reqNo", e.target.value)}
                                            placeholder=""
                                            size="sm"
                                            bg={inputBg}
                                            color={inputText}
                                            borderColor={borderColor}
                                        />
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <Input
                                            value={row.poNumber}
                                            onChange={(e) => handleInputChange(rowIndex, "poNumber", e.target.value)}
                                            placeholder=""
                                            size="sm"
                                            bg={inputBg}
                                            color={inputText}
                                            borderColor={borderColor}
                                        />
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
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
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <Input
                                            value={row.shippingDoc}
                                            onChange={(e) => handleInputChange(rowIndex, "shippingDoc", e.target.value)}
                                            placeholder=""
                                            size="sm"
                                            bg={inputBg}
                                            color={inputText}
                                            borderColor={borderColor}
                                        />
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <NumberInput
                                            value={row.items || ""}
                                            onChange={(value) => handleInputChange(rowIndex, "items", value)}
                                            min={0}
                                            precision={0}
                                            size="sm"
                                        >
                                            <NumberInputField bg={inputBg} color={inputText} borderColor={borderColor} />
                                        </NumberInput>
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <NumberInput
                                            value={row.weightKgs}
                                            onChange={(value) => handleInputChange(rowIndex, "weightKgs", value)}
                                            min={0}
                                            precision={2}
                                            size="sm"
                                        >
                                            <NumberInputField bg={inputBg} color={inputText} borderColor={borderColor} />
                                        </NumberInput>
                                    </Td>
                                    {/* Dimensions - Method */}
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <Select
                                            value={row.dimensions?.[0]?.calculation_method || "lwh"}
                                            onChange={(e) => {
                                                const newDimensions = [...(row.dimensions || [{
                                                    id: null,
                                                    calculation_method: "lwh",
                                                    length_cm: "",
                                                    width_cm: "",
                                                    height_cm: "",
                                                    volume_dim: "",
                                                    volume_cbm: 0.0,
                                                    cw_air_freight: 0.0,
                                                }])];
                                                // Strict conditions: clear irrelevant fields when switching methods
                                                if (e.target.value === "lwh") {
                                                    newDimensions[0] = {
                                                        ...newDimensions[0],
                                                        calculation_method: "lwh",
                                                        volume_dim: "", // Clear volume_dim when switching to lwh
                                                        // Keep existing LWH values or initialize to empty
                                                        length_cm: newDimensions[0].length_cm || "",
                                                        width_cm: newDimensions[0].width_cm || "",
                                                        height_cm: newDimensions[0].height_cm || "",
                                                    };
                                                } else {
                                                    // Switching to "volume"
                                                    newDimensions[0] = {
                                                        ...newDimensions[0],
                                                        calculation_method: "volume",
                                                        length_cm: "", // Clear LWH fields when switching to volume
                                                        width_cm: "",
                                                        height_cm: "",
                                                        // Keep existing volume_dim or initialize to empty
                                                        volume_dim: newDimensions[0].volume_dim || "",
                                                    };
                                                }
                                                handleInputChange(rowIndex, "dimensions", newDimensions);
                                            }}
                                            size="sm"
                                            bg={inputBg}
                                            color={inputText}
                                            borderColor={borderColor}
                                        >
                                            <option value="lwh">LWH</option>
                                            <option value="volume">Volume</option>
                                        </Select>
                                    </Td>
                                    {/* Dimensions - Length (shown ONLY when method is lwh) */}
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        {row.dimensions?.[0]?.calculation_method === "lwh" ? (
                                            <NumberInput
                                                value={row.dimensions[0].length_cm || ""}
                                                onChange={(value) => {
                                                    const newDimensions = [...(row.dimensions || [])];
                                                    if (!newDimensions[0]) {
                                                        newDimensions[0] = {
                                                            id: null,
                                                            calculation_method: "lwh",
                                                            length_cm: "",
                                                            width_cm: "",
                                                            height_cm: "",
                                                            volume_dim: "",
                                                            volume_cbm: 0.0,
                                                            cw_air_freight: 0.0,
                                                        };
                                                    }
                                                    // Strict condition: only update length_cm when method is lwh
                                                    newDimensions[0].calculation_method = "lwh";
                                                    newDimensions[0].length_cm = value;
                                                    // Ensure volume_dim is cleared for lwh method
                                                    newDimensions[0].volume_dim = "";
                                                    handleInputChange(rowIndex, "dimensions", newDimensions);
                                                }}
                                                min={0}
                                                precision={2}
                                                size="sm"
                                            >
                                                <NumberInputField bg={inputBg} color={inputText} borderColor={borderColor} />
                                            </NumberInput>
                                        ) : (
                                            <Text fontSize="xs" color="gray.400">-</Text>
                                        )}
                                    </Td>
                                    {/* Dimensions - Width (shown ONLY when method is lwh) */}
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        {row.dimensions?.[0]?.calculation_method === "lwh" ? (
                                            <NumberInput
                                                value={row.dimensions[0].width_cm || ""}
                                                onChange={(value) => {
                                                    const newDimensions = [...(row.dimensions || [])];
                                                    if (!newDimensions[0]) {
                                                        newDimensions[0] = {
                                                            id: null,
                                                            calculation_method: "lwh",
                                                            length_cm: "",
                                                            width_cm: "",
                                                            height_cm: "",
                                                            volume_dim: "",
                                                            volume_cbm: 0.0,
                                                            cw_air_freight: 0.0,
                                                        };
                                                    }
                                                    // Strict condition: only update width_cm when method is lwh
                                                    newDimensions[0].calculation_method = "lwh";
                                                    newDimensions[0].width_cm = value;
                                                    // Ensure volume_dim is cleared for lwh method
                                                    newDimensions[0].volume_dim = "";
                                                    handleInputChange(rowIndex, "dimensions", newDimensions);
                                                }}
                                                min={0}
                                                precision={2}
                                                size="sm"
                                            >
                                                <NumberInputField bg={inputBg} color={inputText} borderColor={borderColor} />
                                            </NumberInput>
                                        ) : (
                                            <Text fontSize="xs" color="gray.400">-</Text>
                                        )}
                                    </Td>
                                    {/* Dimensions - Height (shown ONLY when method is lwh) */}
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        {row.dimensions?.[0]?.calculation_method === "lwh" ? (
                                            <NumberInput
                                                value={row.dimensions[0].height_cm || ""}
                                                onChange={(value) => {
                                                    const newDimensions = [...(row.dimensions || [])];
                                                    if (!newDimensions[0]) {
                                                        newDimensions[0] = {
                                                            id: null,
                                                            calculation_method: "lwh",
                                                            length_cm: "",
                                                            width_cm: "",
                                                            height_cm: "",
                                                            volume_dim: "",
                                                            volume_cbm: 0.0,
                                                            cw_air_freight: 0.0,
                                                        };
                                                    }
                                                    // Strict condition: only update height_cm when method is lwh
                                                    newDimensions[0].calculation_method = "lwh";
                                                    newDimensions[0].height_cm = value;
                                                    // Ensure volume_dim is cleared for lwh method
                                                    newDimensions[0].volume_dim = "";
                                                    handleInputChange(rowIndex, "dimensions", newDimensions);
                                                }}
                                                min={0}
                                                precision={2}
                                                size="sm"
                                            >
                                                <NumberInputField bg={inputBg} color={inputText} borderColor={borderColor} />
                                            </NumberInput>
                                        ) : (
                                            <Text fontSize="xs" color="gray.400">-</Text>
                                        )}
                                    </Td>
                                    {/* Dimensions - Volume dim (shown ONLY when method is volume) */}
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        {row.dimensions?.[0]?.calculation_method === "volume" ? (
                                            <NumberInput
                                                value={row.dimensions[0].volume_dim || ""}
                                                onChange={(value) => {
                                                    const newDimensions = [...(row.dimensions || [])];
                                                    if (!newDimensions[0]) {
                                                        newDimensions[0] = {
                                                            id: null,
                                                            calculation_method: "volume",
                                                            length_cm: "",
                                                            width_cm: "",
                                                            height_cm: "",
                                                            volume_dim: "",
                                                            volume_cbm: 0.0,
                                                            cw_air_freight: 0.0,
                                                        };
                                                    }
                                                    // Strict condition: only update volume_dim when method is volume
                                                    newDimensions[0].calculation_method = "volume";
                                                    newDimensions[0].volume_dim = value;
                                                    // Ensure LWH fields are cleared for volume method
                                                    newDimensions[0].length_cm = "";
                                                    newDimensions[0].width_cm = "";
                                                    newDimensions[0].height_cm = "";
                                                    handleInputChange(rowIndex, "dimensions", newDimensions);
                                                }}
                                                min={0}
                                                precision={2}
                                                size="sm"
                                            >
                                                <NumberInputField bg={inputBg} color={inputText} borderColor={borderColor} />
                                            </NumberInput>
                                        ) : (
                                            <Text fontSize="xs" color="gray.400">-</Text>
                                        )}
                                    </Td>
                                    {/* Total Volume CBM (read-only, sum of dimensions / backend) */}
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <Text fontSize="sm" color={inputText}>
                                            {formatRowTotalVolumeCbm(row.dimensions, row.volumeCbm)}
                                        </Text>
                                    </Td>
                                    {/* Dimensions - CW Air Freight */}
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <NumberInput
                                            value={row.dimensions?.[0]?.cw_air_freight || ""}
                                            onChange={(value) => {
                                                const newDimensions = [...(row.dimensions || [])];
                                                if (!newDimensions[0]) {
                                                    newDimensions[0] = {
                                                        id: null,
                                                        calculation_method: row.dimensions?.[0]?.calculation_method || "lwh",
                                                        length_cm: "",
                                                        width_cm: "",
                                                        height_cm: "",
                                                        volume_dim: "",
                                                        volume_cbm: 0.0,
                                                        cw_air_freight: 0.0,
                                                    };
                                                }
                                                newDimensions[0].cw_air_freight = value;
                                                handleInputChange(rowIndex, "dimensions", newDimensions);
                                            }}
                                            min={0}
                                            precision={2}
                                            size="sm"
                                        >
                                            <NumberInputField bg={inputBg} color={inputText} borderColor={borderColor} />
                                        </NumberInput>
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <Input
                                            value={row.lwhText}
                                            onChange={(e) => handleInputChange(rowIndex, "lwhText", e.target.value)}
                                            placeholder=""
                                            size="sm"
                                            bg={inputBg}
                                            color={inputText}
                                            borderColor={borderColor}
                                        />
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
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
                                    </Td>
                                    <Td borderRight="1px" borderColor={brandCellBorder} px="8px" py="8px">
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
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <Input
                                            value={row.details}
                                            onChange={(e) => handleInputChange(rowIndex, "details", e.target.value)}
                                            placeholder=""
                                            size="sm"
                                            bg={inputBg}
                                            color={inputText}
                                            borderColor={borderColor}
                                        />
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <StockValueInput
                                            value={row.value}
                                            onChange={(value) => handleInputChange(rowIndex, "value", value)}
                                            bg={inputBg}
                                            color={inputText}
                                            borderColor={borderColor}
                                        />
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px" overflow="visible" position="relative" zIndex={1}>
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
                                        />
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <StockOriginCountrySelect
                                            value={row.origin_text || ""}
                                            onChange={(val) => handleInputChange(rowIndex, "origin_text", val)}
                                            options={originTextOptions}
                                            onSearchChange={setQOriginText}
                                            isLoading={isLoadingLocationOptions}
                                            bg={inputBg}
                                            color={inputText}
                                            borderColor={borderColor}
                                            placeholder="Select or type origin..."
                                        />
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <StockIdNameSearchableSelect
                                            value={row.narviStockViaHub1}
                                            selectedName={row.narviStockViaHub1Name}
                                            onChange={(id, name) => {
                                                handleInputChange(rowIndex, "narviStockViaHub1", id);
                                                handleInputChange(rowIndex, "narviStockViaHub1Name", name || "");
                                            }}
                                            onSearchChange={setQViaHub1}
                                            options={mergeStockIdNameOptions(
                                                viaHub1Options,
                                                row.narviStockViaHub1,
                                                row.narviStockViaHub1Name
                                            )}
                                            placeholder="Select Via HUB 1..."
                                            size="sm"
                                            bg={inputBg}
                                            color={inputText}
                                            borderColor={borderColor}
                                            isLoading={isLoadingHubs}
                                        />
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <StockIdNameSearchableSelect
                                            value={row.narviStockViaHub2}
                                            selectedName={row.narviStockViaHub2Name}
                                            onChange={(id, name) => {
                                                handleInputChange(rowIndex, "narviStockViaHub2", id);
                                                handleInputChange(rowIndex, "narviStockViaHub2Name", name || "");
                                            }}
                                            onSearchChange={setQViaHub2}
                                            options={mergeStockIdNameOptions(
                                                viaHub2Options,
                                                row.narviStockViaHub2,
                                                row.narviStockViaHub2Name
                                            )}
                                            placeholder="Select Via HUB 2..."
                                            size="sm"
                                            bg={inputBg}
                                            color={inputText}
                                            borderColor={borderColor}
                                            isLoading={isLoadingHubs}
                                        />
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <DateField
                                            value={row.expReadyInStock || ""}
                                            onChange={(e) => handleInputChange(rowIndex, "expReadyInStock", e.target.value)}
                                            size="sm"
                                            bg={inputBg}
                                            color={inputText}
                                            borderColor={borderColor}
                                        />
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <Textarea
                                            value={row.warning || ""}
                                            onChange={(e) => handleInputChange(rowIndex, "warning", e.target.value)}
                                            placeholder=""
                                            size="sm"
                                            rows={2}
                                            bg={inputBg}
                                            color={inputText}
                                            borderColor={borderColor}
                                        />
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <Textarea
                                            value={row.remarks}
                                            onChange={(e) => handleInputChange(rowIndex, "remarks", e.target.value)}
                                            placeholder=""
                                            size="sm"
                                            rows={2}
                                            bg={inputBg}
                                            color={inputText}
                                            borderColor={borderColor}
                                        />
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <Input
                                            value={row.blank || ""}
                                            onChange={(e) => handleInputChange(rowIndex, "blank", e.target.value)}
                                            placeholder=""
                                            size="sm"
                                            bg={inputBg}
                                            color={inputText}
                                            borderColor={borderColor}
                                        />
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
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
                                    </Td>
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <Select
                                            value={row.stockStatus}
                                            onChange={(e) => handleStockStatusSelectChange(rowIndex, e.target.value)}
                                            size="sm"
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
                                    </Td>
                                    {/* Files - Upload/Download button */}
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        <VStack spacing={2} align="stretch">
                                            {/* File Upload Input */}
                                            <Input
                                                type="file"
                                                multiple
                                                size="sm"
                                                onChange={(e) => handleFileUpload(rowIndex, e.target.files)}
                                                accept="application/pdf,image/*,.doc,.docx"
                                                display="none"
                                                id={`file-upload-form-${rowIndex}`}
                                                style={{ display: 'none' }}
                                            />
                                            <DocumentTypeSelect
                                                value={uploadTypes[rowIndex]}
                                                onChange={(value) => setUploadTypes(prev => ({ ...prev, [rowIndex]: value }))}
                                                ariaLabel="Type for new files"
                                            />
                                            <label htmlFor={`file-upload-form-${rowIndex}`}>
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
                                                                    openGallery(previewAttachments, row.stockId ?? null, 0)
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
                                                                        handleDeleteExistingAttachment(rowIndex, att.id)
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
                                                                onClick={() => setStockReportHistoryRowIndex(rowIndex)}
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
                                    <Td borderRight="1px" borderColor={useColorModeValue("gray.200", "gray.600")} px="8px" py="8px">
                                        {normalizeStockStatusKey(row.stockStatus) === "cancelled" ? (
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
                                                    onClick={() => openStockReportPreview(rowIndex)}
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
                clients={clients}
                vesselOptions={getVesselOptionsForClient(formRows[stockReportPreview?.rowIndex]?.client)}
                supplierOptions={suppliers}
                picOptions={pics}
                currencies={currencies}
                originOptions={originTextOptions}
                hubOptions={viaHub1Options}
                hub2Options={viaHub2Options}
                apDestinationOptions={narviApDestinationOptions}
                destinationOptions={destinationOptions}
                onOriginSearch={setQOriginText}
                onHubSearch={setQViaHub1}
                onHub2Search={setQViaHub2}
                onApDestinationSearch={setQNarviApDestination}
                onDestinationSearch={setQDestination}
                onLocationChange={(patch) => {
                    if (stockReportPreview == null) return;
                    const rowIndex = stockReportPreview.rowIndex;
                    setFormRows((prev) => {
                        const next = [...prev];
                        next[rowIndex] = withUnlockedStockReport(next[rowIndex], patch);
                        return next;
                    });
                }}
                isLoadingLocations={isLoadingLocationOptions || isLoadingHubs}
                pcsField="items"
                dgField="details"
                dateField="expReadyInStock"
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
