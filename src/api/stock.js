// Stock API functions
import { getApiEndpoint } from "../config/api";
import api from "./axios";
import { sanitizeStockCreateLine } from "../utils/stockCreatePayload";
import { isStockEmptyPresence, STOCK_EMPTY_FILTER_PARAMS } from "../utils/stockListFetchParams";
import { buildStockListOptionsFilterParams } from "../utils/stockListOptionFilters";
import { formatIdsParam } from "./ledgerShared";

// Import the global modal system
import { showApiModal } from "../components/ApiModal";

// Search params for the option lists added to POST /api/stock/list/options
const STOCK_OPTION_SEARCH_PARAMS = [
  "q_client",
  "q_vessel",
  "q_so",
  "q_si_number",
  "q_si_combined",
  "q_di_no",
  "q_po_text",
  "q_req_no",
  "q_stock_item_id",
  "q_warehouse",
];

// Helper function to handle API errors and show modals
const handleApiError = (error, operation) => {
  console.error(`${operation} failed:`, error);

  let errorMessage = error.message || `Failed to ${operation.toLowerCase()}`;

  // Network errors (CORS, connection refused, etc.)
  if (error.name === "TypeError" && error.message.includes("Failed to fetch")) {
    errorMessage =
      "Cannot connect to backend server. Please check if the server is running and CORS is properly configured.";
  }

  // HTTP errors (4xx, 5xx) - Extract detailed error message from response
  if (error.response) {
    const responseData = error.response.data;

    // Check for JSON-RPC error format
    if (responseData && responseData.result && responseData.result.status === 'error') {
      errorMessage = responseData.result.message || errorMessage;
    }
    // Check for direct error message in response
    else if (responseData && responseData.message) {
      errorMessage = responseData.message;
    }
    // Check for error in response data
    else if (responseData && responseData.error) {
      errorMessage = responseData.error;
    }
    // Fallback to status-based message
    else {
      errorMessage = `Backend error (${error.response.status}): ${errorMessage}`;
    }
  }

  // Show error modal
  showApiModal("error", `${operation} Failed`, errorMessage);

  throw new Error(errorMessage);
};

