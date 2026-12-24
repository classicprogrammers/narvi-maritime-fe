import React, { useEffect, useMemo, useRef, useState } from "react";
import { useHistory, useParams } from "react-router-dom";
import {
  Box,
  Flex,
  Text,
  Button,
  VStack,
  HStack,
  Grid,
  Progress,
  IconButton,
  useColorModeValue,
  Icon,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Input,
  Switch,
  FormControl,
  FormLabel,
  Select,
  Textarea,
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalFooter,
  ModalBody,
  ModalCloseButton,
  Spinner,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import { MdPrint, MdSettings, MdHelpOutline, MdPictureAsPdf, MdDownload } from "react-icons/md";
import SearchableSelect from "../../../../components/forms/SearchableSelect";
import MasterOptionPicker from "../../../../components/forms/MasterOptionPicker";
import { formatIsoToDisplayDate, formatDateForApi } from "../../../../components/forms/DmyDateInput";
import DmyFreeDateInput from "../../../../components/forms/DmyFreeDateInput";
import { showFormSaveError } from "../../../../utils/formApiErrors";
import {
  buildMasterOptionFormSaveFields,
  buildHeaderMasterOptionFields,
  normalizeMasterOptionId,
} from "../../../../utils/masterOptionFormSave";
import useFormOptionDelete from "../../../../hooks/useFormOptionDelete";
import narviLetterheadPrint from "../../../../assets/letterHead/NarviLetterhead.jpeg";
import { getSiFormOptionsApi, postSiFormApi, postSiFormUpdateApi } from "../../../../api/shippingInstructions";
import {
  getShippingAdviseOptionsApi,
  postShippingAdviseFormApi,
  postShippingAdviseFormUpdateApi,
} from "../../../../api/shippingAdvise";
import {
  getDeliveryInstructionOptionsApi,
  postDeliveryInstructionFormApi,
  postDeliveryInstructionFormUpdateApi,
} from "../../../../api/deliveryInstruction";
import {
  getDeliveryConfirmationOptionsApi,
  postDeliveryConfirmationFormApi,
  postDeliveryConfirmationFormUpdateApi,
} from "../../../../api/deliveryConfirmation";
import { jsPDF } from "jspdf";
import { autoTableCjk as autoTable, textCjk } from "utils/pdfCjkText"; // autoTable that can print Chinese/Japanese/Korean text
import { normalizePdfText } from "utils/pdfSafeText";
import PdfSafeTextarea from "components/forms/PdfSafeTextarea";
import {
  snapshotValue,
  pickChangedFields,
  toIdOrNull,
  withOptionalFormIds,
  omitNullPayloadFields,
} from "../../../../utils/shippingFormAutosave";
import { getWarehouseDisplayText, normalizeWarehousesFromStock } from "../../../../utils/stockUpdatePayload";
import { formatApiNumericDisplay } from "../../../../utils/formatApiNumericDisplay";
import { formatDateDMY, formatDateTimeDMYFull } from "utils/dateFormat";

const resolveApiText = (value) => {
  if (value == null || value === false) return "";
  const text = String(value).trim();
  return text === "" ? "" : text;
};

const resolveCargoLineText = (value) => {
  if (value == null || value === false) return "";
  if (Array.isArray(value)) {
    return value.map((item) => resolveCargoLineText(item)).filter(Boolean).join("\n");
  }
  if (typeof value === "object") {
    return resolveApiText(value.name);
  }
  return resolveApiText(value);
};

const resolveCargoPoNumber = (item) =>
  resolveCargoLineText(item?.po_number) ||
  resolveCargoLineText(item?.req_no) ||
  resolveCargoLineText(item?.po_text) ||
  resolveCargoLineText(item?.po) ||
  "";

const resolveMany2oneLabel = (value, options = []) => {
  if (value == null || value === false) return "";
  if (typeof value === "object") {
    const name = value.name;
    if (name != null && name !== false && String(name).trim() !== "") {
      return String(name).trim();
    }
    const id = value.id;
    if (id != null && id !== false && Number.isFinite(Number(id))) {
      const match = Array.isArray(options) ? options.find((o) => Number(o.id) === Number(id)) : null;
      if (match?.name) return String(match.name);
    }
    return "";
  }
  if (Number.isFinite(Number(value))) {
    const match = Array.isArray(options) ? options.find((o) => Number(o.id) === Number(value)) : null;
    return match?.name ? String(match.name) : "";
  }
  return resolveApiText(value);
};

const resolveDeliveryHeaderText = ({
  form,
  textKey,
  idKey,
  options = [],
  prevValue = "",
  extraFallback = "",
}) => {
  const hasTextKey = Object.prototype.hasOwnProperty.call(form, textKey);
  const hasIdKey = idKey ? Object.prototype.hasOwnProperty.call(form, idKey) : false;
  const resolved =
    resolveApiText(form[textKey]) ||
    (idKey ? resolveMany2oneLabel(form[idKey], options) : "") ||
    resolveApiText(extraFallback);
  if (resolved) return resolved;
  if (!hasTextKey && !hasIdKey) return prevValue;
  return "";
};

const resolveDiNumberLabel = (form, diOptions = [], diIdOverride = null) => {
  const rawId =
    diIdOverride ??
    (form?.di_number_id && typeof form.di_number_id === "object"
      ? form.di_number_id.id
      : form?.di_number_id);
  if (form?.di_number_id && typeof form.di_number_id === "object" && form.di_number_id.name) {
    const name = resolveApiText(form.di_number_id.name);
    if (name) return name;
  }
  if (rawId != null && rawId !== "" && Number.isFinite(Number(rawId))) {
    const fromOptions = resolveMany2oneLabel(Number(rawId), diOptions);
    if (fromOptions) return fromOptions;
  }
  const jobNo = resolveApiText(form?.job_no);
  if (jobNo && /^DI\s/i.test(jobNo)) return jobNo;
  return "";
};

const resolveVesselDisplayName = (form, stockList = [], vesselOptions = []) => {
  const fromForm =
    resolveApiText(form?.vessel_name) ||
    resolveMany2oneLabel(form?.vessel_id, vesselOptions);
  if (fromForm) return fromForm;
  return (
    (Array.isArray(stockList) ? stockList : [])
      .map((it) =>
        resolveMany2oneLabel(it?.vessel_id, vesselOptions) ||
        resolveMany2oneLabel(it?.vessel, vesselOptions) ||
        resolveApiText(typeof it?.vessel === "string" ? it.vessel : "")
      )
      .find(Boolean) || ""
  );
};

const pickDeliveryDiLabel = (...candidates) => {
  for (const candidate of candidates) {
    const text = resolveApiText(candidate);
    if (!text) continue;
    if (/^SI\s/i.test(text)) continue;
    return text;
  }
  return "";
};

const buildFormResetPayload = () => ({
  vessel_id: null,
  vessel_name: null,
  agent_id: null,
  agent_cnee_id: null,
  agent_contact_id: null,
  agent_partner_id: null,
  si_shipped_by_id: null,
  to_be_shipped_by: null,
  siform_from_id: null,
  from_text: null,
  siform_to_id: null,
  to_text: null,
  deadline_text: null,
  delivery_date: null,
  header_pic_id: null,
  header_date: null,
  header_pic: null,
  eta_text: null,
  date: null,
  transport_details: null,
  destination_text: null,
  awb_number: null,
  company: null,
  address1: null,
  address2: null,
  postcode: null,
  city: null,
  country_id: null,
  reg_no: null,
  email1: null,
  phone1: null,
  phone2: null,
  web: null,
  cnee1: null,
  cnee2: null,
  cnee3: null,
  cnee4: null,
  cnee5: null,
  cnee6: null,
  cnee7: null,
  cnee8: null,
  cnee9: null,
  cnee10: null,
  cnee11: null,
  cnee12: null,
  cnee_text: null,
  in_liason_with: null,
  pod_delivery_note: null,
  total_packed_quantity: null,
  total_packed_weight: null,
  packed_as: null,
  total_packed_vw: null,
  total_vw: null,
  agents_pic: null,
  warnings: null,
  si_number_id: null,
  sic_number_id: null,
  di_number_id: null,
  si_number: null,
  so_number_id: null,
  so_number: null,
  job_ref_id: null,
  job_no: null,
  delivery_to_at: null,
  delivery_to_at_id: null,
  location_text: null,
  stock_list: null,
});

const INITIAL_FORM_DATA = {
  vessel: "",
  deliveryToAt: "",
  deliveryToAtId: null,
  consignBlock: "",
  siNo: "",
  sicNo: "",
  jobNo: "",
  soNo: "",
  siNumber: "",
  siNumberId: null,
  soNumberId: null,
  clientCaseInvoiceRef: "",
  shippedBy: "",
  shippedById: null,
  from: "",
  fromId: null,
  to: "",
  toId: null,
  deadline: "",
  pic: "",
  picName: "",
  transportDetails: "",
  date: "",
  totalPackedQuantity: "",
  totalPackedWeight: "",
  totalPackedVw: "",
  totalVw: "",
  selectAgent: "",
  selectConsignee: "",
  company: "",
  consigneeAddress1: "",
  consigneeAddress2: "",
  consigneePostcode: "",
  consigneeCity: "",
  consigneeCountry: "",
  regNo: "",
  consigneeEmail: "",
  consigneePhone: "",
  consigneePhone2: "",
  web: "",
  cneeText: "",
  agentsPIC: "",
  warnings: "",
  includeInLiasonWith: false,
  podDeliveryNote: "",
  showPodDeliveryNote: false,
};

const getInitialFormData = () => ({ ...INITIAL_FORM_DATA });

export default function ShippingInstructionDetail({ formType = "instruction" }) {
  const isShippingAdvise = formType === "advise";
  const isDeliveryForm = formType === "delivery";
  const isDeliveryConfirmation = formType === "deliveryConfirmation";
  const isDeliveryLike = isDeliveryForm || isDeliveryConfirmation;
  const isShippingInstruction = !isShippingAdvise && !isDeliveryLike;
  const usesStocklistCargoLayout = isShippingInstruction || isShippingAdvise;

  const getDgUnFromItem = (item) => {
    const v = item?.dg_un ?? item?.dgUn ?? item?.dg_un_number;
    if (v == null || v === false) return "";
    return String(v).trim();
  };
  const hasDgUnValue = (item) => {
    const s = getDgUnFromItem(item);
    return s !== "" && s !== "-";
  };
  const shippingInstructionDgRows = (items) =>
    (Array.isArray(items) ? items : []).filter(hasDgUnValue);
  const liaisonCheckboxStorageKey = `shipping-form-liaison-checked-${formType}`;
  const todayIso = new Date().toISOString().slice(0, 10);
  const loadFormLatest = isShippingAdvise
    ? postShippingAdviseFormApi
    : isDeliveryConfirmation
      ? postDeliveryConfirmationFormApi
      : isDeliveryForm
        ? postDeliveryInstructionFormApi
        : postSiFormApi;
  const loadOptions = isShippingAdvise
    ? getShippingAdviseOptionsApi
    : isDeliveryConfirmation
      ? getDeliveryConfirmationOptionsApi
      : isDeliveryForm
        ? getDeliveryInstructionOptionsApi
        : getSiFormOptionsApi;
  const saveForm = isShippingAdvise
    ? postShippingAdviseFormUpdateApi
    : isDeliveryConfirmation
      ? postDeliveryConfirmationFormUpdateApi
      : isDeliveryForm
        ? postDeliveryInstructionFormUpdateApi
        : postSiFormUpdateApi;
  const history = useHistory();
  const { id } = useParams();
  const toast = useToast();
  const {
    isOpen: isPdfPreviewOpen,
    onOpen: onPdfPreviewOpen,
    onClose: onPdfPreviewClose,
  } = useDisclosure();
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState(null);
  const [isPdfPreviewLoading, setIsPdfPreviewLoading] = useState(false);
  const pdfPreviewBlobUrlRef = useRef(null);
  const pdfPreviewIframeRef = useRef(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [shippingInstruction, setShippingInstruction] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isOptionsLoading, setIsOptionsLoading] = useState(false);
  const [siOptions, setSiOptions] = useState([]);
  const [soOptions, setSoOptions] = useState([]);
  const [diOptions, setDiOptions] = useState([]);
  const [sicOptions, setSicOptions] = useState([]);
  const [agentOptions, setAgentOptions] = useState([]);
  const [consigneeOptions, setConsigneeOptions] = useState([]);
  const [picOptions, setPicOptions] = useState([]);
  const [fromOptions, setFromOptions] = useState([]);
  const [shippedByOptions, setShippedByOptions] = useState([]);
  const [toOptions, setToOptions] = useState([]);
  const [deliveryToAtOptions, setDeliveryToAtOptions] = useState([]);
  const [optionsReloadToken, setOptionsReloadToken] = useState(0);
  const { ingestOptionsResponse, getDeleteSelectProps, getUpdateSelectProps } = useFormOptionDelete();
  const [masterPending, setMasterPending] = useState({
    shippedBy: null,
    from: null,
    to: null,
    pic: null,
    location: null,
    deliveryToAt: null,
  });
  const [savingMasterField, setSavingMasterField] = useState(null);
  const [isSiFormLoading, setIsSiFormLoading] = useState(false);
  const [selectedSiName, setSelectedSiName] = useState("");
  const [siFormId, setSiFormId] = useState(null);
  // Backend requires agent_cnee_id; keep last valid id even if UI is cleared
  const [requiredAgentCneeId, setRequiredAgentCneeId] = useState(null);
  const isApplyingFormRef = useRef(false);
  const headerUserEditedRef = useRef(false);
  const consignBlockUserEditedRef = useRef(false);
  const includeInLiasonWithUserControlledRef = useRef(false);
  const podDeliveryNoteUserEditedRef = useRef(false);
  const showPodDeliveryNoteUserControlledRef = useRef(false);
  const packedTotalsUserEditedRef = useRef(false);
  const isResettingRef = useRef(false);
  const lastSubmittedHeaderRef = useRef({
    to_be_shipped_by: "",
    from_text: "",
    to_text: "",
    deadline_text: "",
  });
  const lastSavedAutosaveRef = useRef({
    header: {},
    cneeText: null,
    podDeliveryNote: null,
    packed: {},
  });
  const lastDeliveryHeaderRef = useRef({ siNumber: "", soNumber: "" });
  // DI option id -> { soId, soName } from form options, so the SO shows as soon as a DI is picked.
  const diSoMapRef = useRef(new Map());

  // Color mode values
  const textColor = useColorModeValue("gray.700", "white");
  const bgColor = useColorModeValue("white", "gray.800");

  // Form state
  const [formData, setFormData] = useState(getInitialFormData);

  const MASTER_OPTION_CONFIG = {
    shippedBy: {
      valueKey: "shippedBy",
      idKey: "shippedById",
    },
    from: {
      valueKey: "from",
      idKey: "fromId",
    },
    to: {
      valueKey: "to",
      idKey: "toId",
    },
    pic: {
      valueKey: "picName",
      idKey: "pic",
    },
    location: {
      valueKey: "to",
      idKey: "toId",
    },
    deliveryToAt: {
      valueKey: "deliveryToAt",
      idKey: "deliveryToAtId",
    },
  };

  const resolveMasterOptionVariant = () => {
    if (isDeliveryLike) return "delivery";
    if (isShippingAdvise) return "advise";
    return "si";
  };

  const getPicDisplayName = () =>
    formData.picName || getOptionNameById(picOptions, formData.pic) || "";

  const getVesselDisplayName = () => resolveApiText(formData.vessel) || "-";

  const getDeliveryDiNumberDisplay = () => {
    if (!isDeliveryLike) return formData.jobNo || "";
    return (
      pickDeliveryDiLabel(
        getOptionNameById(diOptions, formData.siNo),
        formData.jobNo,
        selectedSiName
      ) || "-"
    );
  };

  const getDeliveryFormTitle = () => {
    const vesselLabel = resolveApiText(formData.vessel);
    if (isShippingAdvise) return `SHIPPING ADVISE FOR ${vesselLabel || "-"}`;
    if (isDeliveryConfirmation) return `DELIVERY CONFIRMATION FOR M/V ${vesselLabel || "-"}`;
    if (isDeliveryForm) return `POD / DELIVERY NOTE FOR MV ${vesselLabel || "-"}`;
    return `INSTRUCTION / CARGO MANIFEST FOR ${vesselLabel || "-"}`;
  };

  const getDeliveryToAtDisplayName = () =>
    formData.deliveryToAt || getOptionNameById(deliveryToAtOptions, formData.deliveryToAtId) || "";

  const getSavedMasterSelection = (fieldKey) => {
    const cfg = MASTER_OPTION_CONFIG[fieldKey];
    return {
      name: formData[cfg.valueKey] || "",
      id: formData[cfg.idKey],
    };
  };

  const isMasterOptionDirty = (fieldKey) => {
    const pending = masterPending[fieldKey];
    if (pending === null) return false;
    const saved = getSavedMasterSelection(fieldKey);
    return (
      String(pending.name ?? "").trim() !== String(saved.name ?? "").trim()
      || normalizeMasterOptionId(pending.id) !== normalizeMasterOptionId(saved.id)
    );
  };

  useEffect(() => {
    if (!isDeliveryLike) return;
    try {
      const stored = window.localStorage.getItem(liaisonCheckboxStorageKey);
      if (stored === "true" || stored === "false") {
        includeInLiasonWithUserControlledRef.current = true;
        setFormData((prev) => ({
          ...prev,
          includeInLiasonWith: stored === "true",
        }));
      }
    } catch (e) {
      console.error("Failed to restore liaison checkbox preference:", e);
    }
  }, [isDeliveryLike, liaisonCheckboxStorageKey]);

  // Cargo items
  const [cargoItems, setCargoItems] = useState([
    {
      id: 1,
      origin: "",
      warehouseId: "",
      supplier: "",
      poNumber: "",
      dg_un: "",
      boxes: 0,
      kg: 0,
      cbm: 0,
      lwh: "",
      vw: 0,
      stockItemId: "",
      awbNumber: "",
      siNumber: "",
    },
    {
      id: 2,
      origin: "",
      warehouseId: "",
      supplier: "",
      poNumber: "",
      dg_un: "",
      boxes: 0,
      kg: 0,
      cbm: 0,
      lwh: "",
      vw: 0,
      stockItemId: "",
      awbNumber: "",
      siNumber: "",
    },
  ]);

  // Calculate totals
  const totals = {
    boxes: cargoItems.reduce((sum, item) => sum + item.boxes, 0),
    kg: cargoItems.reduce((sum, item) => sum + item.kg, 0),
    cbm: cargoItems.reduce((sum, item) => sum + item.cbm, 0),
    vw: cargoItems.reduce((sum, item) => sum + item.vw, 0),
  };

  const deliverySiNumberDisplay = isDeliveryLike
    ? (
      resolveApiText(formData.siNumber) ||
      resolveMany2oneLabel(formData.siNumberId, siOptions) ||
      cargoItems.map((it) => resolveApiText(it.siNumber)).find(Boolean) ||
      lastDeliveryHeaderRef.current.siNumber ||
      ""
    )
    : formData.siNumber;

  const handleInputChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const [qSi, setQSi] = useState("");
  const [qSic, setQSic] = useState("");
  const [qDeliverySo, setQDeliverySo] = useState("");
  const [qAgent, setQAgent] = useState("");
  const [qCnee, setQCnee] = useState("");
  const [qShipBy, setQShipBy] = useState("");
  const [qPic, setQPic] = useState("");
  const [qFrom, setQFrom] = useState("");
  const [qTo, setQTo] = useState("");
  const [qDeliveryToAt, setQDeliveryToAt] = useState("");
  const getOptionNameById = (list, id) => {
    const match = Array.isArray(list) ? list.find((o) => Number(o.id) === Number(id)) : null;
    return match?.name ? String(match.name) : "";
  };
  const deliverySoNumberDisplay = isDeliveryLike
    ? resolveApiText(formData.soNo)
    : formData.soNo;
  const mergeSelectedIdOption = (prev, selectedId, selectedName, normalizedOptions) => {
    if (selectedId !== "" && Number.isFinite(Number(selectedId))) {
      const idNum = Number(selectedId);
      if (!normalizedOptions.some((o) => Number(o.id) === idNum)) {
        const keep = Array.isArray(prev) ? prev.find((o) => Number(o.id) === idNum) : null;
        if (keep) return [keep, ...normalizedOptions];
        if (selectedName && String(selectedName).trim() !== "") {
          return [{ id: idNum, name: String(selectedName) }, ...normalizedOptions];
        }
      }
    }
    return normalizedOptions;
  };
  const getTextOptionIdByValue = (list, value) => {
    if (!Array.isArray(list) || value == null) return null;
    const match = list.find((opt) => String(opt.name || "").toLowerCase() === String(value).trim().toLowerCase());
    if (!match || match.id == null || !Number.isFinite(Number(match.id))) return null;
    return Number(match.id);
  };
  const refreshFormOptions = () => setOptionsReloadToken((token) => token + 1);
  const handleDeletedPicOption = (option) => {
    setPicOptions((prev) => prev.filter((row) => Number(row.id) !== Number(option.id)));
    setFormData((prev) => (
      String(prev.pic) === String(option.id) ? { ...prev, pic: "", picName: "" } : prev
    ));
    setMasterPending((prev) => ({ ...prev, pic: null }));
    refreshFormOptions();
  };
  const handleUpdatedPicOption = (option, nextName) => {
    setPicOptions((prev) =>
      prev.map((row) => (Number(row.id) === Number(option.id) ? { ...row, name: String(nextName) } : row))
    );
    setFormData((prev) => (
      Number(prev.pic) === Number(option.id)
        ? { ...prev, picName: String(nextName) }
        : prev
    ));
    refreshFormOptions();
  };
  const handleDeletedFromOption = (option) => {
    setFromOptions((prev) => prev.filter((row) => Number(row.id) !== Number(option.id)));
    setFormData((prev) => (
      String(prev.from).toLowerCase() === String(option.name).toLowerCase()
        ? { ...prev, from: "", fromId: null }
        : prev
    ));
    setMasterPending((prev) => ({ ...prev, from: null }));
    refreshFormOptions();
  };
  const handleDeletedToOption = (option) => {
    setToOptions((prev) => prev.filter((row) => Number(row.id) !== Number(option.id)));
    setFormData((prev) => (
      String(prev.to).toLowerCase() === String(option.name).toLowerCase()
        ? { ...prev, to: "", toId: null }
        : prev
    ));
    setMasterPending((prev) => ({ ...prev, to: null }));
    refreshFormOptions();
  };
  const handleDeletedLocationOption = (option) => {
    setToOptions((prev) => prev.filter((row) => Number(row.id) !== Number(option.id)));
    setFormData((prev) => (
      String(prev.to).toLowerCase() === String(option.name).toLowerCase()
        ? { ...prev, to: "", toId: null }
        : prev
    ));
    setMasterPending((prev) => ({ ...prev, location: null }));
    refreshFormOptions();
  };
  const handleUpdatedLocationOption = (option, nextName) => {
    setToOptions((prev) =>
      prev.map((row) => (Number(row.id) === Number(option.id) ? { ...row, name: String(nextName) } : row))
    );
    setFormData((prev) => (
      Number(prev.toId) === Number(option.id)
        ? { ...prev, to: String(nextName) }
        : prev
    ));
    refreshFormOptions();
  };
  const handleDeletedDeliveryToAtOption = (option) => {
    setDeliveryToAtOptions((prev) => prev.filter((row) => Number(row.id) !== Number(option.id)));
    setFormData((prev) => (
      Number(prev.deliveryToAtId) === Number(option.id)
        ? { ...prev, deliveryToAt: "", deliveryToAtId: null }
        : prev
    ));
    setMasterPending((prev) => ({ ...prev, deliveryToAt: null }));
    refreshFormOptions();
  };
  const handleUpdatedDeliveryToAtOption = (option, nextName) => {
    setDeliveryToAtOptions((prev) =>
      prev.map((row) => (Number(row.id) === Number(option.id) ? { ...row, name: String(nextName) } : row))
    );
    setFormData((prev) => (
      Number(prev.deliveryToAtId) === Number(option.id)
        ? { ...prev, deliveryToAt: String(nextName) }
        : prev
    ));
    refreshFormOptions();
  };
  const handleDeletedShippedByOption = (option) => {
    setShippedByOptions((prev) => prev.filter((row) => Number(row.id) !== Number(option.id)));
    setFormData((prev) => (
      String(prev.shippedBy).toLowerCase() === String(option.name).toLowerCase()
        ? { ...prev, shippedBy: "", shippedById: null }
        : prev
    ));
    setMasterPending((prev) => ({ ...prev, shippedBy: null }));
    refreshFormOptions();
  };
  const handleUpdatedShippedByOption = (option, nextName) => {
    setShippedByOptions((prev) =>
      prev.map((row) => (Number(row.id) === Number(option.id) ? { ...row, name: String(nextName) } : row))
    );
    setFormData((prev) => (
      Number(prev.shippedById) === Number(option.id)
        ? { ...prev, shippedBy: String(nextName) }
        : prev
    ));
    refreshFormOptions();
  };
  const handleUpdatedFromOption = (option, nextName) => {
    setFromOptions((prev) =>
      prev.map((row) => (Number(row.id) === Number(option.id) ? { ...row, name: String(nextName) } : row))
    );
    setFormData((prev) => (
      Number(prev.fromId) === Number(option.id)
        ? { ...prev, from: String(nextName) }
        : prev
    ));
    refreshFormOptions();
  };
  const handleUpdatedToOption = (option, nextName) => {
    setToOptions((prev) =>
      prev.map((row) => (Number(row.id) === Number(option.id) ? { ...row, name: String(nextName) } : row))
    );
    setFormData((prev) => (
      Number(prev.toId) === Number(option.id)
        ? { ...prev, to: String(nextName) }
        : prev
    ));
    refreshFormOptions();
  };
  const saveMasterOption = async (fieldKey, pendingOverride = null) => {
    const pending = pendingOverride ?? masterPending[fieldKey];
    if (!pending) return;
    if (!pendingOverride && !isMasterOptionDirty(fieldKey)) return;

    try {
      setSavingMasterField(fieldKey);
      setIsSiFormLoading(true);
      const currentId = await ensureFormId();
      if (!isShippingAdvise && !currentId) return;

      const saved = getSavedMasterSelection(fieldKey);
      const optionsByField = {
        shippedBy: shippedByOptions,
        from: fromOptions,
        to: toOptions,
        pic: picOptions,
        location: toOptions,
        deliveryToAt: deliveryToAtOptions,
      };
      const isNewCreate = normalizeMasterOptionId(pending?.id) == null
        && String(pending?.name ?? "").trim() !== "";

      const payloadFields = buildMasterOptionFormSaveFields({
        fieldKey,
        text: pending?.name,
        selectedId: pending?.id,
        savedId: saved.id,
        options: optionsByField[fieldKey] || [],
        forceNew: Boolean(pendingOverride) || isNewCreate,
        variant: resolveMasterOptionVariant(),
      });

      const updated = await saveForm(buildSavePayloadWithId(currentId, payloadFields));
      if (updated?.id != null) setSiFormId(updated.id);
      applySiFormResponse(updated);
      lastSavedAutosaveRef.current.header = {
        ...lastSavedAutosaveRef.current.header,
        ...buildHeaderSnapshotFromApi(updated || {}),
      };
      setMasterPending((prev) => ({ ...prev, [fieldKey]: null }));
      refreshFormOptions();
    } catch (e) {
      console.error("Failed to save master option:", e);
      showFormSaveError(toast, e, "Failed to save form");
    } finally {
      setSavingMasterField(null);
      setIsSiFormLoading(false);
    }
  };
  const toNullIfEmpty = (value) => {
    const text = value == null ? "" : String(value).trim();
    return text === "" ? null : value;
  };
  const buildPodDeliveryNoteApiValue = (show, text) =>
    show ? String(text ?? "") : false;
  const buildHeaderSaveCandidate = (data) => {
    if (isShippingAdvise) {
      return {
        ...withOptionalFormIds({
          si_number_id: data.siNo,
          sic_number_id: data.sicNo,
        }),
        ...buildHeaderMasterOptionFields({
          data,
          savedHeader: lastSavedAutosaveRef.current.header,
          fromOptions,
          toOptions,
          variant: "advise",
          fields: ["from", "to"],
        }),
        awb_number: toNullIfEmpty(data.shippedBy),
        eta_text: formatDateForApi(data.deadline),
        date: formatDateForApi(data.date),
        transport_details: toNullIfEmpty(data.transportDetails),
      };
    }
    if (isDeliveryConfirmation) {
      return {
        ...withOptionalFormIds({
          di_number_id: data.siNo,
        }),
        in_liason_with: String(data.consignBlock ?? ""),
        pod_delivery_note: buildPodDeliveryNoteApiValue(
          data.showPodDeliveryNote,
          data.podDeliveryNote
        ),
        ...buildHeaderMasterOptionFields({
          data,
          savedHeader: lastSavedAutosaveRef.current.header,
          picOptions,
          toOptions,
          deliveryToAtOptions,
          variant: "delivery",
          fields: ["pic", "location", "deliveryToAt"],
        }),
        header_date: formatDateForApi(data.date),
        delivery_date: formatDateForApi(data.deadline),
      };
    }
    if (isDeliveryForm) {
      return {
        ...withOptionalFormIds({
          di_number_id: data.siNo,
        }),
        in_liason_with: String(data.consignBlock ?? ""),
        pod_delivery_note: buildPodDeliveryNoteApiValue(
          data.showPodDeliveryNote,
          data.podDeliveryNote
        ),
        ...buildHeaderMasterOptionFields({
          data,
          savedHeader: lastSavedAutosaveRef.current.header,
          picOptions,
          toOptions,
          deliveryToAtOptions,
          variant: "delivery",
          fields: ["pic", "location", "deliveryToAt"],
        }),
        header_date: formatDateForApi(data.date),
        deadline_text: formatDateForApi(data.deadline),
      };
    }
    return {
      ...withOptionalFormIds({
        si_number_id: data.siNo,
        sic_number_id: data.sicNo,
        header_pic_id:
          data.pic != null && data.pic !== "" && Number.isFinite(Number(data.pic)) && Number(data.pic) > 0
            ? Number(data.pic)
            : undefined,
      }),
      ...buildHeaderMasterOptionFields({
        data,
        savedHeader: lastSavedAutosaveRef.current.header,
        shippedByOptions,
        fromOptions,
        toOptions,
        variant: "si",
      }),
      deadline_text: formatDateForApi(data.deadline),
      header_date: formatDateForApi(data.date),
    };
  };
  const buildHeaderSnapshotFromApi = (form) => {
    if (!form) return {};
    if (isShippingAdvise) {
      return {
        si_number_id: toIdOrNull(form.si_number_id),
        sic_number_id: toIdOrNull(form.sic_number_id),
        siform_from_id: toIdOrNull(form.siform_from_id),
        siform_to_id: toIdOrNull(form.siform_to_id),
        from_text: toNullIfEmpty(form.from_text),
        to_text: toNullIfEmpty(form.to_text ?? form.destination_text),
        awb_number: toNullIfEmpty(form.awb_number ?? form.to_be_shipped_by),
        eta_text: formatDateForApi(form.eta_text),
        date: formatDateForApi(form.date),
        job_no: toNullIfEmpty(form.job_no),
        transport_details: toNullIfEmpty(form.transport_details),
      };
    }
    if (isDeliveryConfirmation) {
      return {
        di_number_id: toIdOrNull(form.di_number_id),
        in_liason_with:
          Object.prototype.hasOwnProperty.call(form, "in_liason_with") && form.in_liason_with !== false
            ? String(form.in_liason_with ?? "")
            : "",
        pod_delivery_note:
          Object.prototype.hasOwnProperty.call(form, "pod_delivery_note") && form.pod_delivery_note !== false
            ? String(form.pod_delivery_note ?? "")
            : false,
        si_number_id: toIdOrNull(form.si_number_id),
        so_number_id: toIdOrNull(form.so_number_id),
        so_number: toNullIfEmpty(form.so_number),
        header_pic_id: toIdOrNull(form.header_pic_id),
        header_date: formatDateForApi(form.header_date),
        delivery_date: formatDateForApi(form.delivery_date),
        delivery_to_at: toNullIfEmpty(form.delivery_to_at),
        delivery_to_at_id: toIdOrNull(form.delivery_to_at_id),
        siform_to_id: toIdOrNull(form.siform_to_id),
        location_text: toNullIfEmpty(form.location_text),
      };
    }
    if (isDeliveryForm) {
      return {
        di_number_id: toIdOrNull(form.di_number_id),
        si_number_id: toIdOrNull(form.si_number_id),
        so_number_id: toIdOrNull(form.so_number_id),
        so_number: toNullIfEmpty(form.so_number),
        in_liason_with:
          Object.prototype.hasOwnProperty.call(form, "in_liason_with") && form.in_liason_with !== false
            ? String(form.in_liason_with ?? "")
            : "",
        pod_delivery_note:
          Object.prototype.hasOwnProperty.call(form, "pod_delivery_note") && form.pod_delivery_note !== false
            ? String(form.pod_delivery_note ?? "")
            : false,
        header_pic_id: toIdOrNull(form.header_pic_id),
        header_date: formatDateForApi(form.header_date),
        deadline_text: formatDateForApi(form.deadline_text),
        delivery_to_at: toNullIfEmpty(form.delivery_to_at),
        delivery_to_at_id: toIdOrNull(form.delivery_to_at_id),
        siform_to_id: toIdOrNull(form.siform_to_id),
        location_text: toNullIfEmpty(form.location_text),
      };
    }
    return {
      si_number_id: toIdOrNull(form.si_number_id),
      sic_number_id: toIdOrNull(form.sic_number_id),
      si_shipped_by_id: toIdOrNull(form.si_shipped_by_id),
      siform_from_id: toIdOrNull(form.siform_from_id),
      siform_to_id: toIdOrNull(form.siform_to_id),
      from_text: toNullIfEmpty(form.from_text),
      to_text: toNullIfEmpty(form.to_text),
      to_be_shipped_by: toNullIfEmpty(form.to_be_shipped_by),
      deadline_text: formatDateForApi(form.deadline_text),
      header_pic_id: toIdOrNull(form.header_pic_id),
      header_date: formatDateForApi(form.header_date),
    };
  };
  const syncAutosaveSnapshotsFromApi = (form) => {
    if (!form) return;
    lastSavedAutosaveRef.current.header = buildHeaderSnapshotFromApi(form);
    const cneeRaw = isDeliveryLike
      ? (Object.prototype.hasOwnProperty.call(form, "in_liason_with") && form.in_liason_with !== false
        ? form.in_liason_with
        : "")
      : form.cnee_text;
    lastSavedAutosaveRef.current.cneeText = snapshotValue(cneeRaw);
    lastSavedAutosaveRef.current.podDeliveryNote = isDeliveryLike
      ? snapshotValue(
        Object.prototype.hasOwnProperty.call(form, "pod_delivery_note") && form.pod_delivery_note !== false
          ? String(form.pod_delivery_note ?? "")
          : false
      )
      : null;
    const packedAsSnapshot =
      form.packed_as && typeof form.packed_as === "object" ? form.packed_as : null;
    lastSavedAutosaveRef.current.packed = {
      total_packed_quantity: Number(
        form.total_packed_quantity ?? form.total_boxes ?? packedAsSnapshot?.boxes ?? 0
      ),
      total_packed_weight: Number(
        form.total_packed_weight ?? form.total_kgs ?? packedAsSnapshot?.kg ?? 0
      ),
      total_packed_vw: Number(form.total_packed_vw || 0),
    };
  };
  const getStickyConsigneeId = () => {
    if (isDeliveryLike) return null;
    if (formData.selectConsignee != null && formData.selectConsignee !== "" && Number.isFinite(Number(formData.selectConsignee))) {
      return Number(formData.selectConsignee);
    }
    if (requiredAgentCneeId != null && Number.isFinite(Number(requiredAgentCneeId))) {
      return Number(requiredAgentCneeId);
    }
    return null;
  };
  const getStickyAgentId = () => {
    if (isDeliveryLike) return null;
    if (formData.selectAgent != null && formData.selectAgent !== "" && Number.isFinite(Number(formData.selectAgent))) {
      return Number(formData.selectAgent);
    }
    return null;
  };

  const blankCargoRows = () => ([
    {
      id: 1,
      origin: "",
      warehouseId: "",
      supplier: "",
      poNumber: "",
      dg_un: "",
      boxes: 0,
      kg: 0,
      cbm: 0,
      lwh: "",
      vw: 0,
      stockItemId: "",
      awbNumber: "",
      siNumber: "",
    },
    {
      id: 2,
      origin: "",
      warehouseId: "",
      supplier: "",
      poNumber: "",
      dg_un: "",
      boxes: 0,
      kg: 0,
      cbm: 0,
      lwh: "",
      vw: 0,
      stockItemId: "",
      awbNumber: "",
      siNumber: "",
    },
  ]);

  const applySiFormResponse = (form, { lockedConsigneeId, lockedSiId, lockedAgentId } = {}) => {
    if (!form) return;
    isApplyingFormRef.current = true;
    setMasterPending({ shippedBy: null, from: null, to: null, pic: null, location: null, deliveryToAt: null });
    setSiFormId(form.id ?? null);

    const countryName =
      form.country_id && typeof form.country_id === "object" ? (form.country_id.name || "") : "";

    const consigneeId =
      form.agent_cnee_id && typeof form.agent_cnee_id === "object" ? form.agent_cnee_id.id : "";
    const consigneeName =
      form.agent_cnee_id && typeof form.agent_cnee_id === "object"
        ? (form.agent_cnee_id.name || "")
        : "";
    const agentId =
      form.agent_id && typeof form.agent_id === "object"
        ? form.agent_id.id
        : form.agent_id != null && form.agent_id !== false && form.agent_id !== ""
          ? form.agent_id
          : form.agent_partner_id && typeof form.agent_partner_id === "object"
            ? form.agent_partner_id.id
            : form.agent_partner_id != null && form.agent_partner_id !== false && form.agent_partner_id !== ""
              ? form.agent_partner_id
              : "";
    const agentName =
      form.agent_id && typeof form.agent_id === "object"
        ? (form.agent_id.name || "")
        : form.agent_partner_id && typeof form.agent_partner_id === "object"
          ? (form.agent_partner_id.name || "")
          : "";

    const siId =
      isDeliveryLike
        ? (form.di_number_id && typeof form.di_number_id === "object" ? form.di_number_id.id : (form.di_number_id ?? ""))
        : (form.si_number_id && typeof form.si_number_id === "object" ? form.si_number_id.id : "");
    const resolvedDiName = isDeliveryLike
      ? resolveDiNumberLabel(form, diOptions, lockedSiId ?? siId)
      : "";
    const siName =
      isDeliveryLike
        ? resolvedDiName
        : (form.si_number_id && typeof form.si_number_id === "object" ? (form.si_number_id.name || "") : "");
    const sicId =
      !isDeliveryLike
        ? (form.sic_number_id && typeof form.sic_number_id === "object" ? form.sic_number_id.id : "")
        : "";
    const sicName =
      !isDeliveryLike
        ? (form.sic_number_id && typeof form.sic_number_id === "object" ? (form.sic_number_id.name || "") : "")
        : "";
    const shippedByName =
      form.to_be_shipped_by && form.to_be_shipped_by !== false
        ? String(form.to_be_shipped_by)
        : form.si_shipped_by_id && typeof form.si_shipped_by_id === "object" && form.si_shipped_by_id.name
          ? String(form.si_shipped_by_id.name)
          : "";
    const fromName =
      form.from_text && form.from_text !== false
        ? String(form.from_text)
        : form.siform_from_id && typeof form.siform_from_id === "object" && form.siform_from_id.name
          ? String(form.siform_from_id.name)
          : "";
    const toName =
      form.to_text && form.to_text !== false
        ? String(form.to_text)
        : form.siform_to_id && typeof form.siform_to_id === "object" && form.siform_to_id.name
          ? String(form.siform_to_id.name)
          : "";

    const hasInLiasonWithField = Object.prototype.hasOwnProperty.call(form, "in_liason_with");
    const cneeTextOnly = isDeliveryLike
      ? (hasInLiasonWithField && form.in_liason_with !== false ? String(form.in_liason_with ?? "") : "")
      : (form.cnee_text && form.cnee_text !== false ? String(form.cnee_text) : "");
    const includeInLiasonWith = isDeliveryLike
      ? (hasInLiasonWithField ? form.in_liason_with !== false : false)
      : false;
    const hasPodDeliveryNoteField = Object.prototype.hasOwnProperty.call(form, "pod_delivery_note");
    const podDeliveryNoteText = isDeliveryLike
      ? (hasPodDeliveryNoteField && form.pod_delivery_note !== false
        ? String(form.pod_delivery_note ?? "")
        : "")
      : "";
    const showPodDeliveryNote = isDeliveryLike
      ? (hasPodDeliveryNoteField ? form.pod_delivery_note !== false : false)
      : false;
    const stockList = Array.isArray(form.stock_list) ? form.stock_list : [];
    const headerSiFromStock = stockList
      .map((it) => (it.si_number != null && it.si_number !== false ? String(it.si_number).trim() : ""))
      .find((value) => value !== "") || "";
    const resolvedDeliverySiNumber = isDeliveryLike
      ? resolveDeliveryHeaderText({
        form,
        textKey: "si_number",
        idKey: "si_number_id",
        options: siOptions,
        prevValue: "",
        extraFallback: headerSiFromStock,
      })
      : "";
    const resolvedDeliverySoNumber = isDeliveryLike
      ? resolveDeliveryHeaderText({
        form,
        textKey: "so_number",
        idKey: "so_number_id",
        options: soOptions,
        prevValue: "",
        extraFallback: resolveMany2oneLabel(form.job_ref_id, soOptions),
      })
      : "";
    if (isDeliveryLike) {
      lastDeliveryHeaderRef.current = {
        siNumber: resolvedDeliverySiNumber,
        soNumber: resolvedDeliverySoNumber,
      };
    }
    const stockTotals = {
      quantity: stockList.reduce((sum, it) => sum + Number(it?.boxes || 0), 0),
      weight: stockList.reduce((sum, it) => sum + Number(it?.kg ?? it?.weight_kg ?? 0), 0),
      vw: stockList.reduce((sum, it) => sum + Number(it?.vw ?? it?.ww ?? 0), 0),
    };
    const packedAs =
      form.packed_as && typeof form.packed_as === "object"
        ? form.packed_as
        : null;
    const packedQtyValue =
      form.total_packed_quantity != null &&
        form.total_packed_quantity !== false &&
        form.total_packed_quantity !== ""
        ? form.total_packed_quantity
        : form.total_boxes != null &&
          form.total_boxes !== false &&
          form.total_boxes !== ""
          ? form.total_boxes
          : packedAs?.boxes;
    const packedWeightValue =
      form.total_packed_weight != null &&
        form.total_packed_weight !== false &&
        form.total_packed_weight !== ""
        ? form.total_packed_weight
        : form.total_kgs != null &&
          form.total_kgs !== false &&
          form.total_kgs !== ""
          ? form.total_kgs
          : packedAs?.kg;
    const hasPackedQty =
      packedQtyValue != null &&
      packedQtyValue !== false &&
      packedQtyValue !== "";
    const hasPackedWeight =
      packedWeightValue != null &&
      packedWeightValue !== false &&
      packedWeightValue !== "";
    const hasPackedVw =
      form.total_packed_vw != null &&
      form.total_packed_vw !== false &&
      form.total_packed_vw !== "";
    const hasTotalVw =
      form.total_vw != null &&
      form.total_vw !== false &&
      form.total_vw !== "";
    packedTotalsUserEditedRef.current = isDeliveryConfirmation
      ? Boolean(hasPackedQty || hasPackedWeight)
      : Boolean(hasPackedQty || hasPackedWeight || hasPackedVw);

    const resolvedPicId = (() => {
      const fromHeaderPicIdObj =
        form.header_pic_id && typeof form.header_pic_id === "object" ? form.header_pic_id.id : null;
      const fromHeaderPicObj =
        form.header_pic && typeof form.header_pic === "object" ? form.header_pic.id : null;
      const fromHeaderPicId =
        fromHeaderPicIdObj != null
          ? fromHeaderPicIdObj
          : form.header_pic_id != null && form.header_pic_id !== false && form.header_pic_id !== ""
            ? form.header_pic_id
            : fromHeaderPicObj != null
              ? fromHeaderPicObj
              : form.header_pic != null && form.header_pic !== false && form.header_pic !== ""
                ? form.header_pic
                : "";
      if (Number.isFinite(Number(fromHeaderPicId))) return String(Number(fromHeaderPicId));

      // Fallback: if backend returns PIC name only, resolve against loaded options.
      const fromHeaderPicName =
        form.header_pic && typeof form.header_pic === "object"
          ? form.header_pic.name
          : typeof form.header_pic === "string"
            ? form.header_pic
            : "";
      if (fromHeaderPicName) {
        const match = picOptions.find((opt) => String(opt.name) === String(fromHeaderPicName));
        if (match?.id != null) return String(match.id);
      }
      return "";
    })();
    const resolvedPicName = (() => {
      if (form.header_pic && typeof form.header_pic === "object" && form.header_pic.name) {
        return String(form.header_pic.name);
      }
      const match =
        resolvedPicId !== ""
          ? picOptions.find((opt) => String(opt.id) === String(resolvedPicId))
          : null;
      return match?.name ? String(match.name) : "";
    })();
    const resolvedDeliveryToAtId = (() => {
      if (!isDeliveryLike) return null;
      const fromIdObj =
        form.delivery_to_at_id && typeof form.delivery_to_at_id === "object"
          ? form.delivery_to_at_id.id
          : null;
      const fromValueObj =
        form.delivery_to_at && typeof form.delivery_to_at === "object"
          ? form.delivery_to_at.id
          : null;
      const rawId =
        fromIdObj != null
          ? fromIdObj
          : form.delivery_to_at_id != null && form.delivery_to_at_id !== false && form.delivery_to_at_id !== ""
            ? form.delivery_to_at_id
            : fromValueObj != null
              ? fromValueObj
              : null;
      if (rawId != null && Number.isFinite(Number(rawId))) return Number(rawId);
      return null;
    })();
    const resolvedDeliveryToAtName = (() => {
      if (!isDeliveryLike) return "";
      if (form.delivery_to_at && typeof form.delivery_to_at === "object" && form.delivery_to_at.name) {
        return String(form.delivery_to_at.name);
      }
      if (form.delivery_to_at != null && form.delivery_to_at !== false && typeof form.delivery_to_at === "string") {
        return String(form.delivery_to_at);
      }
      if (resolvedDeliveryToAtId != null) {
        return getOptionNameById(deliveryToAtOptions, resolvedDeliveryToAtId);
      }
      return "";
    })();

    setFormData((prev) => ({
      ...prev,
      vessel: Object.prototype.hasOwnProperty.call(form, "vessel_name") ||
        Object.prototype.hasOwnProperty.call(form, "vessel_id") ||
        stockList.length > 0
        ? resolveVesselDisplayName(form, stockList)
        : prev.vessel,
      // header card mapping by form type
      deliveryToAt: isDeliveryLike ? resolvedDeliveryToAtName : "",
      deliveryToAtId: isDeliveryLike ? resolvedDeliveryToAtId : null,
      siNo: isDeliveryLike
        ? (lockedSiId ?? (form.di_number_id && typeof form.di_number_id === "object" ? form.di_number_id.id : (form.di_number_id ?? ""))) ?? ""
        : (lockedSiId ?? siId) ?? "",
      sicNo:
        !isDeliveryLike
          ? (form.sic_number_id && typeof form.sic_number_id === "object"
            ? form.sic_number_id.id
            : (form.sic_number_id ?? ""))
          : "",
      jobNo: isShippingAdvise
        ? (form.job_no != null && form.job_no !== false
          ? String(form.job_no)
          : form.sic_number != null && form.sic_number !== false
            ? String(form.sic_number)
            : "")
        : isDeliveryLike
          ? String(resolvedDiName || "")
          : (form.job_no && form.job_no !== false ? String(form.job_no) : ""),
      soNo: isDeliveryLike
        ? resolveDeliveryHeaderText({
          form,
          textKey: "so_number",
          idKey: "so_number_id",
          options: soOptions,
          prevValue: prev.soNo,
          extraFallback: resolveMany2oneLabel(form.job_ref_id, soOptions),
        })
        : prev.soNo,
      soNumberId: isDeliveryLike ? toIdOrNull(form.so_number_id) : prev.soNumberId,
      clientCaseInvoiceRef: isDeliveryLike
        ? resolveApiText(form.client_case_invoice_ref)
        : prev.clientCaseInvoiceRef,
      siNumber: isDeliveryLike
        ? resolveDeliveryHeaderText({
          form,
          textKey: "si_number",
          idKey: "si_number_id",
          options: siOptions,
          prevValue: prev.siNumber,
          extraFallback: headerSiFromStock,
        })
        : prev.siNumber,
      siNumberId: isDeliveryLike ? toIdOrNull(form.si_number_id) : prev.siNumberId,
      shippedBy: isShippingAdvise
        ? (form.awb_number != null && form.awb_number !== false
          ? String(form.awb_number)
          : form.to_be_shipped_by != null && form.to_be_shipped_by !== false
            ? String(form.to_be_shipped_by)
            : "")
        : (shippedByName ||
          (form.si_shipped_by_id != null && form.si_shipped_by_id !== false && form.si_shipped_by_id !== ""
            ? (getOptionNameById(shippedByOptions, form.si_shipped_by_id) || String(form.si_shipped_by_id))
            : String(lastSubmittedHeaderRef.current.to_be_shipped_by || ""))),
      shippedById: isShippingAdvise
        ? null
        : (form.si_shipped_by_id && typeof form.si_shipped_by_id === "object" && form.si_shipped_by_id.id != null
          ? Number(form.si_shipped_by_id.id)
          : form.si_shipped_by_id != null && form.si_shipped_by_id !== false && form.si_shipped_by_id !== ""
            ? (Number.isFinite(Number(form.si_shipped_by_id)) ? Number(form.si_shipped_by_id) : null)
            : null),
      from: isShippingAdvise
        ? (form.from_text != null && form.from_text !== false ? String(form.from_text) : "")
        : (fromName ||
          (form.siform_from_id != null && form.siform_from_id !== false && form.siform_from_id !== ""
            ? (getOptionNameById(fromOptions, form.siform_from_id) || String(form.siform_from_id))
            : String(lastSubmittedHeaderRef.current.from_text || ""))),
      fromId:
        form.siform_from_id && typeof form.siform_from_id === "object" && form.siform_from_id.id != null
          ? Number(form.siform_from_id.id)
          : form.siform_from_id != null && form.siform_from_id !== false && form.siform_from_id !== ""
            ? (Number.isFinite(Number(form.siform_from_id)) ? Number(form.siform_from_id) : null)
            : null,
      to: isShippingAdvise
        ? (form.to_text != null && form.to_text !== false
          ? String(form.to_text)
          : form.destination_text != null && form.destination_text !== false
            ? String(form.destination_text)
            : "")
        : isDeliveryLike
          ? (form.location_text != null && form.location_text !== false
            ? String(form.location_text)
            : toName)
          : (toName ||
            (form.siform_to_id != null && form.siform_to_id !== false && form.siform_to_id !== ""
              ? (getOptionNameById(toOptions, form.siform_to_id) || String(form.siform_to_id))
              : String(lastSubmittedHeaderRef.current.to_text || ""))),
      toId:
        form.siform_to_id && typeof form.siform_to_id === "object" && form.siform_to_id.id != null
          ? Number(form.siform_to_id.id)
          : form.siform_to_id != null && form.siform_to_id !== false && form.siform_to_id !== ""
            ? (Number.isFinite(Number(form.siform_to_id)) ? Number(form.siform_to_id) : null)
            : null,
      deadline: formatIsoToDisplayDate(
        isShippingAdvise
          ? (form.eta_text != null && form.eta_text !== false ? String(form.eta_text) : "")
          : isDeliveryConfirmation
            ? (form.delivery_date != null && form.delivery_date !== false
              ? String(form.delivery_date)
              : form.deadline_text != null && form.deadline_text !== false
                ? String(form.deadline_text)
                : "")
            : isDeliveryForm
              ? (form.deadline_text != null && form.deadline_text !== false ? String(form.deadline_text) : "")
              : (form.deadline_text && form.deadline_text !== false
                ? String(form.deadline_text)
                : String(lastSubmittedHeaderRef.current.deadline_text || ""))
      ),
      pic: isShippingAdvise
        ? ""
        : isDeliveryLike
          ? resolvedPicId
          : resolvedPicId,
      picName: isShippingAdvise ? "" : resolvedPicName,
      date: formatIsoToDisplayDate(
        isShippingAdvise
          ? (form.date != null && form.date !== false && String(form.date).trim() !== ""
            ? String(form.date)
            : "")
          : isDeliveryLike
            ? (form.header_date != null && form.header_date !== false && String(form.header_date).trim() !== ""
              ? String(form.header_date)
              : "")
            : (form.header_date && form.header_date !== false ? String(form.header_date) : "")
      ),
      totalPackedQuantity: hasPackedQty ? Number(packedQtyValue) : stockTotals.quantity,
      totalPackedWeight: hasPackedWeight ? Number(packedWeightValue) : stockTotals.weight,
      totalPackedVw: hasPackedVw ? Number(form.total_packed_vw) : stockTotals.vw,
      totalVw: hasTotalVw ? Number(form.total_vw) : stockTotals.vw,
      transportDetails:
        isShippingAdvise && form.transport_details && form.transport_details !== false
          ? String(form.transport_details)
          : "",

      // consign block + consignee id
      consignBlock:
        isDeliveryLike && !hasInLiasonWithField
          ? prev.consignBlock
          : cneeTextOnly,
      selectAgent: (() => {
        const fromForm =
          agentId !== "" && agentId != null && agentId !== false ? String(agentId) : "";
        if (fromForm) return fromForm;
        if (lockedAgentId != null && lockedAgentId !== "" && lockedAgentId !== false) {
          return String(lockedAgentId);
        }
        return "";
      })(),
      selectConsignee: (lockedConsigneeId ?? consigneeId) ?? "",

      // consignee detail fields
      company: form.company && form.company !== false ? String(form.company) : "",
      consigneeAddress1: form.address1 && form.address1 !== false ? String(form.address1) : "",
      consigneeAddress2: form.address2 && form.address2 !== false ? String(form.address2) : "",
      consigneePostcode: form.postcode && form.postcode !== false ? String(form.postcode) : "",
      consigneeCity: form.city && form.city !== false ? String(form.city) : "",
      consigneeCountry: countryName,
      regNo: form.reg_no && form.reg_no !== false ? String(form.reg_no) : "",
      consigneeEmail: form.email1 && form.email1 !== false ? String(form.email1) : "",
      consigneePhone: form.phone1 && form.phone1 !== false ? String(form.phone1) : "",
      consigneePhone2: form.phone2 && form.phone2 !== false ? String(form.phone2) : "",
      web: form.web && form.web !== false ? String(form.web) : "",
      cneeText: form.cnee_text && form.cnee_text !== false ? String(form.cnee_text) : "",
      agentsPIC: form.agents_pic && form.agents_pic !== false ? String(form.agents_pic) : "",
      warnings: form.warnings && form.warnings !== false ? String(form.warnings) : "",
      includeInLiasonWith:
        isDeliveryLike
          ? (includeInLiasonWithUserControlledRef.current
            ? prev.includeInLiasonWith
            : (!hasInLiasonWithField ? prev.includeInLiasonWith : includeInLiasonWith))
          : false,
      podDeliveryNote:
        isDeliveryLike && !hasPodDeliveryNoteField
          ? prev.podDeliveryNote
          : podDeliveryNoteText,
      showPodDeliveryNote:
        isDeliveryLike
          ? (showPodDeliveryNoteUserControlledRef.current
            ? prev.showPodDeliveryNote
            : (!hasPodDeliveryNoteField ? prev.showPodDeliveryNote : showPodDeliveryNote))
          : false,
    }));

    // Keep selected agent visible in the dropdown even before options list refreshes.
    if (agentId !== "" && Number.isFinite(Number(agentId)) && agentName) {
      setAgentOptions((prev) => {
        const exists = Array.isArray(prev) && prev.some((o) => Number(o.id) === Number(agentId));
        if (exists) return prev;
        return [...(Array.isArray(prev) ? prev : []), { id: Number(agentId), name: String(agentName) }];
      });
    }
    // Keep selected DI/SI number visible even when options are paged/filtered.
    if (siId !== "" && Number.isFinite(Number(siId)) && siName) {
      const mergeSelected = (prev) => {
        const exists = Array.isArray(prev) && prev.some((o) => Number(o.id) === Number(siId));
        if (exists) return prev;
        return [...(Array.isArray(prev) ? prev : []), { id: Number(siId), name: String(siName) }];
      };
      if (isDeliveryLike) {
        setDiOptions(mergeSelected);
      } else {
        setSiOptions(mergeSelected);
      }
    }
    if (isDeliveryLike) {
      const siNumberIdVal = toIdOrNull(form.si_number_id);
      const siNumberLabel = resolvedDeliverySiNumber;
      if (siNumberIdVal && siNumberLabel) {
        setSiOptions((prev) => {
          const exists = Array.isArray(prev) && prev.some((o) => Number(o.id) === Number(siNumberIdVal));
          if (exists) return prev;
          return [...(Array.isArray(prev) ? prev : []), { id: Number(siNumberIdVal), name: String(siNumberLabel) }];
        });
      } else if (resolveApiText(form.si_number)) {
        setSiOptions((prev) => {
          const label = String(form.si_number);
          const exists = Array.isArray(prev) && prev.some((o) => String(o.name) === label);
          if (exists) return prev;
          return [...(Array.isArray(prev) ? prev : []), { id: siNumberIdVal ?? label, name: label }];
        });
      }
      const soNumberIdVal = toIdOrNull(form.so_number_id);
      const soNumberLabel = resolvedDeliverySoNumber;
      if (soNumberIdVal && soNumberLabel) {
        setSoOptions((prev) => {
          const exists = Array.isArray(prev) && prev.some((o) => Number(o.id) === Number(soNumberIdVal));
          if (exists) return prev;
          return [...(Array.isArray(prev) ? prev : []), { id: Number(soNumberIdVal), name: String(soNumberLabel) }];
        });
      } else if (resolveApiText(form.so_number) || resolveApiText(form.job_no)) {
        const label = resolveApiText(form.so_number) || resolveApiText(form.job_no);
        setSoOptions((prev) => {
          const exists = Array.isArray(prev) && prev.some((o) => String(o.name) === label);
          if (exists) return prev;
          return [...(Array.isArray(prev) ? prev : []), { id: soNumberIdVal ?? label, name: label }];
        });
      }
    }
    if (sicId !== "" && Number.isFinite(Number(sicId)) && sicName) {
      setSicOptions((prev) => {
        const exists = Array.isArray(prev) && prev.some((o) => Number(o.id) === Number(sicId));
        if (exists) return prev;
        return [...(Array.isArray(prev) ? prev : []), { id: Number(sicId), name: String(sicName) }];
      });
    }
    // Keep selected consignee visible even when cnee options are scoped by agent/query.
    if (consigneeId !== "" && Number.isFinite(Number(consigneeId)) && consigneeName) {
      setConsigneeOptions((prev) => {
        const exists = Array.isArray(prev) && prev.some((o) => Number(o.id) === Number(consigneeId));
        if (exists) return prev;
        return [...(Array.isArray(prev) ? prev : []), { id: Number(consigneeId), name: String(consigneeName) }];
      });
    }
    // Keep selected PIC visible if backend returns it in form payload only.
    if (resolvedPicId !== "" && Number.isFinite(Number(resolvedPicId)) && resolvedPicName) {
      setPicOptions((prev) => {
        const exists = Array.isArray(prev) && prev.some((o) => Number(o.id) === Number(resolvedPicId));
        if (exists) return prev;
        return [...(Array.isArray(prev) ? prev : []), { id: Number(resolvedPicId), name: String(resolvedPicName) }];
      });
    }
    if (isDeliveryLike && resolvedDeliveryToAtId != null && resolvedDeliveryToAtName) {
      setDeliveryToAtOptions((prev) => {
        const exists = Array.isArray(prev) && prev.some((o) => Number(o.id) === Number(resolvedDeliveryToAtId));
        if (exists) return prev;
        return [
          ...(Array.isArray(prev) ? prev : []),
          { id: Number(resolvedDeliveryToAtId), name: String(resolvedDeliveryToAtName) },
        ];
      });
    }

    setSelectedSiName(isDeliveryLike ? (resolvedDiName ? String(resolvedDiName) : "") : (siName ? String(siName) : ""));
    if (consigneeId) setRequiredAgentCneeId(Number(consigneeId));

    const mapped = stockList.map((it, idx) => {
      const supplierName =
        it.supplier && typeof it.supplier === "object" && it.supplier.name != null
          ? String(it.supplier.name)
          : it.supplier_id && typeof it.supplier_id === "object" && it.supplier_id.name != null
            ? String(it.supplier_id.name)
            : typeof it.supplier === "string"
              ? it.supplier
              : "";
      const originVal = isDeliveryLike
        ? (it.from != null && it.from !== false ? String(it.from) : "")
        : it.from != null && it.from !== false
          ? String(it.from)
          : it.from_si_advise != null && it.from_si_advise !== false
            ? String(it.from_si_advise)
            : (it.origin != null && it.origin !== false ? String(it.origin) : "");
      const warehouseLines = getWarehouseDisplayText(it);
      const warehouseId = warehouseLines.split(/\r?\n/).filter(Boolean).join(", ");
      const lwhVal = it.lwh != null && it.lwh !== false ? String(it.lwh) : "";
      const stockIdRaw = it.stock_item_id;
      const stockItemId =
        stockIdRaw != null && stockIdRaw !== false ? String(stockIdRaw) : "";
      return {
        id: it.id ?? idx + 1,
        origin: originVal,
        warehouseId,
        warehouseLines,
        warehouseIds: normalizeWarehousesFromStock(it).map((w) => w.id).filter((id) => id != null),
        supplier: supplierName,
        awbNumber: isDeliveryLike
          ? (it.awb != null && it.awb !== false ? String(it.awb) : "")
          : it.awb_number != null && it.awb_number !== false
            ? String(it.awb_number)
            : it.awb_si_advise != null && it.awb_si_advise !== false
              ? String(it.awb_si_advise)
              : it.awb != null && it.awb !== false
                ? String(it.awb)
                : "",
        siNumber:
          isDeliveryLike && it.si_number != null && it.si_number !== false
            ? String(it.si_number)
            : "",
        poNumber: resolveCargoPoNumber(it),
        dg_un:
          it.dg_un != null && it.dg_un !== false
            ? String(it.dg_un)
            : it.dgUn != null && it.dgUn !== false
              ? String(it.dgUn)
              : it.dg_un_number != null && it.dg_un_number !== false
                ? String(it.dg_un_number)
                : "",
        boxes: Number(it.boxes || 0),
        boxesRaw: it.boxes != null && it.boxes !== false ? String(it.boxes) : "",
        kg: Number(it.kg ?? it.weight_kg ?? 0),
        kgRaw:
          it.kg != null && it.kg !== false
            ? String(it.kg)
            : it.weight_kg != null && it.weight_kg !== false
              ? String(it.weight_kg)
              : "",
        cbm: Number(it.cbm || 0),
        cbmRaw: it.cbm != null && it.cbm !== false ? String(it.cbm) : "",
        lwh: lwhVal,
        vw: Number(it.vw ?? it.ww ?? 0),
        vwRaw:
          it.vw != null && it.vw !== false
            ? String(it.vw)
            : it.ww != null && it.ww !== false
              ? String(it.ww)
              : "",
        stockItemId,
      };
    });

    setCargoItems(mapped.length ? mapped : blankCargoRows());
    syncAutosaveSnapshotsFromApi(form);
    consignBlockUserEditedRef.current = false;
    podDeliveryNoteUserEditedRef.current = false;
    // allow autosave effects after this render flushes
    setTimeout(() => {
      isApplyingFormRef.current = false;
    }, 0);
  };

  const ensureFormId = async () => {
    if (siFormId) return siFormId;
    const latest = await loadFormLatest({ latest_only: true });
    const id = latest?.id ?? null;
    if (id) setSiFormId(id);
    return id;
  };

  /** Shipping Advise may omit id so backend updates latest record. */
  const buildDiNumberChangePayload = (diId) => {
    const payload = { di_number_id: Number(diId) };
    if (consignBlockUserEditedRef.current) {
      payload.in_liason_with = String(formData.consignBlock ?? "");
    } else {
      payload.in_liason_with = "";
    }
    return payload;
  };

  const buildSavePayloadWithId = (currentId, fields) => {
    const normalizedFields = { ...(fields || {}) };
    if (
      isDeliveryLike &&
      !Object.prototype.hasOwnProperty.call(normalizedFields, "in_liason_with") &&
      !Object.prototype.hasOwnProperty.call(normalizedFields, "di_number_id")
    ) {
      normalizedFields.in_liason_with = String(formData.consignBlock ?? "");
    }
    if (isShippingAdvise) {
      if (currentId != null && currentId !== "") {
        return { id: Number(currentId), ...normalizedFields };
      }
      return { ...normalizedFields };
    }
    return { id: Number(currentId), ...normalizedFields };
  };

  useEffect(() => {
    let cancelled = false;
    const timeoutId = setTimeout(async () => {
      try {
        setIsOptionsLoading(true);
        const optionsParams = {
          page: 1,
          page_size: 200,
          q_to: qTo,
          q_cnee: qCnee,
          q_agent: qAgent,
          agent_id: formData.selectAgent || undefined,
        };
        if (isDeliveryLike) {
          optionsParams.q_di = qSi;
          optionsParams.q_pic = isDeliveryLike ? qPic : qShipBy;
          optionsParams.q_delivery_to_at = qDeliveryToAt;
          if (isDeliveryLike) {
            optionsParams.q_so = qDeliverySo;
          }
        } else {
          optionsParams.q_si = qSi;
          optionsParams.q_sic = qSic;
          optionsParams.q_from = qFrom;
        }
        if (!isDeliveryLike) {
          optionsParams.q_ship_by = qShipBy;
        }
        const data = await loadOptions(optionsParams);
        if (cancelled) return;
        ingestOptionsResponse(data);

        const result = data?.result && typeof data.result === "object" ? data.result : data;
        const optionsSource =
          result?.data && typeof result.data === "object"
            ? result.data
            : data?.data && typeof data.data === "object"
              ? data.data
              : result;
        const diNos = Array.isArray(optionsSource?.di_number_options)
          ? optionsSource.di_number_options
          : [];
        const siNos = Array.isArray(optionsSource?.si_number_options)
          ? optionsSource.si_number_options
          : [];
        const soNos = Array.isArray(optionsSource?.so_number_options)
          ? optionsSource.so_number_options
          : [];
        const sicNos = Array.isArray(optionsSource?.sic_number_options)
          ? optionsSource.sic_number_options
          : [];
        const agents = Array.isArray(optionsSource?.agent_options) ? optionsSource.agent_options : [];
        const consignees = Array.isArray(optionsSource?.cnee_options) ? optionsSource.cnee_options : [];
        const pics = Array.isArray(optionsSource?.pic_options)
          ? optionsSource.pic_options
          : Array.isArray(optionsSource?.pics)
            ? optionsSource.pics
            : [];

        const normalizeOptions = (arr) =>
          arr
            .filter((x) => x && x.name) // filters out name:false and empty
            .map((x) => ({ id: Number(x.id), name: String(x.name) }))
            .filter((x) => Number.isFinite(x.id));
        const extractOptionArray = (raw) => {
          if (Array.isArray(raw)) return raw;
          if (!raw || typeof raw !== "object") return [];
          const candidate = raw.options || raw.items || raw.records || raw.data || raw.results || raw.list || raw.rows;
          return Array.isArray(candidate) ? candidate : [];
        };
        const normalizeTextOptions = (raw) => {
          const arr = extractOptionArray(raw);
          if (!Array.isArray(arr)) return [];
          const normalized = arr
            .map((x, idx) => {
              if (typeof x === "string") return { id: null, name: x.trim(), key: `txt-${idx}-${x.trim()}` };
              if (x && typeof x === "object") {
                const name = String(x.name ?? x.value ?? x.label ?? "").trim();
                const rawId = x.id ?? x.value_id ?? x.option_id ?? null;
                const id = rawId != null && rawId !== "" && Number.isFinite(Number(rawId)) ? Number(rawId) : null;
                return { id, name, key: id != null ? `id-${id}` : `txt-${idx}-${name}` };
              }
              return null;
            })
            .filter((x) => x && x.name);
          const uniq = [];
          const seen = new Set();
          normalized.forEach((opt) => {
            const dedupeKey = opt.id != null ? `id:${opt.id}` : `name:${String(opt.name).toLowerCase()}`;
            if (seen.has(dedupeKey)) return;
            seen.add(dedupeKey);
            uniq.push(opt);
          });
          return uniq;
        };

        if (isDeliveryLike) {
          diNos.forEach((x) => {
            if (!x || x.id == null) return;
            const soName = resolveApiText(x.so_number) || resolveApiText(x.so_number_id?.name);
            const soId = toIdOrNull(x.so_number_id?.id ?? x.so_number_id);
            diSoMapRef.current.set(Number(x.id), { soId, soName });
          });
        }
        const normalizedDiNos = normalizeOptions(diNos);
        const normalizedSiNos = normalizeOptions(siNos);
        const normalizedSoNos = normalizeOptions(soNos);
        const normalizedSicNos = normalizeOptions(sicNos);
        if (isDeliveryLike) {
          setDiOptions((prev) =>
            mergeSelectedIdOption(prev, formData.siNo, selectedSiName, normalizedDiNos)
          );
          setSoOptions((prev) =>
            mergeSelectedIdOption(prev, formData.soNumberId, formData.soNo, normalizedSoNos)
          );
        } else {
          setSiOptions((prev) =>
            mergeSelectedIdOption(prev, formData.siNo, selectedSiName, normalizedSiNos)
          );
        }
        setSicOptions((prev) => {
          const sid = formData.sicNo;
          if (sid !== "" && Number.isFinite(Number(sid))) {
            const idNum = Number(sid);
            if (!normalizedSicNos.some((o) => Number(o.id) === idNum)) {
              const keep = Array.isArray(prev) ? prev.find((o) => Number(o.id) === idNum) : null;
              if (keep) return [keep, ...normalizedSicNos];
            }
          }
          return normalizedSicNos;
        });
        const normalizedAgents = normalizeOptions(agents);
        setAgentOptions((prev) => {
          const sid = formData.selectAgent;
          if (sid !== "" && Number.isFinite(Number(sid))) {
            const idNum = Number(sid);
            if (!normalizedAgents.some((o) => Number(o.id) === idNum)) {
              const keep = Array.isArray(prev) ? prev.find((o) => Number(o.id) === idNum) : null;
              if (keep) return [keep, ...normalizedAgents];
            }
          }
          return normalizedAgents;
        });
        setConsigneeOptions(formData.selectAgent ? normalizeOptions(consignees) : []);
        setPicOptions(normalizeOptions(pics));
        setFromOptions(normalizeTextOptions(optionsSource?.from_options));
        setShippedByOptions(
          normalizeTextOptions(
            isDeliveryLike
              ? (optionsSource?.pic_options || optionsSource?.pics || [])
              : optionsSource?.shipped_by_options
          )
        );
        setToOptions(normalizeTextOptions(optionsSource?.to_options || optionsSource?.location_options));
        if (isDeliveryLike) {
          const deliveryToAtRaw =
            optionsSource?.delivery_to_at_options ||
            optionsSource?.deliver_to_at_options ||
            [];
          const normalizedDeliveryToAt = normalizeTextOptions(deliveryToAtRaw);
          setDeliveryToAtOptions((prev) =>
            mergeSelectedIdOption(
              prev,
              formData.deliveryToAtId,
              formData.deliveryToAt,
              normalizedDeliveryToAt
            )
          );
        }
      } catch (e) {
        console.error("Failed to load form options:", e);
      } finally {
        if (!cancelled) setIsOptionsLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [qCnee, qSi, qSic, qDeliverySo, qAgent, qShipBy, qPic, qFrom, qTo, qDeliveryToAt, formData.selectAgent, formData.siNo, formData.sicNo, formData.soNumberId, formData.soNo, formData.deliveryToAtId, formData.deliveryToAt, selectedSiName, isShippingAdvise, isDeliveryForm, isDeliveryLike, optionsReloadToken, ingestOptionsResponse]);

  // On page load: fetch latest saved SI form
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setIsSiFormLoading(true);
        const form = await loadFormLatest({ latest_only: true });
        if (cancelled) return;
        applySiFormResponse(form);
      } catch (e) {
        // If backend has no "latest" yet or rejects, keep page usable
        console.error("Failed to load latest SI form:", e);
      } finally {
        if (!cancelled) setIsSiFormLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isShippingAdvise, isDeliveryLike]);

  useEffect(() => {
    return () => {
      if (pdfPreviewBlobUrlRef.current) {
        URL.revokeObjectURL(pdfPreviewBlobUrlRef.current);
        pdfPreviewBlobUrlRef.current = null;
      }
    };
  }, []);

  // Autosave centered header fields (debounced)
  useEffect(() => {
    if (isResettingRef.current) return;
    if (isApplyingFormRef.current) return;
    // Don't call update on page load / initial fill. Only after user edits.
    if (!headerUserEditedRef.current) return;
    // don't autosave while initial latest record is still loading
    // (prevents racing user edits vs initial load)
    const timeoutId = setTimeout(async () => {
      try {
        const currentId = await ensureFormId();
        if (!isShippingAdvise && !currentId) return;

        setIsSiFormLoading(true);
        const candidate = buildHeaderSaveCandidate(formData);
        const changed = pickChangedFields(candidate, lastSavedAutosaveRef.current.header);
        if (Object.keys(changed).length === 0) {
          return;
        }
        const payload = buildSavePayloadWithId(currentId, changed);
        lastSubmittedHeaderRef.current = {
          to_be_shipped_by: isShippingAdvise
            ? (payload.to_be_shipped_by ?? payload.awb_number ?? "")
            : (payload.to_be_shipped_by ?? ""),
          from_text: payload.from_text ?? "",
          to_text: isShippingAdvise
            ? (payload.to_text ?? payload.destination_text ?? "")
            : isDeliveryConfirmation
              ? (payload.location_text ?? "")
              : isDeliveryForm
                ? (payload.location_text ?? "")
                : (payload.to_text ?? ""),
          deadline_text: isShippingAdvise
            ? (payload.eta_text ?? "")
            : isDeliveryConfirmation
              ? (payload.delivery_date ?? "")
              : (payload.deadline_text ?? ""),
        };
        const updated = await saveForm(payload);
        if (updated?.id != null) setSiFormId(updated.id);
        lastSavedAutosaveRef.current.header = {
          ...lastSavedAutosaveRef.current.header,
          ...changed,
        };
        if (updated) {
          syncAutosaveSnapshotsFromApi(updated);
        }
      } catch (e) {
        console.error("Failed to autosave SI header fields:", e);
        showFormSaveError(toast, e, "Failed to save form");
      } finally {
        setIsSiFormLoading(false);
      }
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [
    formData.siNo,
    formData.sicNo,
    formData.jobNo,
    formData.shippedBy,
    formData.deadline,
    formData.pic,
    formData.date,
    formData.transportDetails,
  ]);

  // Autosave CONSIGN TO / IN LIASON WITH block (debounced)
  useEffect(() => {
    if (isResettingRef.current) return;
    if (isApplyingFormRef.current) return;
    if (!consignBlockUserEditedRef.current) return;
    const timeoutId = setTimeout(async () => {
      try {
        const currentId = await ensureFormId();
        if (!isShippingAdvise && !currentId) return;

        const nextCneeValue = isDeliveryLike
          ? String(formData.consignBlock ?? "")
          : (formData.consignBlock ?? "");
        if (snapshotValue(nextCneeValue) === snapshotValue(lastSavedAutosaveRef.current.cneeText)) {
          return;
        }

        setIsSiFormLoading(true);
        const cneePayload = isDeliveryLike
          ? { in_liason_with: nextCneeValue }
          : { cnee_text: nextCneeValue };
        const updated = await saveForm(buildSavePayloadWithId(currentId, cneePayload));
        if (updated?.id != null) setSiFormId(updated.id);
        lastSavedAutosaveRef.current.cneeText = snapshotValue(nextCneeValue);
        consignBlockUserEditedRef.current = false;
        if (updated) {
          syncAutosaveSnapshotsFromApi(updated);
        }
      } catch (e) {
        console.error("Failed to autosave cnee_text:", e);
        showFormSaveError(toast, e, "Failed to save form");
      } finally {
        setIsSiFormLoading(false);
      }
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [formData.consignBlock]);

  // Autosave POD / Delivery note (debounced)
  useEffect(() => {
    if (!isDeliveryLike) return;
    if (isResettingRef.current) return;
    if (isApplyingFormRef.current) return;
    if (!podDeliveryNoteUserEditedRef.current) return;
    const timeoutId = setTimeout(async () => {
      try {
        const currentId = await ensureFormId();
        if (!currentId) return;

        const nextPodValue = buildPodDeliveryNoteApiValue(
          formData.showPodDeliveryNote,
          formData.podDeliveryNote
        );
        if (snapshotValue(nextPodValue) === snapshotValue(lastSavedAutosaveRef.current.podDeliveryNote)) {
          return;
        }

        setIsSiFormLoading(true);
        const updated = await saveForm(
          buildSavePayloadWithId(currentId, { pod_delivery_note: nextPodValue })
        );
        if (updated?.id != null) setSiFormId(updated.id);
        lastSavedAutosaveRef.current.podDeliveryNote = snapshotValue(nextPodValue);
        podDeliveryNoteUserEditedRef.current = false;
        if (updated) {
          syncAutosaveSnapshotsFromApi(updated);
        }
      } catch (e) {
        console.error("Failed to autosave pod_delivery_note:", e);
        showFormSaveError(toast, e, "Failed to save form");
      } finally {
        setIsSiFormLoading(false);
      }
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [formData.podDeliveryNote, formData.showPodDeliveryNote, isDeliveryLike]);

  // Keep packed totals auto-calculated from cargo unless user overrides.
  useEffect(() => {
    if (isResettingRef.current) return;
    if (isApplyingFormRef.current || packedTotalsUserEditedRef.current) return;
    setFormData((prev) => ({
      ...prev,
      totalPackedQuantity: Number(totals.boxes || 0),
      totalPackedWeight: Number(totals.kg || 0),
      totalPackedVw: Number(totals.vw || 0),
      totalVw: Number(totals.vw || 0),
    }));
  }, [totals.boxes, totals.kg, totals.vw]);

  // Autosave packed totals (debounced)
  useEffect(() => {
    if (isResettingRef.current) return;
    if (isApplyingFormRef.current) return;
    if (!packedTotalsUserEditedRef.current) return;
    const timeoutId = setTimeout(async () => {
      try {
        const currentId = await ensureFormId();
        if (!isShippingAdvise && !currentId) return;

        const packedCandidate = {
          total_packed_quantity: Number(formData.totalPackedQuantity || 0),
          total_packed_weight: Number(formData.totalPackedWeight || 0),
          total_packed_vw: Number(formData.totalPackedVw || 0),
        };
        const packedChanged = pickChangedFields(packedCandidate, lastSavedAutosaveRef.current.packed);
        if (Object.keys(packedChanged).length === 0) {
          return;
        }

        setIsSiFormLoading(true);
        const updated = await saveForm(
          buildSavePayloadWithId(currentId, {
            ...packedChanged,
            ...(Object.prototype.hasOwnProperty.call(packedChanged, "total_packed_quantity") ||
              Object.prototype.hasOwnProperty.call(packedChanged, "total_packed_weight")
              ? {
                packed_as: {
                  boxes: Number(formData.totalPackedQuantity || 0),
                  kg: Number(formData.totalPackedWeight || 0),
                },
              }
              : {}),
          })
        );
        if (updated?.id != null) setSiFormId(updated.id);
        lastSavedAutosaveRef.current.packed = {
          ...lastSavedAutosaveRef.current.packed,
          ...packedChanged,
        };
      } catch (e) {
        console.error("Failed to autosave packed totals:", e);
        showFormSaveError(toast, e, "Failed to save form");
      } finally {
        setIsSiFormLoading(false);
      }
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [formData.totalPackedQuantity, formData.totalPackedWeight, formData.totalPackedVw]);


  // Button handlers
  const handleResetShippingInstruction = async () => {
    try {
      isResettingRef.current = true;
      setIsSiFormLoading(true);
      headerUserEditedRef.current = false;
      consignBlockUserEditedRef.current = false;
      podDeliveryNoteUserEditedRef.current = false;
      packedTotalsUserEditedRef.current = false;
      setRequiredAgentCneeId(null);
      // Ensure we have a record id to update
      let currentId = siFormId;
      if (!currentId) {
        const latestBefore = await loadFormLatest({ latest_only: true });
        currentId = latestBefore?.id ?? null;
        if (currentId) setSiFormId(currentId);
      }
      if (!isShippingAdvise && !currentId) return;

      // Full reset: send null on all fields (as requested)
      const updated = await saveForm(
        buildSavePayloadWithId(currentId, buildFormResetPayload())
      );
      if (updated?.id != null) setSiFormId(updated.id);
      if (updated) {
        applySiFormResponse(updated);
      } else {
        lastDeliveryHeaderRef.current = { siNumber: "", soNumber: "" };
        setFormData(getInitialFormData());
        setCargoItems(blankCargoRows());
        setSelectedSiName("");
      }
      lastSubmittedHeaderRef.current = {
        to_be_shipped_by: "",
        from_text: "",
        to_text: "",
        deadline_text: "",
      };
      lastSavedAutosaveRef.current = { header: {}, cneeText: null, podDeliveryNote: null, packed: {} };
      includeInLiasonWithUserControlledRef.current = false;
      showPodDeliveryNoteUserControlledRef.current = false;
      try {
        window.localStorage.setItem(liaisonCheckboxStorageKey, "false");
      } catch (e) {
        console.error("Failed to persist liaison checkbox preference:", e);
      }
      setQAgent("");
      setQCnee("");
      setQSi("");
      setQSic("");
      setQShipBy("");
      setQFrom("");
      setQTo("");
      setQDeliveryToAt("");
      setQDeliverySo("");
      // Prevent immediate post-reset autosave loops from stale refs.
      headerUserEditedRef.current = false;
      consignBlockUserEditedRef.current = false;
      podDeliveryNoteUserEditedRef.current = false;
      packedTotalsUserEditedRef.current = false;
      setRequiredAgentCneeId(null);
    } catch (e) {
      console.error("Failed to reset SI form:", e);
      showFormSaveError(toast, e, "Failed to reset form");
    } finally {
      setIsSiFormLoading(false);
      setTimeout(() => {
        isResettingRef.current = false;
      }, 0);
    }
  };

  const getShippingFormPdfFilename = () => {
    const dateTag = new Date().toISOString().slice(0, 10);
    return isShippingAdvise
      ? `shipping-advise-${dateTag}.pdf`
      : isDeliveryConfirmation
        ? `delivery-confirmation-${dateTag}.pdf`
        : isDeliveryForm
          ? `delivery-instruction-${dateTag}.pdf`
          : `shipping-instruction-${dateTag}.pdf`;
  };

  /** Builds PDF for preview, download, and print (VW column excluded) */
  const buildShippingFormPdf = async () => {
    const numberOptions = isDeliveryLike ? diOptions : siOptions;
    const siNoLabel =
      numberOptions.find((o) => Number(o.id) === Number(formData.siNo))?.name ||
      selectedSiName ||
      "";
    const sicNoLabel =
      sicOptions.find((o) => Number(o.id) === Number(formData.sicNo))?.name ||
      "";
    const selectedIdentifierLabel = formData.siNo
      ? ["SI NO", siNoLabel || "-"]
      : formData.sicNo
        ? ["SIC NO", sicNoLabel || "-"]
        : ["SI NO", "-"];
    const picLabel =
      picOptions.find((o) => Number(o.id) === Number(formData.pic))?.name || formData.pic || "";
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "pt",
      format: "a4",
      compress: true,
    });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const contentLeft = 30;
    const contentTop = 160;

    try {
      await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          doc.addImage(img, "JPEG", 0, 0, pageWidth, pageHeight);
          resolve();
        };
        img.onerror = reject;
        img.src = narviLetterheadPrint;
      });
    } catch (e) {
      console.error("Failed to load letterhead image for PDF:", e);
    }

    const dgUnPdf = (item) => {
      const s = getDgUnFromItem(item);
      return s !== "" ? s : "-";
    };
    const docTitle = isShippingAdvise
      ? `Shipping Advise - ${getVesselDisplayName()}`
      : isDeliveryConfirmation
        ? `DELIVERY CONFIRMATION FOR M/V ${getVesselDisplayName()}`
        : isDeliveryForm
          ? `POD / DELIVERY NOTE FOR MV ${getVesselDisplayName()}`
          : `Shipping Instruction - ${getVesselDisplayName()}`;
    doc.setFontSize(12);
    textCjk(doc, docTitle, contentLeft, contentTop);
    doc.setFontSize(9);
    doc.text(`Date: ${formatDateTimeDMYFull(new Date())}`, contentLeft, contentTop + 14);

    const consignLines = normalizePdfText(formData.consignBlock)
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "");

    let twoColStartY = contentTop + 26;
    if (isDeliveryLike) {
      twoColStartY += 8; // add top breathing room before delivery heading
      const deliveryToAtText = `TO DELIVER TO AT: ${getDeliveryToAtDisplayName() || "-"}`;
      doc.setFontSize(10);
      doc.setTextColor(33, 51, 91);
      doc.setFont(undefined, "bold");
      textCjk(doc, deliveryToAtText, contentLeft, twoColStartY, { bold: true, color: [33, 51, 91] });
      doc.setFont(undefined, "normal");
      doc.setTextColor(0, 0, 0);
      twoColStartY += 16; // keep clearer gap before IN LIASON WITH block
    }
    const leftColWidth = 250;
    const gapBetweenCols = 16;
    const rightColLeftDefault = contentLeft + leftColWidth + gapBetweenCols;
    const rightColWidthDefault = 260;

    const shouldShowInLiasonPdf = isDeliveryLike
      ? Boolean(formData.includeInLiasonWith && consignLines.length)
      : true;
    const summaryLeft = shouldShowInLiasonPdf ? rightColLeftDefault : contentLeft;
    const summaryWidth = shouldShowInLiasonPdf
      ? rightColWidthDefault
      : (leftColWidth + gapBetweenCols + rightColWidthDefault);
    if (shouldShowInLiasonPdf) {
      autoTable(doc, {
        startY: twoColStartY,
        head: [[isDeliveryLike ? "IN LIASON WITH" : (isShippingAdvise ? "SHIP TO" : "CONSIGN TO")]],
        body: (consignLines.length ? consignLines : ["-"]).map((line) => [line]),
        theme: "plain",
        styles: { fontSize: 8, cellPadding: 3, overflow: "linebreak", valign: "top" },
        headStyles: { fillColor: [28, 74, 149], textColor: 255 },
        margin: { left: contentLeft, right: 24 },
        tableWidth: leftColWidth,
      });
    }
    const consignTableTopY = twoColStartY;
    const consignTableEndY = shouldShowInLiasonPdf ? (doc.lastAutoTable?.finalY || twoColStartY) : twoColStartY;

    const summaryRows = isShippingAdvise
      ? [
        ["SI NO", siNoLabel || "-"],
        ["SIC NO", sicNoLabel || "-"],
        ["JOB NO", formData.jobNo || "-"],
        ["AWB NO", formData.shippedBy || "-"],
        ["TRANSPORT DETAILS", formData.transportDetails || "-"],
        ["ETA", formatDateDMY(formData.deadline) || "-"],
        ["FROM", formData.from || "-"],
        ["DESTINATION", formData.to || "-"],
      ]
      : isDeliveryConfirmation
        ? [
          ["JOB NO", getDeliveryDiNumberDisplay()],
          ["SO NO", deliverySoNumberDisplay || "-"],
          ["VESSEL", getVesselDisplayName()],
          ["PIC", getPicDisplayName() || "-"],
          ["DELIVERY DATE", formatDateDMY(formData.deadline) || "-"],
          ["LOCATION", formData.to || "-"],
        ]
        : isDeliveryForm
          ? [
            ["JOB NO", getDeliveryDiNumberDisplay()],
            ["SO NO", deliverySoNumberDisplay || "-"],
            ["VESSEL", getVesselDisplayName()],
            ["PIC", getPicDisplayName() || "-"],
            ["DEADLINE", formatDateDMY(formData.deadline) || "-"],
            ["LOCATION", formData.to || "-"],
          ]
          : [
            selectedIdentifierLabel,
            ["JOB NO", formData.jobNo || "-"],
            ["TO BE SHIPPED BY", formData.shippedBy || "-"],
            ["FROM", formData.from || "-"],
            ["TO", formData.to || "-"],
            ["DEADLINE", formatDateDMY(formData.deadline) || "-"],
            ["PIC", picLabel || "-"],
          ];

    autoTable(doc, {
      startY: twoColStartY,
      head: [["", ""]],
      body: summaryRows,
      theme: "grid",
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: [28, 74, 149], textColor: 255 },
      margin: { left: summaryLeft, right: 24 },
      tableWidth: summaryWidth,
    });
    const siTableEndY = doc.lastAutoTable?.finalY || twoColStartY;
    const twoColEndY = Math.max(consignTableEndY, siTableEndY);
    doc.setDrawColor(205, 215, 232);
    doc.setLineWidth(0.35);
    const sharedBoxHeight = Math.max(12, twoColEndY - consignTableTopY);
    if (shouldShowInLiasonPdf) {
      doc.rect(contentLeft, consignTableTopY, leftColWidth, sharedBoxHeight);
    }
    doc.rect(summaryLeft, consignTableTopY, summaryWidth, sharedBoxHeight);

    let cargoHead;
    let cargoRows;
    let shippingInstructionPackedAsRowIndex = -1;
    if (usesStocklistCargoLayout) {
      cargoHead = ["SUPPLIER", "PO NUMBER", "BOXES", "KG", "CBM", "LWH", "ORIGIN", "WAREHOUSE ID"];
      cargoRows = (cargoItems || []).map((item) => [
        item.supplier || "-",
        item.poNumber || "-",
        formatApiNumericDisplay(item.boxesRaw ?? item.boxes),
        formatApiNumericDisplay(item.kgRaw ?? item.kg),
        formatApiNumericDisplay(item.cbmRaw ?? item.cbm),
        item.lwh || "-",
        item.origin || "-",
        item.warehouseId || "-",
      ]);
      cargoRows.push([
        "CARGO TO BE SHIPPED",
        "",
        formatApiNumericDisplay(totals.boxes),
        formatApiNumericDisplay(totals.kg),
        "",
        "",
        "",
        "",
      ]);
      cargoRows.push([
        "PACKED AS",
        "",
        formatApiNumericDisplay(formData.totalPackedQuantity),
        formatApiNumericDisplay(formData.totalPackedWeight),
        "",
        "",
        "",
        "",
      ]);
      shippingInstructionPackedAsRowIndex = cargoRows.length - 1;
      cargoRows.push(["PO NUMBER", "DG / UN NUMBER", "", "", "", "", "", ""]);
      shippingInstructionDgRows(cargoItems).forEach((item) => {
        cargoRows.push([
          item.poNumber || "-",
          dgUnPdf(item),
          "",
          "",
          "",
          "",
          "",
          "",
        ]);
      });
    } else if (isDeliveryLike) {
      cargoHead = [
        "AWB NO",
        "ORIGIN",
        "WAREHOUSE ID",
        "SUPPLIER",
        "PO#",
        "BOXES",
        "KG",
        "LWH TEXT",
      ];
      cargoRows = (cargoItems || []).map((item) => [
        item.awbNumber || "-",
        item.origin || "-",
        item.warehouseId || "-",
        item.supplier || "-",
        item.poNumber || "-",
        formatApiNumericDisplay(item.boxesRaw ?? item.boxes),
        formatApiNumericDisplay(item.kgRaw ?? item.kg),
        item.lwh || "-",
      ]);
      cargoRows.push([
        "CARGO TO BE DELIVERED",
        "",
        "",
        "",
        "",
        formatApiNumericDisplay(totals.boxes),
        formatApiNumericDisplay(totals.kg),
        "",
      ]);
      cargoRows.push([
        "PACKED AS",
        "",
        "",
        "",
        "",
        formatApiNumericDisplay(formData.totalPackedQuantity),
        formatApiNumericDisplay(formData.totalPackedWeight),
        "",
      ]);
    }

    autoTable(doc, {
      startY: twoColEndY + 14,
      head: [cargoHead],
      body: cargoRows,
      theme: "grid",
      styles: { fontSize: 7, cellPadding: 2, overflow: "linebreak" },
      headStyles: { fillColor: [230, 236, 247], textColor: [33, 51, 91] },
      margin: { left: contentLeft, right: 24, bottom: 24 },
      didParseCell: (hookData) => {
        if (usesStocklistCargoLayout && hookData.section === "body") {
          if (hookData.row.index === shippingInstructionPackedAsRowIndex) {
            hookData.cell.styles.fillColor = [255, 245, 204];
            hookData.cell.styles.fontStyle = "bold";
          }
          if (
            shippingInstructionPackedAsRowIndex >= 0 &&
            hookData.row.index > shippingInstructionPackedAsRowIndex &&
            hookData.column.index <= 1
          ) {
            const isDgHeaderRow = hookData.row.index === shippingInstructionPackedAsRowIndex + 1;
            if (isDgHeaderRow) {
              hookData.cell.styles.fillColor = [230, 236, 247];
              hookData.cell.styles.fontStyle = "bold";
              hookData.cell.styles.textColor = [33, 51, 91];
            } else {
              hookData.cell.styles.fillColor = [248, 250, 252];
            }
          }
        }
        if (isDeliveryLike && hookData.section === "body") {
          const packedAsRowIndex = cargoRows.length - 1;
          if (hookData.row.index === packedAsRowIndex) {
            hookData.cell.styles.fillColor = [255, 245, 204];
            hookData.cell.styles.fontStyle = "bold";
          }
        }
      },
    });
    const cargoTableEndY = doc.lastAutoTable?.finalY || (twoColEndY + 14);
    let deliveryFooterStartY = cargoTableEndY + 14;
    const clientCaseInvoiceRefText = resolveApiText(formData.clientCaseInvoiceRef);
    if (isDeliveryLike && clientCaseInvoiceRefText) {
      // Stand-out line above the POD / DELIVERY NOTE text (which starts with the AWB).
      const refLines = doc.splitTextToSize(
        normalizePdfText(`CLIENT'S CASE / INVOICE REF: ${clientCaseInvoiceRefText}`),
        pageWidth - (contentLeft + 24)
      );
      doc.setFontSize(10);
      doc.setFont(undefined, "bold");
      doc.setTextColor(33, 51, 91);
      refLines.forEach((line, index) =>
        textCjk(doc, line, contentLeft, deliveryFooterStartY + 8 + index * 12, { bold: true, color: [33, 51, 91] })
      );
      doc.setFont(undefined, "normal");
      doc.setTextColor(0, 0, 0);
      deliveryFooterStartY += refLines.length * 12 + 10;
    }
    if (isDeliveryLike && formData.showPodDeliveryNote) {
      const podDeliveryLines = normalizePdfText(formData.podDeliveryNote)
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line !== "");
      const podTableTopY = deliveryFooterStartY;
      const podTableWidth = pageWidth - (contentLeft + 24);
      autoTable(doc, {
        startY: deliveryFooterStartY,
        head: [["POD / DELIVERY NOTE"]],
        body: (podDeliveryLines.length ? podDeliveryLines : ["-"]).map((line) => [line]),
        theme: "plain",
        styles: { fontSize: 8, cellPadding: 3, overflow: "linebreak", valign: "top" },
        headStyles: { fillColor: [28, 74, 149], textColor: 255 },
        margin: { left: contentLeft, right: 24 },
        tableWidth: podTableWidth,
      });
      const podTableEndY = doc.lastAutoTable?.finalY || deliveryFooterStartY;
      doc.setDrawColor(205, 215, 232);
      doc.setLineWidth(0.35);
      doc.rect(contentLeft, podTableTopY, podTableWidth, Math.max(12, podTableEndY - podTableTopY));
      deliveryFooterStartY = podTableEndY + 14;
    }
    if (isDeliveryLike) {
      const warningText =
        "ALWAYS CHECK IF CARGO UPON DELIVERY IS IN GOOD CONDITION AND IF NOT - IF ANY IRREGULARITIES WE ARE TO BE INFORMED UPON DELIVERY COMPLETED";
      const warningY = deliveryFooterStartY + 6;
      doc.setFontSize(9);
      doc.setTextColor(220, 38, 38);
      doc.text(doc.splitTextToSize(warningText, pageWidth - (contentLeft + 24)), contentLeft, warningY);
      doc.setTextColor(0, 0, 0);

      const stampBoxWidth = 260;
      const stampBoxX = pageWidth - 24 - stampBoxWidth;
      const stampBoxY = warningY + 24;
      autoTable(doc, {
        startY: stampBoxY,
        head: [["DATE / SIGNATURE / VESSEL STAMP:"]],
        body: [["\n\n\n\n\n"]],
        theme: "grid",
        styles: { fontSize: 8, cellPadding: 4, valign: "top" },
        headStyles: { fillColor: [230, 236, 247], textColor: [33, 51, 91] },
        margin: { left: stampBoxX, right: 24, bottom: 24 },
        tableWidth: stampBoxWidth,
      });
    }

    return doc;
  };

  const handleClosePdfPreview = () => {
    if (pdfPreviewBlobUrlRef.current) {
      URL.revokeObjectURL(pdfPreviewBlobUrlRef.current);
      pdfPreviewBlobUrlRef.current = null;
    }
    setPdfPreviewUrl(null);
    onPdfPreviewClose();
  };

  const handleOpenPdfPreview = async () => {
    setIsPdfPreviewLoading(true);
    try {
      const doc = await buildShippingFormPdf();
      const blob = doc.output("blob");
      if (pdfPreviewBlobUrlRef.current) {
        URL.revokeObjectURL(pdfPreviewBlobUrlRef.current);
        pdfPreviewBlobUrlRef.current = null;
      }
      const url = URL.createObjectURL(blob);
      pdfPreviewBlobUrlRef.current = url;
      setPdfPreviewUrl(url);
      onPdfPreviewOpen();
    } catch (e) {
      console.error("Failed to build PDF preview:", e);
    } finally {
      setIsPdfPreviewLoading(false);
    }
  };

  const handleDownloadShippingPdf = async () => {
    try {
      const doc = await buildShippingFormPdf();
      doc.save(getShippingFormPdfFilename());
    } catch (e) {
      console.error("Failed to download PDF:", e);
    }
  };

  const handlePrintFromPdfPreview = () => {
    const win = pdfPreviewIframeRef.current?.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
  };

  return (
    <Box pt={{ base: "130px", md: "80px", xl: "80px" }} bg={bgColor} minH="100vh">
      <Box px={{ base: "4", md: "6", lg: "8" }} pt={0} pb={6} mx="auto">
        {/* Header with actions */}
        <Flex justify="end" align="center" mb={1}>
          <HStack spacing={3}>
            <Button
              variant="outline"
              size="sm"
              isLoading={isSiFormLoading}
              onClick={handleResetShippingInstruction}
            >
              Reset
            </Button>
            <Button
              leftIcon={<Icon as={MdPictureAsPdf} />}
              variant="outline"
              size="sm"
              isLoading={isPdfPreviewLoading}
              loadingText="Preparing…"
              onClick={handleOpenPdfPreview}
            >
              PDF
            </Button>
          </HStack>
        </Flex>

        <Text fontSize="2xl" fontWeight="bold" mb={6}>
          {getDeliveryFormTitle()}
        </Text>

        <Grid templateColumns="3fr 1fr" gap={4} mb={6}>
          <Box>
            <Grid templateColumns={{ base: "1fr", md: "1fr 1fr" }} gap={4} mb={4}>
              <Box>
                <Text fontSize="sm" fontWeight="bold" mb={2}>
                  {isShippingAdvise ? "SHIP TO:" : isDeliveryLike ? "TO DELIVER TO AT:" : "CONSIGN TO:"}
                </Text>
                {isDeliveryLike && (
                  <MasterOptionPicker
                    id="delivery-to-at"
                    savedName={getDeliveryToAtDisplayName()}
                    savedId={formData.deliveryToAtId}
                    pendingSelection={masterPending.deliveryToAt}
                    onPendingChange={(selection) =>
                      setMasterPending((prev) => ({ ...prev, deliveryToAt: selection }))
                    }
                    onConfirm={(selection) => saveMasterOption("deliveryToAt", selection)}
                    onAddNew={(name) => saveMasterOption("deliveryToAt", { name, id: null })}
                    isConfirming={savingMasterField === "deliveryToAt"}
                    options={deliveryToAtOptions}
                    onSearchChange={setQDeliveryToAt}
                    isLoading={isOptionsLoading || isSiFormLoading}
                    onOptionsRefresh={refreshFormOptions}
                    placeholder="Select delivery to at..."
                    color="white"
                    bg="orange.400"
                    borderColor="transparent"
                    fontWeight="semibold"
                    mb={2}
                    px={3}
                    py={1}
                    borderRadius="sm"
                    _placeholder={{ color: "whiteAlpha.800" }}
                    {...getDeleteSelectProps("deliveryToAt", handleDeletedDeliveryToAtOption)}
                    {...getUpdateSelectProps("deliveryToAt", handleUpdatedDeliveryToAtOption)}
                  />
                )}
                {isDeliveryLike && (
                  <Flex align="center" justify="space-between" mb={2}>
                    <Text fontSize="sm" fontWeight="bold">
                      IN LIASON WITH :
                    </Text>
                    <HStack spacing={2}>
                      <Text fontSize="xs" color="gray.600">
                        Do not show
                      </Text>
                      <Switch
                        colorScheme="green"
                        isChecked={Boolean(formData.includeInLiasonWith)}
                        onChange={(e) => {
                          includeInLiasonWithUserControlledRef.current = true;
                          try {
                            window.localStorage.setItem(
                              liaisonCheckboxStorageKey,
                              e.target.checked ? "true" : "false"
                            );
                          } catch (err) {
                            console.error("Failed to persist liaison checkbox preference:", err);
                          }
                          handleInputChange("includeInLiasonWith", e.target.checked);
                        }}
                      />
                      <Text fontSize="xs" color="gray.600">
                        Show
                      </Text>
                    </HStack>
                  </Flex>
                )}
                {(!isDeliveryLike || formData.includeInLiasonWith) && (
                  <PdfSafeTextarea
                    value={formData.consignBlock || ""}
                    onChange={(e) => {
                      consignBlockUserEditedRef.current = true;
                      handleInputChange("consignBlock", e.target.value);
                    }}
                    size="sm"
                    variant="unstyled"
                    bg="transparent"
                    fontSize="sm"
                    whiteSpace="pre-wrap"
                    rows={8}
                    placeholder="Write liaison details here..."
                    style={{
                      background: "#cdd0d3b5",
                      borderRadius: "6px",
                      padding: "15px",
                      minHeight: "255px",
                      lineHeight: "1.4rem",
                    }}
                  />
                )}
              </Box>

              <Box bg="orange.400" p={3} borderRadius="md">
                <Grid templateColumns="1fr 2fr" gap={2} fontSize="sm">
                  {!isDeliveryLike && (
                    <FormControl display="contents">
                      <FormLabel
                        htmlFor={isDeliveryForm ? "jobNo-delivery" : "siNo"}
                        fontWeight="bold"
                        textTransform="uppercase"
                        m={0}
                      >
                        {isDeliveryForm ? "JOB NO :" : "SI NO:"}
                      </FormLabel>
                      {isDeliveryForm ? (
                        <Text size="sm" fontWeight="semibold" color="white">
                          {formData.jobNo || "—"}
                        </Text>
                      ) : (
                        <SearchableSelect
                          id="siNo"
                          value={formData.siNo}
                          onChange={async (val) => {
                            const v = val ?? "";
                            handleInputChange("siNo", v);
                            if (!isDeliveryLike) handleInputChange("sicNo", "");
                            const selectedName = v !== "" ? getOptionNameById(siOptions, v) : "";
                            setQSi(selectedName);
                            setQSic("");
                            setQCnee("");

                            // When an SI number is chosen: update SI form, then render returned form
                            if (v === "") return;
                            try {
                              setIsSiFormLoading(true);
                              if (!siFormId) {
                                const latestBefore = await loadFormLatest({ latest_only: true });
                                if (latestBefore?.id) setSiFormId(latestBefore.id);
                              }
                              const currentId = siFormId ?? (await loadFormLatest({ latest_only: true }))?.id;
                              if (!isShippingAdvise && !currentId) return;
                              const updated = await saveForm(
                                buildSavePayloadWithId(
                                  currentId,
                                  isDeliveryForm
                                    ? buildDiNumberChangePayload(v)
                                    : { si_number_id: Number(v) }
                                )
                              );
                              if (updated?.id != null) setSiFormId(updated.id);
                              applySiFormResponse(updated, {
                                lockedSiId: v,
                                lockedAgentId: formData.selectAgent,
                              });
                            } catch (e) {
                              console.error("Failed to load SI form by SI number:", e);
                              showFormSaveError(toast, e, "Failed to save form");
                            } finally {
                              setIsSiFormLoading(false);
                            }
                          }}
                          onSearchChange={(txt) => {
                            setQSi(txt ?? "");
                            setQCnee("");
                          }}
                          prefillOnFocus={false}
                          options={siOptions}
                          displayKey="name"
                          valueKey="id"
                          size="sm"
                          bg="transparent"
                          borderColor="transparent"
                          variant="unstyled"
                          px={0}
                          py={0}
                          _focus={{ boxShadow: "none", outline: "none" }}
                          _focusVisible={{ boxShadow: "none", outline: "none" }}
                          isLoading={isOptionsLoading || isSiFormLoading}
                          style={{
                            color: "white",
                          }}
                          placeholder="Select SI no..."
                          _placeholder={{ color: "whiteAlpha.800" }}
                        />
                      )}
                    </FormControl>
                  )}

                  {!isDeliveryLike && !isDeliveryForm && (
                    <FormControl display="contents">
                      <FormLabel
                        htmlFor="sicNo"
                        fontWeight="bold"
                        textTransform="uppercase"
                        m={0}
                      >
                        SIC NO:
                      </FormLabel>
                      <SearchableSelect
                        id="sicNo"
                        value={formData.sicNo}
                        onChange={async (val) => {
                          const v = val ?? "";
                          handleInputChange("sicNo", v);
                          handleInputChange("siNo", "");
                          const selectedName = v !== "" ? getOptionNameById(sicOptions, v) : "";
                          setQSic(selectedName);
                          setQSi("");
                          setQCnee("");
                          if (v === "") return;
                          try {
                            setIsSiFormLoading(true);
                            const currentId = siFormId ?? (await loadFormLatest({ latest_only: true }))?.id;
                            if (!isShippingAdvise && !currentId) return;
                            const updated = await saveForm(
                              buildSavePayloadWithId(currentId, { sic_number_id: Number(v) })
                            );
                            if (updated?.id != null) setSiFormId(updated.id);
                            applySiFormResponse(updated, {
                              lockedAgentId: formData.selectAgent,
                            });
                          } catch (e) {
                            console.error("Failed to load SI form by SIC number:", e);
                            showFormSaveError(toast, e, "Failed to save form");
                          } finally {
                            setIsSiFormLoading(false);
                          }
                        }}
                        onSearchChange={(txt) => {
                          setQSic(txt ?? "");
                          setQSi("");
                        }}
                        prefillOnFocus={false}
                        options={sicOptions}
                        displayKey="name"
                        valueKey="id"
                        size="sm"
                        bg="transparent"
                        borderColor="transparent"
                        variant="unstyled"
                        px={0}
                        py={0}
                        _focus={{ boxShadow: "none", outline: "none" }}
                        _focusVisible={{ boxShadow: "none", outline: "none" }}
                        isLoading={isOptionsLoading || isSiFormLoading}
                        style={{ color: "white" }}
                        placeholder="Select SIC number..."
                        _placeholder={{ color: "whiteAlpha.800" }}
                      />
                    </FormControl>
                  )}

                  {!isDeliveryLike && (
                    <FormControl display="contents">
                      <FormLabel
                        htmlFor={isDeliveryForm ? "siNo-delivery" : "jobNo"}
                        fontWeight="bold"
                        textTransform="uppercase"
                        m={0}
                      >
                        {isDeliveryForm ? "SO NO:" : "JOB NO:"}
                      </FormLabel>
                      {isDeliveryForm ? (
                        <SearchableSelect
                          id="siNo-delivery"
                          value={formData.siNo}
                          onChange={async (val) => {
                            const v = val ?? "";
                            handleInputChange("siNo", v);
                            const selectedName = v !== "" ? getOptionNameById(siOptions, v) : "";
                            setQSi(selectedName);
                            if (v === "") return;
                            packedTotalsUserEditedRef.current = false;
                            try {
                              setIsSiFormLoading(true);
                              const currentId = siFormId ?? (await loadFormLatest({ latest_only: true }))?.id;
                              if (!currentId) return;
                              const updated = await saveForm(
                                buildSavePayloadWithId(currentId, { di_number_id: Number(v) })
                              );
                              if (updated?.id != null) setSiFormId(updated.id);
                              applySiFormResponse(updated, { lockedSiId: v, lockedAgentId: formData.selectAgent });
                            } catch (e) {
                              console.error("Failed to update SO number:", e);
                              showFormSaveError(toast, e, "Failed to save form");
                            } finally {
                              setIsSiFormLoading(false);
                            }
                          }}
                          onSearchChange={(txt) => setQSi(txt ?? "")}
                          prefillOnFocus={false}
                          options={siOptions}
                          displayKey="name"
                          valueKey="id"
                          size="sm"
                          bg="transparent"
                          borderColor="transparent"
                          variant="unstyled"
                          px={0}
                          py={0}
                          _focus={{ boxShadow: "none", outline: "none" }}
                          _focusVisible={{ boxShadow: "none", outline: "none" }}
                          isLoading={isOptionsLoading || isSiFormLoading}
                          style={{ color: "white" }}
                          placeholder="Select SO number..."
                          _placeholder={{ color: "whiteAlpha.800" }}
                        />
                      ) : (
                        <Box bg="orange.200" px={2} py={1} borderRadius="sm">
                          <Text size="sm" fontWeight="medium" color="gray.800">
                            {formData.jobNo || "—"}
                          </Text>
                        </Box>
                      )}
                    </FormControl>
                  )}

                  {!isDeliveryLike && (
                    <FormControl display="contents">
                      <FormLabel
                        htmlFor={isShippingAdvise ? "awb-number" : "shippedBy"}
                        fontWeight="bold"
                        textTransform="uppercase"
                        m={0}
                      >
                        {isShippingAdvise ? "AWB NO:" : isDeliveryForm ? "AWB:" : "TO BE SHIPPED BY:"}
                      </FormLabel>
                      {isShippingAdvise ? (
                        <Input
                          id="awb-number"
                          value={formData.shippedBy}
                          onChange={(e) => {
                            headerUserEditedRef.current = true;
                            handleInputChange("shippedBy", e.target.value);
                          }}
                          size="sm"
                          fontWeight="medium"
                          variant="unstyled"
                          bg="transparent"
                          color="white"
                          placeholder="Type AWB number..."
                          _placeholder={{ color: "whiteAlpha.800" }}
                        />
                      ) : isShippingInstruction ? (
                        <MasterOptionPicker
                          id="shipped-by-field"
                          savedName={formData.shippedBy}
                          savedId={formData.shippedById}
                          pendingSelection={masterPending.shippedBy}
                          onPendingChange={(selection) =>
                            setMasterPending((prev) => ({ ...prev, shippedBy: selection }))
                          }
                          onConfirm={(selection) => saveMasterOption("shippedBy", selection)}
                          onAddNew={(name) => saveMasterOption("shippedBy", { name, id: null })}
                          isConfirming={savingMasterField === "shippedBy"}
                          options={shippedByOptions}
                          onSearchChange={setQShipBy}
                          isLoading={isOptionsLoading || isSiFormLoading}
                          onOptionsRefresh={refreshFormOptions}
                          placeholder="Select shipped by..."
                          color="white"
                          bg="transparent"
                          borderColor="transparent"
                          {...getDeleteSelectProps("shippedBy", handleDeletedShippedByOption)}
                          {...getUpdateSelectProps("shippedBy", handleUpdatedShippedByOption)}
                        />
                      ) : (
                        <SearchableSelect
                          allowFreeText
                          id="shipped-by-field"
                          value={formData.shippedBy}
                          onChange={(nextVal) => {
                            headerUserEditedRef.current = true;
                            handleInputChange("shippedBy", nextVal);
                            handleInputChange("shippedById", getTextOptionIdByValue(shippedByOptions, nextVal));
                            setQShipBy(nextVal);
                          }}
                          onSearchChange={setQShipBy}
                          options={shippedByOptions}
                          isLoading={isOptionsLoading || isSiFormLoading}
                          size="sm"
                          fontWeight="medium"
                          variant="unstyled"
                          bg="transparent"
                          color="white"
                          placeholder="Select or type shipped by..."
                          _placeholder={{ color: "whiteAlpha.800" }}
                          {...getDeleteSelectProps("shippedBy", handleDeletedShippedByOption)}
                        />
                      )}
                    </FormControl>
                  )}

                  {isShippingAdvise && (
                    <FormControl display="contents">
                      <FormLabel
                        htmlFor="transport-details"
                        fontWeight="bold"
                        textTransform="uppercase"
                        m={0}
                      >
                        TRANSPORT DETAILS:
                      </FormLabel>
                      <Input
                        id="transport-details"
                        value={formData.transportDetails}
                        onChange={(e) => {
                          headerUserEditedRef.current = true;
                          handleInputChange("transportDetails", e.target.value);
                        }}
                        size="sm"
                        fontWeight="medium"
                        variant="unstyled"
                        bg="transparent"
                        color="white"
                        placeholder="Type transport details..."
                        _placeholder={{ color: "whiteAlpha.800" }}
                      />
                    </FormControl>
                  )}

                  {isShippingAdvise ? (
                    <>
                      <FormControl display="contents">
                        <FormLabel
                          htmlFor="deadline-text"
                          fontWeight="bold"
                          textTransform="uppercase"
                          m={0}
                        >
                          ETA:
                        </FormLabel>
                        <DmyFreeDateInput
                          id="deadline-text"
                          value={formData.deadline}
                          onChange={(nextValue) => {
                            headerUserEditedRef.current = true;
                            handleInputChange("deadline", nextValue);
                          }}
                          size="sm"
                          fontWeight="medium"
                          variant="unstyled"
                          bg="transparent"
                          color="white"
                        />
                      </FormControl>

                      <FormControl display="contents">
                        <FormLabel
                          htmlFor="from-origin-field"
                          fontWeight="bold"
                          textTransform="uppercase"
                          m={0}
                        >
                          FROM:
                        </FormLabel>
                        <MasterOptionPicker
                          id="from-origin-field"
                          savedName={formData.from}
                          savedId={formData.fromId}
                          pendingSelection={masterPending.from}
                          onPendingChange={(selection) =>
                            setMasterPending((prev) => ({ ...prev, from: selection }))
                          }
                          onConfirm={(selection) => saveMasterOption("from", selection)}
                          onAddNew={(name) => saveMasterOption("from", { name, id: null })}
                          isConfirming={savingMasterField === "from"}
                          options={fromOptions}
                          onSearchChange={setQFrom}
                          isLoading={isOptionsLoading || isSiFormLoading}
                          onOptionsRefresh={refreshFormOptions}
                          placeholder="Select origin..."
                          color="white"
                          bg="transparent"
                          borderColor="transparent"
                          {...getDeleteSelectProps("from", handleDeletedFromOption)}
                          {...getUpdateSelectProps("from", handleUpdatedFromOption)}
                        />
                      </FormControl>

                      <FormControl display="contents">
                        <FormLabel htmlFor="to" fontWeight="bold" textTransform="uppercase" m={0}>
                          DESTINATION:
                        </FormLabel>
                        <MasterOptionPicker
                          id="destination-field"
                          savedName={formData.to}
                          savedId={formData.toId}
                          pendingSelection={masterPending.to}
                          onPendingChange={(selection) =>
                            setMasterPending((prev) => ({ ...prev, to: selection }))
                          }
                          onConfirm={(selection) => saveMasterOption("to", selection)}
                          onAddNew={(name) => saveMasterOption("to", { name, id: null })}
                          isConfirming={savingMasterField === "to"}
                          options={toOptions}
                          onSearchChange={setQTo}
                          isLoading={isOptionsLoading || isSiFormLoading}
                          onOptionsRefresh={refreshFormOptions}
                          placeholder="Select destination..."
                          color="white"
                          bg="transparent"
                          borderColor="transparent"
                          {...getDeleteSelectProps("to", handleDeletedToOption)}
                          {...getUpdateSelectProps("to", handleUpdatedToOption)}
                        />
                      </FormControl>
                    </>
                  ) : (
                    !isDeliveryLike && (
                      <>
                        <FormControl display="contents">
                          <FormLabel
                            htmlFor="from-origin-field"
                            fontWeight="bold"
                            textTransform="uppercase"
                            m={0}
                          >
                            FROM:
                          </FormLabel>
                          <MasterOptionPicker
                            id="from-origin-field"
                            savedName={formData.from}
                            savedId={formData.fromId}
                            pendingSelection={masterPending.from}
                            onPendingChange={(selection) =>
                              setMasterPending((prev) => ({ ...prev, from: selection }))
                            }
                            onConfirm={(selection) => saveMasterOption("from", selection)}
                            onAddNew={(name) => saveMasterOption("from", { name, id: null })}
                            isConfirming={savingMasterField === "from"}
                            options={fromOptions}
                            onSearchChange={setQFrom}
                            isLoading={isOptionsLoading || isSiFormLoading}
                            onOptionsRefresh={refreshFormOptions}
                            placeholder="Select origin..."
                            color="white"
                            bg="transparent"
                            borderColor="transparent"
                            {...getDeleteSelectProps("from", handleDeletedFromOption)}
                            {...getUpdateSelectProps("from", handleUpdatedFromOption)}
                          />
                        </FormControl>

                        <FormControl display="contents">
                          <FormLabel
                            htmlFor="to"
                            fontWeight="bold"
                            textTransform="uppercase"
                            m={0}
                          >
                            TO:
                          </FormLabel>
                          <MasterOptionPicker
                            id="destination-field"
                            savedName={formData.to}
                            savedId={formData.toId}
                            pendingSelection={masterPending.to}
                            onPendingChange={(selection) =>
                              setMasterPending((prev) => ({ ...prev, to: selection }))
                            }
                            onConfirm={(selection) => saveMasterOption("to", selection)}
                            onAddNew={(name) => saveMasterOption("to", { name, id: null })}
                            isConfirming={savingMasterField === "to"}
                            options={toOptions}
                            onSearchChange={setQTo}
                            isLoading={isOptionsLoading || isSiFormLoading}
                            onOptionsRefresh={refreshFormOptions}
                            placeholder="Select destination..."
                            color="white"
                            bg="transparent"
                            borderColor="transparent"
                            {...getDeleteSelectProps("to", handleDeletedToOption)}
                            {...getUpdateSelectProps("to", handleUpdatedToOption)}
                          />
                        </FormControl>

                        <FormControl display="contents">
                          <FormLabel
                            htmlFor="deadline-text"
                            fontWeight="bold"
                            textTransform="uppercase"
                            m={0}
                          >
                            DEADLINE:
                          </FormLabel>
                          <DmyFreeDateInput
                            id="deadline-text"
                            value={formData.deadline}
                            onChange={(nextValue) => {
                              headerUserEditedRef.current = true;
                              handleInputChange("deadline", nextValue);
                            }}
                            size="sm"
                            fontWeight="medium"
                            variant="unstyled"
                            bg="transparent"
                            color="white"
                          />
                        </FormControl>
                      </>
                    )
                  )}

                  {!isShippingAdvise && !isDeliveryLike && (
                    <FormControl display="contents">
                      <FormLabel
                        htmlFor="pic"
                        fontWeight="bold"
                        textTransform="uppercase"
                        m={0}
                      >
                        PIC:
                      </FormLabel>
                      <SearchableSelect
                        id="pic"
                        value={formData.pic}
                        onChange={(val) => {
                          headerUserEditedRef.current = true;
                          handleInputChange("pic", val ?? "");
                        }}
                        options={picOptions}
                        displayKey="name"
                        valueKey="id"
                        prefillOnFocus={false}
                        size="sm"
                        bg="transparent"
                        borderColor="transparent"
                        variant="unstyled"
                        px={0}
                        py={0}
                        _focus={{ boxShadow: "none", outline: "none" }}
                        _focusVisible={{ boxShadow: "none", outline: "none" }}
                        isLoading={isOptionsLoading || isSiFormLoading}
                        placeholder="Select PIC..."
                        _placeholder={{ color: "whiteAlpha.800" }}
                        style={{ color: "white" }}
                        {...getDeleteSelectProps("pic", handleDeletedPicOption)}
                      />
                    </FormControl>
                  )}

                  {!isDeliveryLike && (
                    <FormControl display="contents">
                      <FormLabel
                        htmlFor="date"
                        fontWeight="bold"
                        textTransform="uppercase"
                        m={0}
                      >
                        DATE:
                      </FormLabel>
                      <DmyFreeDateInput
                        id="date"
                        value={formData.date}
                        onChange={(nextValue) => {
                          headerUserEditedRef.current = true;
                          handleInputChange("date", nextValue);
                        }}
                        size="sm"
                        fontWeight="medium"
                        variant="unstyled"
                        bg="transparent"
                        color="white"
                      />
                    </FormControl>
                  )}

                  {isDeliveryLike && (
                    <>
                      <FormControl display="contents">
                        <FormLabel htmlFor="job-delivery" fontWeight="bold" textTransform="uppercase" m={0}>
                          JOB NO :
                        </FormLabel>
                        <SearchableSelect
                          id="job-delivery"
                          value={formData.siNo}
                          onChange={async (val) => {
                            const v = val ?? "";
                            handleInputChange("siNo", v);
                            const selectedName = v !== "" ? getOptionNameById(diOptions, v) : "";
                            handleInputChange("jobNo", selectedName);
                            setSelectedSiName(selectedName);
                            setQSi(selectedName);
                            if (v === "") return;
                            const pickedSo = diSoMapRef.current.get(Number(v));
                            if (pickedSo) {
                              handleInputChange("soNo", pickedSo.soName);
                              handleInputChange("soNumberId", pickedSo.soId);
                            }
                            packedTotalsUserEditedRef.current = false;
                            try {
                              setIsSiFormLoading(true);
                              const currentId = siFormId ?? (await loadFormLatest({ latest_only: true }))?.id;
                              if (!currentId) return;
                              const updated = await saveForm(
                                buildSavePayloadWithId(currentId, buildDiNumberChangePayload(v))
                              );
                              if (updated?.id != null) setSiFormId(updated.id);
                              applySiFormResponse(updated, { lockedSiId: v, lockedAgentId: formData.selectAgent });
                            } catch (e) {
                              console.error("Failed to update DI number:", e);
                              showFormSaveError(toast, e, "Failed to save form");
                            } finally {
                              setIsSiFormLoading(false);
                            }
                          }}
                          onSearchChange={(txt) => setQSi(txt ?? "")}
                          prefillOnFocus={false}
                          options={diOptions}
                          displayKey="name"
                          valueKey="id"
                          size="sm"
                          bg="transparent"
                          borderColor="transparent"
                          variant="unstyled"
                          px={0}
                          py={0}
                          _focus={{ boxShadow: "none", outline: "none" }}
                          _focusVisible={{ boxShadow: "none", outline: "none" }}
                          isLoading={isOptionsLoading || isSiFormLoading}
                          style={{ color: "white" }}
                          placeholder="Select DI number..."
                          _placeholder={{ color: "whiteAlpha.800" }}
                        />
                      </FormControl>
                      <FormControl display="contents">
                        <FormLabel htmlFor="so-number-delivery" fontWeight="bold" textTransform="uppercase" m={0}>
                          SO NO :
                        </FormLabel>
                        <Text size="sm" fontWeight="semibold" color="white">
                          {formData.soNo || "—"}
                        </Text>
                      </FormControl>
                      <FormControl display="contents">
                        <FormLabel htmlFor="vessel-delivery" fontWeight="bold" textTransform="uppercase" m={0}>
                          VESSEL :
                        </FormLabel>
                        <Text size="sm" fontWeight="semibold" color="white">
                          {getVesselDisplayName()}
                        </Text>
                      </FormControl>
                      <FormControl display="contents">
                        <FormLabel htmlFor="pic-delivery" fontWeight="bold" textTransform="uppercase" m={0}>
                          PIC :
                        </FormLabel>
                        {isDeliveryLike ? (
                          <MasterOptionPicker
                            id="pic-delivery"
                            savedName={getPicDisplayName()}
                            savedId={formData.pic}
                            pendingSelection={masterPending.pic}
                            onPendingChange={(selection) =>
                              setMasterPending((prev) => ({ ...prev, pic: selection }))
                            }
                            onConfirm={(selection) => saveMasterOption("pic", selection)}
                            onAddNew={(name) => saveMasterOption("pic", { name, id: null })}
                            isConfirming={savingMasterField === "pic"}
                            options={picOptions}
                            onSearchChange={setQPic}
                            isLoading={isOptionsLoading || isSiFormLoading}
                            onOptionsRefresh={refreshFormOptions}
                            placeholder="Select PIC..."
                            color="white"
                            bg="transparent"
                            borderColor="transparent"
                            {...getDeleteSelectProps("pic", handleDeletedPicOption)}
                            {...getUpdateSelectProps("pic", handleUpdatedPicOption)}
                          />
                        ) : (
                          <SearchableSelect
                            id="pic-delivery"
                            value={formData.pic}
                            onChange={(val) => {
                              headerUserEditedRef.current = true;
                              handleInputChange("pic", val ?? "");
                            }}
                            options={picOptions}
                            displayKey="name"
                            valueKey="id"
                            prefillOnFocus={false}
                            size="sm"
                            bg="transparent"
                            borderColor="transparent"
                            variant="unstyled"
                            px={0}
                            py={0}
                            _focus={{ boxShadow: "none", outline: "none" }}
                            _focusVisible={{ boxShadow: "none", outline: "none" }}
                            isLoading={isOptionsLoading || isSiFormLoading}
                            color="white"
                            placeholder="Select PIC..."
                            _placeholder={{ color: "whiteAlpha.800" }}
                            style={{ color: "white" }}
                            {...getDeleteSelectProps("pic", handleDeletedPicOption)}
                          />
                        )}
                      </FormControl>
                      <FormControl display="contents">
                        <FormLabel htmlFor="date-delivery" fontWeight="bold" textTransform="uppercase" m={0}>
                          DATE :
                        </FormLabel>
                        <DmyFreeDateInput
                          id="date-delivery"
                          value={formData.date}
                          onChange={(nextValue) => {
                            headerUserEditedRef.current = true;
                            handleInputChange("date", nextValue);
                          }}
                          size="sm"
                          fontWeight="semibold"
                          variant="unstyled"
                          bg="transparent"
                          color="white"
                        />
                      </FormControl>
                      <FormControl display="contents">
                        <FormLabel htmlFor="deadline-delivery" fontWeight="bold" textTransform="uppercase" m={0}>
                          {isDeliveryConfirmation ? "DELIVERY DATE :" : "DEADLINE :"}
                        </FormLabel>
                        <DmyFreeDateInput
                          id="deadline-delivery"
                          value={formData.deadline}
                          onChange={(nextValue) => {
                            headerUserEditedRef.current = true;
                            handleInputChange("deadline", nextValue);
                          }}
                          size="sm"
                          fontWeight="semibold"
                          variant="unstyled"
                          bg="transparent"
                          color="white"
                        />
                      </FormControl>
                      <FormControl display="contents">
                        <FormLabel htmlFor="location-delivery" fontWeight="bold" textTransform="uppercase" m={0}>
                          LOCATION :
                        </FormLabel>
                        {isDeliveryLike ? (
                          <MasterOptionPicker
                            id="location-delivery"
                            savedName={formData.to}
                            savedId={formData.toId}
                            pendingSelection={masterPending.location}
                            onPendingChange={(selection) =>
                              setMasterPending((prev) => ({ ...prev, location: selection }))
                            }
                            onConfirm={(selection) => saveMasterOption("location", selection)}
                            onAddNew={(name) => saveMasterOption("location", { name, id: null })}
                            isConfirming={savingMasterField === "location"}
                            options={toOptions}
                            onSearchChange={setQTo}
                            isLoading={isOptionsLoading || isSiFormLoading}
                            onOptionsRefresh={refreshFormOptions}
                            placeholder="Select location..."
                            color="white"
                            bg="transparent"
                            borderColor="transparent"
                            fontWeight="semibold"
                            {...getDeleteSelectProps("to", handleDeletedLocationOption)}
                            {...getUpdateSelectProps("to", handleUpdatedLocationOption)}
                          />
                        ) : (
                          <SearchableSelect
                            allowFreeText
                            id="location-delivery"
                            value={formData.to}
                            onChange={(nextVal) => {
                              headerUserEditedRef.current = true;
                              handleInputChange("to", nextVal);
                              handleInputChange("toId", getTextOptionIdByValue(toOptions, nextVal));
                              setQTo(nextVal);
                            }}
                            onSearchChange={setQTo}
                            options={toOptions}
                            isLoading={isOptionsLoading || isSiFormLoading}
                            size="sm"
                            fontWeight="semibold"
                            variant="unstyled"
                            bg="transparent"
                            color="white"
                            placeholder="Select or type location..."
                            _placeholder={{ color: "whiteAlpha.800" }}
                            {...getDeleteSelectProps("to", handleDeletedToOption)}
                          />
                        )}
                      </FormControl>
                    </>
                  )}
                </Grid>
              </Box>
            </Grid>

            <Box>
              <Text fontSize="sm" fontWeight="bold" mb={2}>
                {isDeliveryLike
                  ? "CARGO TO BE DELIVERED TO THE VESSEL:"
                  : isShippingAdvise
                    ? "CARGO TO BE INCLUDED IN THIS SHIPPING ADVISE:"
                    : "CARGO TO BE INCLUDED IN THIS SHIPPING INSTRUCTION:"}
              </Text>
              <Box overflowX="auto">
                {usesStocklistCargoLayout ? (
                  <VStack align="stretch" spacing={3}>
                    <Table variant="simple" size="sm" border="1px" borderColor="gray.300">
                      <Thead bg="gray.100">
                        <Tr>
                          <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">SUPPLIER</Th>
                          <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">PO NUMBER</Th>
                          <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">BOXES</Th>
                          <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">KG</Th>
                          <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">CBM</Th>
                          <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold" bg="yellow.200">VW</Th>
                          <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold" textAlign="center">LWH</Th>
                          <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">ORIGIN</Th>
                          <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">WAREHOUSE ID</Th>
                          <Th py={2} px={2} fontSize="xs" fontWeight="bold">STOCKLIST ID</Th>
                        </Tr>
                      </Thead>
                      <Tbody>
                        {cargoItems.map((item, index) => (
                          <Tr key={item.id} bg={index % 2 === 0 ? "white" : "gray.50"}>
                            <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{item.supplier || "-"}</Td>
                            <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{item.poNumber || "-"}</Td>
                            <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{formatApiNumericDisplay(item.boxesRaw ?? item.boxes)}</Td>
                            <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{formatApiNumericDisplay(item.kgRaw ?? item.kg)}</Td>
                            <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{formatApiNumericDisplay(item.cbmRaw ?? item.cbm)}</Td>
                            <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" bg="yellow.100">{formatApiNumericDisplay(item.vwRaw ?? item.vw)}</Td>
                            <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" textAlign="center">{item.lwh || "-"}</Td>
                            <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{item.origin || "-"}</Td>
                            <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" whiteSpace="pre-line">{(item.warehouseLines || item.warehouseId) || "-"}</Td>
                            <Td py={2} px={2} fontSize="xs">{item.stockItemId || "-"}</Td>
                          </Tr>
                        ))}
                        <Tr bg="gray.100" fontWeight="bold">
                          <Td colSpan={2} borderRight="1px" borderColor="gray.300" py={4} px={4} fontSize="xs">
                            CARGO TO BE SHIPPED:
                          </Td>
                          <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{formatApiNumericDisplay(totals.boxes)}</Td>
                          <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{formatApiNumericDisplay(totals.kg)}</Td>
                          <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs"></Td>
                          <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" bg="yellow.100">{formatApiNumericDisplay(formData.totalVw)}</Td>
                          <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs"></Td>
                          <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs"></Td>
                          <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs"></Td>
                          <Td py={2} px={2} fontSize="xs"></Td>
                        </Tr>
                        <Tr bg="yellow.50">
                          <Td borderRight="1px" borderColor="gray.300" py={2} px={4} fontSize="xs" fontWeight="bold">
                            PACKED AS:
                          </Td>
                          <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs"></Td>
                          <Td borderRight="1px" borderColor="gray.300" py={1} px={2} fontSize="xs" bg="orange.100">
                            <Input
                              id="totalPackedQuantity"
                              type="number"
                              value={formData.totalPackedQuantity}
                              onChange={(e) => {
                                packedTotalsUserEditedRef.current = true;
                                handleInputChange("totalPackedQuantity", e.target.value);
                              }}
                              size="xs"
                              variant="unstyled"
                              bg="transparent"
                              fontWeight="semibold"
                            />
                          </Td>
                          <Td borderRight="1px" borderColor="gray.300" py={1} px={2} fontSize="xs" bg="orange.100">
                            <Input
                              id="totalPackedWeight"
                              type="number"
                              step="0.01"
                              value={formData.totalPackedWeight}
                              onChange={(e) => {
                                packedTotalsUserEditedRef.current = true;
                                handleInputChange("totalPackedWeight", e.target.value);
                              }}
                              size="xs"
                              variant="unstyled"
                              bg="transparent"
                              fontWeight="semibold"
                            />
                          </Td>
                          <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs"></Td>
                          <Td borderRight="1px" borderColor="gray.300" py={1} px={2} fontSize="xs" bg="yellow.100">
                            <Input
                              id="totalPackedVw"
                              type="number"
                              step="0.01"
                              value={formData.totalPackedVw}
                              onChange={(e) => {
                                packedTotalsUserEditedRef.current = true;
                                handleInputChange("totalPackedVw", e.target.value);
                              }}
                              size="xs"
                              variant="unstyled"
                              bg="transparent"
                              fontWeight="semibold"
                            />
                          </Td>
                          <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs"></Td>
                          <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs"></Td>
                          <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs"></Td>
                          <Td py={2} px={2} fontSize="xs"></Td>
                        </Tr>
                        <Tr bg="gray.100">
                          <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">
                            PO NUMBER
                          </Td>
                          <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">
                            DG / UN NUMBER
                          </Td>
                          <Td colSpan={8} py={2} px={2} fontSize="xs"></Td>
                        </Tr>
                        {shippingInstructionDgRows(cargoItems).map((item, index) => (
                          <Tr key={`dg-${item.id}`} bg={index % 2 === 0 ? "white" : "gray.50"}>
                            <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{item.poNumber || "-"}</Td>
                            <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{getDgUnFromItem(item) || "-"}</Td>
                            <Td colSpan={8} py={2} px={2} fontSize="xs"></Td>
                          </Tr>
                        ))}
                      </Tbody>
                    </Table>
                  </VStack>
                ) : (
                  <Table variant="simple" size="sm" border="1px" borderColor="gray.300">
                    <Thead bg="gray.100">
                      <Tr>
                        {isDeliveryLike ? (
                          <>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">SI NO</Th>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">AWB NO</Th>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">ORIGIN</Th>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">WAREHOUSE ID</Th>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">SUPPLIER</Th>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">PO#</Th>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">BOXES</Th>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">KG</Th>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">LWH TEXT</Th>
                            <Th py={2} px={2} fontSize="xs" fontWeight="bold" bg="orange.200">STOCKITEM ID</Th>
                          </>
                        ) : (
                          <>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">ORIGIN</Th>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">Warehouse</Th>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">SUPPLIER</Th>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">PO NUMBER</Th>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">DG/UN</Th>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">BOXES</Th>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">KG</Th>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">CBM</Th>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold" textAlign="center">LWH</Th>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold" bg="yellow.200">VW</Th>
                            <Th borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" fontWeight="bold">StockitemID</Th>
                          </>
                        )}
                      </Tr>
                    </Thead>
                    <Tbody>
                      {cargoItems.map((item, index) => (
                        <Tr key={item.id} bg={index % 2 === 0 ? "white" : "gray.50"}>
                          {isDeliveryLike ? (
                            <>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{item.siNumber || "-"}</Td>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{item.awbNumber || "-"}</Td>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{item.origin || "-"}</Td>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" whiteSpace="pre-line">{(item.warehouseLines || item.warehouseId) || "-"}</Td>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{item.supplier || "-"}</Td>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{item.poNumber || "-"}</Td>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{formatApiNumericDisplay(item.boxesRaw ?? item.boxes)}</Td>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{formatApiNumericDisplay(item.kgRaw ?? item.kg)}</Td>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" textAlign="center">{item.lwh || "-"}</Td>
                              <Td py={2} px={2} fontSize="xs" bg="orange.50">{item.stockItemId || "-"}</Td>
                            </>
                          ) : (
                            <>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{item.origin}</Td>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" whiteSpace="pre-line">
                                {(item.warehouseLines || item.warehouseId) || ""}
                              </Td>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{item.supplier}</Td>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{item.poNumber}</Td>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{item.dg_un || ""}</Td>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{formatApiNumericDisplay(item.boxesRaw ?? item.boxes)}</Td>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{formatApiNumericDisplay(item.kgRaw ?? item.kg)}</Td>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{formatApiNumericDisplay(item.cbmRaw ?? item.cbm)}</Td>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" textAlign="center">{item.lwh}</Td>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" bg="yellow.100">{formatApiNumericDisplay(item.vwRaw ?? item.vw)}</Td>
                              <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{item.stockItemId || ""}</Td>
                            </>
                          )}
                        </Tr>
                      ))}
                      <Tr bg="gray.100" fontWeight="bold">
                        <Td colSpan={isDeliveryLike ? 6 : 5} borderRight="1px" borderColor="gray.300" py={4} px={4} fontSize="xs">
                          {isDeliveryLike ? "CARGO TO BE DELIVERED:" : "CARGO TO BE SHIPPED:"}
                        </Td>
                        <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{formatApiNumericDisplay(totals.boxes)}</Td>
                        <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs">{formatApiNumericDisplay(totals.kg)}</Td>
                        {!isDeliveryLike && <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs"></Td>}
                        <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs"></Td>
                        {isDeliveryLike && <Td py={2} px={2} fontSize="xs"></Td>}
                        {!isDeliveryLike && (
                          <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs" bg="yellow.100">{formatApiNumericDisplay(formData.totalVw)}</Td>
                        )}
                        {!isDeliveryLike && <Td py={2} px={2} fontSize="xs" borderRight="1px" borderColor="gray.300"></Td>}
                      </Tr>
                      {!isShippingAdvise && (
                        <Tr bg="gray.50">
                          <Td
                            colSpan={isDeliveryLike ? 6 : 5}
                            borderRight="1px"
                            borderColor="gray.300"
                            py={2}
                            px={4}
                            fontSize="xs"
                            fontWeight="bold"
                          >
                            PACKED AS:
                          </Td>
                          <Td borderRight="1px" borderColor="gray.300" py={1} px={2} fontSize="xs" bg="orange.100">
                            <Input
                              id="totalPackedQuantity"
                              type="number"
                              value={formData.totalPackedQuantity}
                              onChange={(e) => {
                                packedTotalsUserEditedRef.current = true;
                                handleInputChange("totalPackedQuantity", e.target.value);
                              }}
                              size="xs"
                              variant="unstyled"
                              bg="transparent"
                              fontWeight="semibold"
                            />
                          </Td>
                          <Td borderRight="1px" borderColor="gray.300" py={1} px={2} fontSize="xs" bg="orange.100">
                            <Input
                              id="totalPackedWeight"
                              type="number"
                              step="0.01"
                              value={formData.totalPackedWeight}
                              onChange={(e) => {
                                packedTotalsUserEditedRef.current = true;
                                handleInputChange("totalPackedWeight", e.target.value);
                              }}
                              size="xs"
                              variant="unstyled"
                              bg="transparent"
                              fontWeight="semibold"
                            />
                          </Td>
                          <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs"></Td>
                          {isDeliveryLike && <Td py={2} px={2} fontSize="xs"></Td>}
                          {!isDeliveryLike && (
                            <Td borderRight="1px" borderColor="gray.300" py={2} px={2} fontSize="xs"></Td>
                          )}
                          {!isDeliveryLike && (
                            <Td borderRight="1px" borderColor="gray.300" py={1} px={2} fontSize="xs" bg="yellow.100">
                              <Input
                                id="totalPackedVw"
                                type="number"
                                step="0.01"
                                value={formData.totalPackedVw}
                                onChange={(e) => {
                                  packedTotalsUserEditedRef.current = true;
                                  handleInputChange("totalPackedVw", e.target.value);
                                }}
                                size="xs"
                                variant="unstyled"
                                bg="transparent"
                                fontWeight="semibold"
                              />
                            </Td>
                          )}
                        </Tr>
                      )}
                    </Tbody>
                  </Table>
                )}
              </Box>
            </Box>
            {isDeliveryLike && (
              <Box mt={4} p={3} border="1px" borderColor="gray.200" borderRadius="md" bg="gray.50">
                <Flex align="center" justify="space-between" mb={2}>
                  <Text fontSize="sm" fontWeight="bold">
                    POD / DELIVERY NOTE
                  </Text>
                  <HStack spacing={2}>
                    <Text fontSize="xs" color="gray.600">
                      Do not show
                    </Text>
                    <Switch
                      colorScheme="green"
                      isChecked={Boolean(formData.showPodDeliveryNote)}
                      onChange={(e) => {
                        showPodDeliveryNoteUserControlledRef.current = true;
                        podDeliveryNoteUserEditedRef.current = true;
                        handleInputChange("showPodDeliveryNote", e.target.checked);
                      }}
                    />
                    <Text fontSize="xs" color="gray.600">
                      Show
                    </Text>
                  </HStack>
                </Flex>
                {formData.showPodDeliveryNote && (
                  <PdfSafeTextarea
                    value={formData.podDeliveryNote || ""}
                    onChange={(e) => {
                      podDeliveryNoteUserEditedRef.current = true;
                      handleInputChange("podDeliveryNote", e.target.value);
                    }}
                    size="sm"
                    rows={5}
                    placeholder="Enter POD / delivery note details..."
                    bg="white"
                  />
                )}
              </Box>
            )}
          </Box>

          {/* Right Section: Agent / Consignee (same as shipping instruction) */}
          <Box bg="orange.50" p={3} border="1px" borderColor="orange.200">
              <Grid templateColumns="1fr 2fr" gap={2} fontSize="sm">
                <FormControl display="contents">
                  <FormLabel htmlFor="selectAgent" fontWeight="bold" m={0}>
                    Select Agent:
                  </FormLabel>
                  <SearchableSelect
                    id="selectAgent"
                    value={formData.selectAgent}
                    onChange={async (val) => {
                      const v = val ?? "";
                      handleInputChange("selectAgent", v);
                      handleInputChange("selectConsignee", "");
                      setRequiredAgentCneeId(null);
                      const selectedName = v !== "" ? getOptionNameById(agentOptions, v) : "";
                      setQAgent(selectedName);
                      setQCnee("");

                      // Persist selected agent, and clear consignee selection for the new agent
                      try {
                        setIsSiFormLoading(true);
                        let currentId = siFormId;
                        if (!currentId) {
                          const latestBefore = await loadFormLatest({ latest_only: true });
                          currentId = latestBefore?.id ?? null;
                          if (currentId) setSiFormId(currentId);
                        }
                        if (!isShippingAdvise && !currentId) return;

                        const updated = await saveForm(
                          buildSavePayloadWithId(currentId, omitNullPayloadFields({
                            agent_id: v !== "" ? Number(v) : null,
                            agent_cnee_id: null,
                          }))
                        );
                        if (updated?.id != null) setSiFormId(updated.id);
                        applySiFormResponse(updated, { lockedConsigneeId: "" });
                      } catch (e) {
                        console.error("Failed to update SI form by agent:", e);
                        showFormSaveError(toast, e, "Failed to save form");
                      } finally {
                        setIsSiFormLoading(false);
                      }
                    }}
                    onSearchChange={(txt) => {
                      setQAgent(txt ?? "");
                      setQCnee("");
                    }}
                    prefillOnFocus={false}
                    options={agentOptions}
                    displayKey="name"
                    valueKey="id"
                    size="sm"
                    bg="transparent"
                    borderColor="transparent"
                    variant="unstyled"
                    px={0}
                    py={0}
                    _focus={{ boxShadow: "none", outline: "none" }}
                    _focusVisible={{ boxShadow: "none", outline: "none" }}
                    isLoading={isOptionsLoading || isSiFormLoading}
                    placeholder="Select agent..."
                  />
                </FormControl>

                <FormControl display="contents">
                  <FormLabel htmlFor="selectConsignee" fontWeight="bold" m={0}>
                    Select Consignee:
                  </FormLabel>
                  <SearchableSelect
                    id="selectConsignee"
                    value={formData.selectConsignee}
                    onChange={async (val) => {
                      const v = val ?? "";
                      handleInputChange("selectConsignee", v);
                      const selectedName = v !== "" ? getOptionNameById(consigneeOptions, v) : "";
                      setQCnee(selectedName);
                      setQSi("");

                      // When a consignee is chosen: update SI form, then render returned form
                      if (v === "") return;
                      try {
                        setIsSiFormLoading(true);
                        setRequiredAgentCneeId(Number(v));

                        // Ensure we have a record id to update (latest record flow)
                        let currentId = siFormId;
                        if (!currentId) {
                          const latestBefore = await loadFormLatest({ latest_only: true });
                          currentId = latestBefore?.id ?? null;
                          if (currentId) setSiFormId(currentId);
                        }
                        if (!isShippingAdvise && !currentId) return;

                        const updated = await saveForm(
                          buildSavePayloadWithId(currentId, { agent_cnee_id: Number(v) })
                        );
                        if (updated?.id != null) setSiFormId(updated.id);
                        applySiFormResponse(updated, {
                          lockedConsigneeId: v,
                          lockedAgentId: formData.selectAgent,
                        });
                      } catch (e) {
                        console.error("Failed to load SI form by consignee:", e);
                        showFormSaveError(toast, e, "Failed to save form");
                      } finally {
                        setIsSiFormLoading(false);
                      }
                    }}
                    onSearchChange={(txt) => {
                      setQCnee(txt ?? "");
                      setQSi("");
                    }}
                    prefillOnFocus={false}
                    options={consigneeOptions}
                    displayKey="name"
                    valueKey="id"
                    size="sm"
                    bg="transparent"
                    borderColor="transparent"
                    variant="unstyled"
                    px={0}
                    py={0}
                    _focus={{ boxShadow: "none", outline: "none" }}
                    _focusVisible={{ boxShadow: "none", outline: "none" }}
                    isLoading={isOptionsLoading || isSiFormLoading}
                    isDisabled={!formData.selectAgent}
                    placeholder="Select consignee..."
                  />
                </FormControl>

                <FormControl display="contents">
                  <FormLabel htmlFor="company" fontWeight="bold" m={0} fontSize="sm">
                    Company:
                  </FormLabel>
                  <Input
                    id="company"
                    value={formData.company}
                    onChange={(e) => handleInputChange("company", e.target.value)}
                    size="sm"
                    variant="unstyled"
                    bg="transparent"

                  />
                </FormControl>

                <FormControl display="contents">
                  <FormLabel htmlFor="consigneeAddress1" fontWeight="bold" m={0} fontSize="sm">
                    {isShippingAdvise ? "Address1:" : "Address 1:"}
                  </FormLabel>
                  <Input
                    id="consigneeAddress1"
                    value={formData.consigneeAddress1}
                    onChange={(e) => handleInputChange("consigneeAddress1", e.target.value)}
                    size="sm"
                    variant="unstyled"
                    bg="transparent"

                  />
                </FormControl>

                <FormControl display="contents">
                  <FormLabel htmlFor="consigneeAddress2" fontWeight="bold" m={0} fontSize="sm">
                    {isShippingAdvise ? "Address2:" : "Address 2:"}
                  </FormLabel>
                  <Input
                    id="consigneeAddress2"
                    value={formData.consigneeAddress2}
                    onChange={(e) => handleInputChange("consigneeAddress2", e.target.value)}
                    size="sm"
                    variant="unstyled"
                    bg="transparent"

                  />
                </FormControl>

                <FormControl display="contents">
                  <FormLabel htmlFor="consigneePostcode" fontWeight="bold" m={0} fontSize="sm">
                    Post code:
                  </FormLabel>
                  <Input
                    id="consigneePostcode"
                    value={formData.consigneePostcode}
                    onChange={(e) => handleInputChange("consigneePostcode", e.target.value)}
                    size="sm"
                    variant="unstyled"
                    bg="transparent"

                  />
                </FormControl>

                <FormControl display="contents">
                  <FormLabel htmlFor="consigneeCity" fontWeight="bold" m={0} fontSize="sm">
                    City:
                  </FormLabel>
                  <Input
                    id="consigneeCity"
                    value={formData.consigneeCity}
                    onChange={(e) => handleInputChange("consigneeCity", e.target.value)}
                    size="sm"
                    variant="unstyled"
                    bg="transparent"

                  />
                </FormControl>

                <FormControl display="contents">
                  <FormLabel htmlFor="consigneeCountry" fontWeight="bold" m={0} fontSize="sm">
                    Country:
                  </FormLabel>
                  <Input
                    id="consigneeCountry"
                    value={formData.consigneeCountry}
                    onChange={(e) => handleInputChange("consigneeCountry", e.target.value)}
                    size="sm"
                    variant="unstyled"
                    bg="transparent"

                  />
                </FormControl>

                <FormControl display="contents">
                  <FormLabel htmlFor="regNo" fontWeight="bold" m={0} fontSize="sm">
                    RegNo:
                  </FormLabel>
                  <Input
                    id="regNo"
                    value={formData.regNo}
                    onChange={(e) => handleInputChange("regNo", e.target.value)}
                    size="sm"
                    variant="unstyled"
                    bg="transparent"

                  />
                </FormControl>

                <FormControl display="contents">
                  <FormLabel htmlFor="consigneeEmail" fontWeight="bold" m={0} fontSize="sm">
                    E-mail 1:
                  </FormLabel>
                  <Input
                    id="consigneeEmail"
                    value={formData.consigneeEmail}
                    onChange={(e) => handleInputChange("consigneeEmail", e.target.value)}
                    size="sm"
                    variant="unstyled"
                    bg="transparent"

                  />
                </FormControl>

                <FormControl display="contents">
                  <FormLabel htmlFor="consigneePhone" fontWeight="bold" m={0} fontSize="sm">
                    {isShippingAdvise ? "Phone1:" : "Phone 1:"}
                  </FormLabel>
                  <Input
                    id="consigneePhone"
                    value={formData.consigneePhone}
                    onChange={(e) => handleInputChange("consigneePhone", e.target.value)}
                    size="sm"
                    variant="unstyled"
                    bg="transparent"

                  />
                </FormControl>

                <FormControl display="contents">
                  <FormLabel htmlFor="consigneePhone2" fontWeight="bold" m={0} fontSize="sm">
                    {isShippingAdvise ? "Phone2:" : "Phone 2:"}
                  </FormLabel>
                  <Input
                    id="consigneePhone2"
                    value={formData.consigneePhone2 || ""}
                    onChange={(e) => handleInputChange("consigneePhone2", e.target.value)}
                    size="sm"
                    variant="unstyled"
                    bg="transparent"

                  />
                </FormControl>

                <FormControl display="contents">
                  <FormLabel htmlFor="web" fontWeight="bold" m={0} fontSize="sm">
                    Web:
                  </FormLabel>
                  <Input
                    id="web"
                    value={formData.web}
                    onChange={(e) => handleInputChange("web", e.target.value)}
                    size="sm"
                    variant="unstyled"
                    bg="transparent"

                  />
                </FormControl>

                <FormControl display="contents">
                  <FormLabel htmlFor="agentsPIC" fontWeight="bold" m={0} fontSize="sm" >
                    Agents PIC:
                  </FormLabel>
                  <Input
                    id="agentsPIC"
                    value={formData.agentsPIC}
                    onChange={(e) => handleInputChange("agentsPIC", e.target.value)}
                    size="sm"
                    variant="unstyled"
                    bg="transparent"

                  />
                </FormControl>

                <FormControl display="contents">
                  <FormLabel htmlFor="warnings" fontWeight="bold" m={0} fontSize="sm">
                    Warnings:
                  </FormLabel>
                  <Textarea
                    id="warnings"
                    value={formData.warnings || ""}
                    onChange={(e) => handleInputChange("warnings", e.target.value)}
                    size="sm"
                    rows={8}
                    variant="unstyled"
                    bg="transparent"
                  />
                </FormControl>
              </Grid>
            </Box>
        </Grid>

      </Box>

      <Modal
        isOpen={isPdfPreviewOpen}
        onClose={handleClosePdfPreview}
        size="full"
        scrollBehavior="inside"
      >
        <ModalOverlay />
        <ModalContent m={4} maxH="calc(100vh - 2rem)">
          <ModalHeader>
            Preview
          </ModalHeader>
          <ModalCloseButton />
          <ModalBody p={0} display="flex" flexDirection="column" flex="1" minH={0}>
            {isPdfPreviewLoading ? (
              <Flex align="center" justify="center" minH="60vh">
                <Spinner size="lg" />
              </Flex>
            ) : pdfPreviewUrl ? (
              <iframe
                ref={pdfPreviewIframeRef}
                title="PDF preview"
                src={pdfPreviewUrl}
                style={{
                  border: 0,
                  width: "100%",
                  minHeight: "70vh",
                  flex: 1,
                }}
              />
            ) : null}
          </ModalBody>
          <ModalFooter gap={2} flexWrap="wrap">
            <Button variant="ghost" onClick={handleClosePdfPreview}>
              Close
            </Button>
            <Button
              leftIcon={<Icon as={MdDownload} />}
              variant="outline"
              onClick={handleDownloadShippingPdf}
            >
              Download
            </Button>
            <Button
              leftIcon={<Icon as={MdPrint} />}
              colorScheme="blue"
              onClick={handlePrintFromPdfPreview}
              isDisabled={!pdfPreviewUrl}
            >
              Print
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </Box>
  );
}