// Load destination / via hub / AP destination dropdown options for stock list forms
export const getStockListOptionsApi = async (params = {}) => {
  try {
    const {
      q_destination = "",
      q_narvi_stock_via_hub1 = "",
      q_narvi_stock_via_hub2 = "",
      q_narvi_stock_ap_destination = "",
      q_narvi_stock_location = "",
      q_origin_text = "",
      page = 1,
      page_size = 50,
    } = params;

    // Selected filters (same names as /api/stock/list) narrow every option list; q_* searches one list.
    const payload = { page, page_size, ...buildStockListOptionsFilterParams(params) };
    STOCK_OPTION_SEARCH_PARAMS.forEach((key) => {
      const text = params[key] != null ? String(params[key]).trim() : "";
      if (text) payload[key] = text;
    });
    const destQ =
      q_destination != null && String(q_destination).trim() !== ""
        ? String(q_destination).trim()
        : "";
    if (destQ) payload.q_destination = destQ;

    const viaHub1Q =
      q_narvi_stock_via_hub1 != null && String(q_narvi_stock_via_hub1).trim() !== ""
        ? String(q_narvi_stock_via_hub1).trim()
        : "";
    const viaHub2Q =
      q_narvi_stock_via_hub2 != null && String(q_narvi_stock_via_hub2).trim() !== ""
        ? String(q_narvi_stock_via_hub2).trim()
        : "";
    const apDestQ =
      q_narvi_stock_ap_destination != null && String(q_narvi_stock_ap_destination).trim() !== ""
        ? String(q_narvi_stock_ap_destination).trim()
        : "";
    const locationQ =
      q_narvi_stock_location != null && String(q_narvi_stock_location).trim() !== ""
        ? String(q_narvi_stock_location).trim()
        : "";
    const originTextQ =
      q_origin_text != null && String(q_origin_text).trim() !== ""
        ? String(q_origin_text).trim()
        : "";

    if (viaHub1Q) payload.q_narvi_stock_via_hub1 = viaHub1Q;
    if (viaHub2Q) payload.q_narvi_stock_via_hub2 = viaHub2Q;
    if (apDestQ) payload.q_narvi_stock_ap_destination = apDestQ;
    if (locationQ) payload.q_narvi_stock_location = locationQ;
    if (originTextQ) payload.q_origin_text = originTextQ;

    const response = await api.post(getApiEndpoint("STOCK_LIST_OPTIONS"), payload);
    const data = response.data || response;
    const res = data.result || data;

    if (data.result && data.result.status === "error") {
      throw new Error(data.result.message || "Failed to fetch stock list options");
    }
    if (data.status === "error") {
      throw new Error(data.message || "Failed to fetch stock list options");
    }

    const source = data.status === "success" || res?.status === "success" ? (res || data) : data;
    return {
      destination_options: Array.isArray(source.destination_options) ? source.destination_options : [],
      destination_total_count: source.destination_total_count ?? 0,
      destination_total_pages: source.destination_total_pages ?? 0,
      narvi_stock_via_hub1_options: Array.isArray(source.narvi_stock_via_hub1_options)
        ? source.narvi_stock_via_hub1_options
        : [],
      narvi_stock_via_hub1_total_count: source.narvi_stock_via_hub1_total_count ?? 0,
      narvi_stock_via_hub1_total_pages: source.narvi_stock_via_hub1_total_pages ?? 0,
      narvi_stock_via_hub2_options: Array.isArray(source.narvi_stock_via_hub2_options)
        ? source.narvi_stock_via_hub2_options
        : [],
      narvi_stock_via_hub2_total_count: source.narvi_stock_via_hub2_total_count ?? 0,
      narvi_stock_via_hub2_total_pages: source.narvi_stock_via_hub2_total_pages ?? 0,
      narvi_stock_ap_destination_options: Array.isArray(source.narvi_stock_ap_destination_options)
        ? source.narvi_stock_ap_destination_options
        : [],
      narvi_stock_ap_destination_total_count: source.narvi_stock_ap_destination_total_count ?? 0,
      narvi_stock_ap_destination_total_pages: source.narvi_stock_ap_destination_total_pages ?? 0,
      origin_text_options: Array.isArray(source.origin_text_options) ? source.origin_text_options : [],
      origin_text_total_count: source.origin_text_total_count ?? 0,
      origin_text_total_pages: source.origin_text_total_pages ?? 0,
      client_options: Array.isArray(source.client_options) ? source.client_options : [],
      vessel_options: Array.isArray(source.vessel_options) ? source.vessel_options : [],
      so_options: Array.isArray(source.so_options) ? source.so_options : [],
      si_number_options: Array.isArray(source.si_number_options) ? source.si_number_options : [],
      si_combined_options: Array.isArray(source.si_combined_options) ? source.si_combined_options : [],
      di_no_options: Array.isArray(source.di_no_options) ? source.di_no_options : [],
      po_text_options: Array.isArray(source.po_text_options) ? source.po_text_options : [],
      req_no_options: Array.isArray(source.req_no_options) ? source.req_no_options : [],
      stock_item_id_options: Array.isArray(source.stock_item_id_options) ? source.stock_item_id_options : [],
      warehouse_options: Array.isArray(source.warehouse_options) ? source.warehouse_options : [],
      page: source.page ?? page,
      page_size: source.page_size ?? page_size,
    };
  } catch (error) {
    console.error("Get stock list options error:", error);
    handleApiError(error, "Get stock list options");
    throw error;
  }
};

const STOCK_SEMANTIC_SORTS = new Set([
  "origin_ap_destination",
  "via_hub",
  "via_hub_ap_destination",
  "via_hub_via_hub2",
  "via_hub_via_hub2_ap_destination",
  "effective_hub",
  "vessel_name",
  "stock_status",
  "via_hub_status",
  "vessel_status",
  "vessel_via_hub_status",
]);

// Get stock list with pagination and search/filters (all params passed through to backend)
export const getStockListApi = async (params = {}) => {
  try {
    const {
      page = 1,
      page_size = 50,
      sort_by = "id",
      sort_order = "desc",
      search = "",
      name = "",
      client_id,
      vessel_id,
      status = "",
      stock_status = "",
      so_id = "",
      si_number = "",
      si_combined = "",
      di_no = "",
      po_text = "",
      req_no = "",
      remarks = "",
      stock_item_id = "",
      date_on_stock = "",
      days_on_stock = "",
      days_on_stock_min = "",
      days_on_stock_max = "",
      narvi_stock_via_hub1,
      narvi_stock_via_hub2,
      narvi_stock_ap_destination,
      narvi_stock_destination,
      origin_text = "",
      supplier_id,
      warehouse_id,
      warehouse_new,
      currency_id,
      active, // no default; only include if caller explicitly passes it
      has_destination,
      brand_issue,
      create_date_from = "",
      create_date_to = "",
      date_on_stock_from = "",
      date_on_stock_to = "",
      fetch_all = false,
    } = params;

    const requestParams = {};

    // ids filter: comma-separated stock list record ids (spec 014); omitted when empty
    const idsParam = formatIdsParam(params.ids);
    if (idsParam) requestParams.ids = idsParam;

    const useFetchAll = fetch_all === true || fetch_all === "true";
    if (useFetchAll) {
      requestParams.fetch_all = true;
    } else {
      requestParams.page = page;
      requestParams.page_size = page_size;
    }

    const resolvedSortBy = params.sort_by != null && String(params.sort_by).trim() !== ""
      ? String(params.sort_by).trim()
      : sort_by;

    requestParams.sort_by = resolvedSortBy;

    if (!STOCK_SEMANTIC_SORTS.has(resolvedSortBy)) {
      requestParams.sort_order = params.sort_order != null && String(params.sort_order).trim() !== ""
        ? String(params.sort_order).trim()
        : sort_order;
    }

    const trimmedSearch = search ? String(search).trim() : "";
    const trimmedName = name ? String(name).trim() : "";
    if (trimmedSearch) {
      requestParams.search = trimmedSearch;
    } else if (trimmedName) {
      // Only pass name when search is not passed
      requestParams.name = trimmedName;
    }

    if (client_id != null && client_id !== "") requestParams.client_id = client_id;
    if (vessel_id != null && vessel_id !== "") requestParams.vessel_id = vessel_id;
    // Backend expects stock_status: repeated param per value e.g. &stock_status=pending&stock_status=stock
    const statusVal = (stock_status != null && String(stock_status).trim() !== "") ? String(stock_status).trim() : (status != null && String(status).trim() !== "" ? String(status).trim() : "");
    if (Array.isArray(stock_status) && stock_status.length > 0) {
      const statusArr = stock_status.map((s) => (s != null ? String(s).trim() : "")).filter(Boolean);
      if (statusArr.length > 0) requestParams.stock_status = statusArr;
    } else if (statusVal !== "") {
      requestParams.stock_status = statusVal;
    }
    if (so_id != null && String(so_id).trim() !== "") requestParams.so_id = String(so_id).trim();
    if (si_number != null && String(si_number).trim() !== "") requestParams.si_number = String(si_number).trim();
    if (si_combined != null && String(si_combined).trim() !== "") requestParams.si_combined = String(si_combined).trim();
    if (di_no != null && String(di_no).trim() !== "") requestParams.di_no = String(di_no).trim();
    if (po_text != null && String(po_text).trim() !== "") requestParams.po_text = String(po_text).trim();
    if (req_no != null && String(req_no).trim() !== "") requestParams.req_no = String(req_no).trim();
    if (remarks != null && String(remarks).trim() !== "") requestParams.remarks = String(remarks).trim();
    if (stock_item_id != null && String(stock_item_id).trim() !== "") requestParams.stock_item_id = String(stock_item_id).trim();
    const dateOnStockPresence = isStockEmptyPresence(date_on_stock);
    if (dateOnStockPresence) {
      requestParams.date_on_stock = dateOnStockPresence;
    } else if (date_on_stock != null && String(date_on_stock).trim() !== "") {
      // Backend expects date_on_stock_from instead of date_on_stock
      requestParams.date_on_stock_from = String(date_on_stock).trim();
    }
    if (create_date_from != null && String(create_date_from).trim() !== "") {
      requestParams.create_date_from = String(create_date_from).trim();
    }
    if (create_date_to != null && String(create_date_to).trim() !== "") {
      requestParams.create_date_to = String(create_date_to).trim();
    }
    if (!dateOnStockPresence && date_on_stock_from != null && String(date_on_stock_from).trim() !== "") {
      requestParams.date_on_stock_from = String(date_on_stock_from).trim();
    }
    if (!dateOnStockPresence && date_on_stock_to != null && String(date_on_stock_to).trim() !== "") {
      requestParams.date_on_stock_to = String(date_on_stock_to).trim();
    }
    // Backend expects days_on_stock_min / days_on_stock_max for "days on stock" range filter.
    // Single-value "days_on_stock" is treated as the minimum (from) value.
    const daysMin = days_on_stock_min != null && String(days_on_stock_min).trim() !== ""
      ? String(days_on_stock_min).trim()
      : (days_on_stock != null && String(days_on_stock).trim() !== "" ? String(days_on_stock).trim() : "");
    if (daysMin !== "") requestParams.days_on_stock_min = daysMin;
    if (days_on_stock_max != null && String(days_on_stock_max).trim() !== "") {
      requestParams.days_on_stock_max = String(days_on_stock_max).trim();
    }
    if (narvi_stock_via_hub1 != null && narvi_stock_via_hub1 !== "") {
      requestParams.narvi_stock_via_hub1 = narvi_stock_via_hub1;
    }
    if (narvi_stock_via_hub2 != null && narvi_stock_via_hub2 !== "") {
      requestParams.narvi_stock_via_hub2 = narvi_stock_via_hub2;
    }
    if (narvi_stock_ap_destination != null && narvi_stock_ap_destination !== "") {
      requestParams.narvi_stock_ap_destination = narvi_stock_ap_destination;
    }
    if (narvi_stock_destination != null && narvi_stock_destination !== "") {
      requestParams.narvi_stock_destination = narvi_stock_destination;
    }
    if (origin_text != null && String(origin_text).trim() !== "") {
      requestParams.origin_text = String(origin_text).trim();
    }
    if (active != null && String(active).trim() !== "") {
      requestParams.active = String(active).trim();
    }
    if (supplier_id != null && supplier_id !== "") requestParams.supplier_id = supplier_id;
    if (warehouse_id != null && warehouse_id !== "") requestParams.warehouse_id = warehouse_id;
    if (warehouse_new != null && String(warehouse_new).trim() !== "") {
      requestParams.warehouse_new = String(warehouse_new).trim();
    }
    if (currency_id != null && currency_id !== "") requestParams.currency_id = currency_id;
    if (has_destination === true || has_destination === "true") {
      requestParams.has_destination = true;
    }
    if (brand_issue != null && String(brand_issue).trim() !== "") {
      requestParams.brand_issue = String(brand_issue).trim();
    }

    for (const key of STOCK_EMPTY_FILTER_PARAMS) {
      const presence = isStockEmptyPresence(params[key]);
      if (!presence) continue;
      requestParams[key] = presence;
      if (key === "date_on_stock") {
        delete requestParams.date_on_stock_from;
        delete requestParams.date_on_stock_to;
      }
      if (key === "via_hub") delete requestParams.narvi_stock_via_hub1;
      if (key === "via_hub2") delete requestParams.narvi_stock_via_hub2;
      if (key === "ap_destination_new") delete requestParams.narvi_stock_ap_destination;
      if (key === "destination_new") {
        delete requestParams.has_destination;
        delete requestParams.narvi_stock_destination;
      }
    }

    const response = await api.get(getApiEndpoint("STOCK_LIST"), {
      params: requestParams,
    });

    const data = response.data || response;
    const res = data.result || data;

    // Check if response has error status (JSON-RPC format)
    if (data.result && data.result.status === 'error') {
      throw new Error(data.result.message || 'Failed to fetch stock list');
    }
    if (data.status === "error") {
      throw new Error(data.message || "Failed to fetch stock list");
    }

    // Return full response with pagination metadata (support flat and nested result)
    if (data.status === "success" || (res && res.status === "success")) {
      const list = Array.isArray(data.stock_list) ? data.stock_list : (Array.isArray(res?.stock_list) ? res.stock_list : []);
      const stockStatusOptions = Array.isArray(data.stock_status_options)
        ? data.stock_status_options
        : Array.isArray(res?.stock_status_options)
          ? res.stock_status_options
          : [];
      return {
        stock_list: list,
        stock_status_options: stockStatusOptions,
        count: data.count ?? res?.count ?? 0,
        total_count: data.total_count ?? res?.total_count ?? 0,
        page: data.page ?? res?.page ?? page,
        page_size: data.page_size ?? res?.page_size ?? page_size,
        total_pages: data.total_pages ?? res?.total_pages ?? 0,
        has_next: data.has_next ?? res?.has_next ?? false,
        has_previous: data.has_previous ?? res?.has_previous ?? false,
        sort_by: data.sort_by ?? res?.sort_by ?? sort_by,
        sort_order: data.sort_order ?? res?.sort_order ?? sort_order,
      };
    }

    // Fallback for non-standard response format
    const stockList = Array.isArray(data.stock_list)
      ? data.stock_list
      : Array.isArray(data)
        ? data
        : Array.isArray(data?.result)
          ? data.result
          : Array.isArray(data?.data)
            ? data.data
            : [];

    return {
      stock_list: stockList,
      count: stockList.length,
      total_count: stockList.length,
      page: page,
      page_size: page_size,
      total_pages: 1,
      has_next: false,
      has_previous: false,
      sort_by: sort_by,
      sort_order: sort_order,
    };
  } catch (error) {
    console.error("Get stock list error:", error);
    handleApiError(error, "Get stock list");
    throw error;
  }
};

// Update stock item(s) - accepts payload with lines array
// stockId can be a single ID or array of IDs for bulk updates
export const updateStockItemApi = async (stockId, stockData = {}) => {
  try {
    // If stockData is already in lines format, use it directly
    // Otherwise, wrap single item in lines array
    const payload = stockData.lines ? stockData : { lines: [stockData] };

    const response = await api.post(
      getApiEndpoint("STOCK_UPDATE"),
      payload
    );

    // Check if response has error status (JSON-RPC format)
    if (response.data.result && response.data.result.status === 'error') {
      throw new Error(response.data.result.message || 'Failed to update stock item');
    }

    return response.data;
  } catch (error) {
    console.error("Update stock item error:", error);
    handleApiError(error, "Update stock item");
  }
};

// Get single stock item by ID
export const getStockItemByIdApi = async (stockId) => {
  try {
    const response = await api.get(`${getApiEndpoint("STOCK_LIST")}/${stockId}`);

    // Check if response has error status (JSON-RPC format)
    if (response.data.result && response.data.result.status === 'error') {
      throw new Error(response.data.result.message || 'Failed to fetch stock item');
    }

    return response.data;
  } catch (error) {
    console.error("Get stock item error:", error);
    handleApiError(error, "Get stock item");
  }
};

// Create stock item(s) - accepts payload with lines array
export const createStockItemApi = async (stockData) => {
  try {
    // If stockData is already in lines format, use it directly
    // Otherwise, wrap single item in lines array
    const raw = stockData.lines ? stockData : { lines: [stockData] };
    const payload = {
      lines: raw.lines.map((line) => sanitizeStockCreateLine(line)),
    };

    const response = await api.post(getApiEndpoint("STOCK_CREATE"), payload);

    // Check if response has error status (JSON-RPC format)
    if (response.data.result && response.data.result.status === 'error') {
      throw new Error(response.data.result.message || 'Failed to create stock item');
    }

    // Check for errors in the result even if status is "success"
    // API can return status: "success" but still have errors in errors array
    if (response.data.result) {
      const result = response.data.result;

      // Check if there are errors (error_count > 0 or errors array has items)
      if ((result.error_count && result.error_count > 0) ||
        (result.errors && Array.isArray(result.errors) && result.errors.length > 0)) {

        // Extract error messages from errors array
        const errorMessages = result.errors
          ? result.errors.map(err => err.message || `${err.field}: ${err.message || 'Unknown error'}`).join('; ')
          : result.message || 'Failed to create stock item';

        throw new Error(errorMessages);
      }
    }

    return response.data;
  } catch (error) {
    console.error("Create stock item error:", error);
    handleApiError(error, "Create stock item");
  }
};

// Delete stock item
export const deleteStockItemApi = async (stockId) => {
  try {
    const response = await api.post(getApiEndpoint("STOCK_DELETE"), {
      stock_id: stockId,
      id: stockId,
    });

    // Check if response has error status (JSON-RPC format)
    if (response.data.result && response.data.result.status === 'error') {
      throw new Error(response.data.result.message || 'Failed to delete stock item');
    }

    return response.data;
  } catch (error) {
    console.error("Delete stock item error:", error);
    handleApiError(error, "Delete stock item");
  }
};

// Get stock item attachments
export const getStockItemAttachmentsApi = async (stockId) => {
  try {
    // Request binary data for file attachments
    const response = await api.get(`${getApiEndpoint("STOCK_LIST")}/${stockId}/attachments`, {
      responseType: 'blob', // Get binary data
    });

    // If response is JSON (error or metadata), parse it
    if (response.data instanceof Blob && response.data.type === 'application/json') {
      const text = await response.data.text();
      const jsonData = JSON.parse(text);

      // Check if response has error status (JSON-RPC format)
      if (jsonData.result && jsonData.result.status === 'error') {
        throw new Error(jsonData.result.message || 'Failed to fetch attachments');
      }

      return jsonData;
    }

    // If response is a file (binary), return it as blob
    return {
      data: response.data,
      type: response.headers['content-type'] || 'application/octet-stream',
    };
  } catch (error) {
    // If blob parsing fails, try as JSON
    if (error.response && error.response.data) {
      try {
        // If error response is JSON, parse it
        if (error.response.data instanceof Blob && error.response.data.type === 'application/json') {
          const text = await error.response.data.text();
          const jsonData = JSON.parse(text);
          if (jsonData.result && jsonData.result.status === 'error') {
            throw new Error(jsonData.result.message || 'Failed to fetch attachments');
          }
        }
      } catch (parseError) {
        // Ignore parse errors, use original error
      }
    }
    console.error("Get stock item attachments error:", error);
    handleApiError(error, "Get stock item attachments");
  }
};

// Download stock item attachment (for viewing or force download)
export const downloadStockItemAttachmentApi = async (stockId, attachmentId, forceDownload = false) => {
  try {
    const url = `${getApiEndpoint("STOCK_LIST")}/${stockId}/attachment/${attachmentId}/download${forceDownload ? '?download=true' : ''}`;
    const response = await api.get(url, {
      responseType: 'blob', // Get binary data
    });

    // If response is JSON (error or metadata), parse it
    if (response.data instanceof Blob && response.data.type === 'application/json') {
      const text = await response.data.text();
      const jsonData = JSON.parse(text);

      // Check if response has error status (JSON-RPC format)
      if (jsonData.result && jsonData.result.status === 'error') {
        throw new Error(jsonData.result.message || 'Failed to download attachment');
      }

      return jsonData;
    }

    // If response is a file (binary), return it as blob
    return {
      data: response.data,
      type: response.headers['content-type'] || 'application/octet-stream',
      filename: response.headers['content-disposition']
        ? response.headers['content-disposition'].match(/filename="?(.+)"?/)?.[1]
        : null,
    };
  } catch (error) {
    // If blob parsing fails, try as JSON
    if (error.response && error.response.data) {
      try {
        // If error response is JSON, parse it
        if (error.response.data instanceof Blob && error.response.data.type === 'application/json') {
          const text = await error.response.data.text();
          const jsonData = JSON.parse(text);
          if (jsonData.result && jsonData.result.status === 'error') {
            throw new Error(jsonData.result.message || 'Failed to download attachment');
          }
        }
      } catch (parseError) {
        // Ignore parse errors, use original error
      }
    }
    console.error("Download stock item attachment error:", error);
    handleApiError(error, "Download stock item attachment");
  }
};
