// API Configuration

// Simple and clean API configuration
export const API_CONFIG = {
  // Base URL for all API calls
  BASE_URL:
    process.env.REACT_APP_API_BASE_URL || process.env.REACT_APP_BACKEND_URL,

  // API Endpoints - only include what actually exists in the backend
  ENDPOINTS: {
    LOGIN: "/api/login",
    FORGOT_PASSWORD: "/api/forgot_password",
    SIGNUP: "/api/signup",
    COUNTRIES: "/api/countries",
    CUSTOMERS: "/api/customers",
    CUSTOMERS_OPTIONS: "/api/customers/options",
    CUSTOMER_REGISTER: "/api/customer/register",
    CUSTOMER_UPDATE: "/api/customer/update",
    CUSTOMER_DELETE: "/api/customer/delete",
    VENDOR_REGISTER: "/api/agent/register",
    VENDOR_UPDATE: "/api/agent/update",
    VENDOR_DELETE: "/api/vendor/delete",
    VENDORS: "/api/agents",
    // Stock list endpoints
    STOCK_LIST: "/api/stock/list",
    STOCK_LIST_OPTIONS: "/api/stock/list/options",
    STOCK_CREATE: "/api/stock/list/create",
    STOCK_UPDATE: "/api/stock/list/update",
    STOCK_DELETE: "/api/stock/list/delete",
    // Product endpoints
    PRODUCTS: "/api/products",
    PRODUCT_CREATE: "/api/product/create",
    PRODUCT_UPDATE: "/api/product/update",
    PRODUCT_DELETE: "/api/product/delete",
    // Shipping order endpoints
    SHIPPING_ORDERS: "/api/shipping/orders",
    SHIPPING_ORDER: "/api/shipping/order",
    SHIPPING_ORDER_CREATE: "/api/create/shipping/order",
    SHIPPING_ORDER_UPDATE: "/api/shipping/order/update",
    SHIPPING_ORDER_BULK_UPDATE: "/api/shipping/order/bulk-update",
    // File document types (stock item, shipping order and invoice files)
    ATTACHMENT_DOCUMENT_TYPES: "/api/attachment/document-types",
    ATTACHMENT_DOCUMENT_TYPE: "/api/attachment/document-type",
    // General chat
    CHAT_ME: "/api/chat/me",
    CHAT_MEMBERS: "/api/chat/members",
    CHAT_MESSAGES: "/api/chat/messages",
    CHAT_SEND: "/api/chat/send",
    // Master Ledger — Cost DB
    LEDGER_COST: "/api/ledger/cost",
    LEDGER_COST_CREATE: "/api/ledger/cost/create",
    LEDGER_COST_UPDATE: "/api/ledger/cost/update",
    LEDGER_COST_CANCEL: "/api/ledger/cost/cancel",
    LEDGER_INVOICE: "/api/ledger/invoice",
    LEDGER_INVOICE_CREATE: "/api/ledger/invoice/create",
    LEDGER_INVOICE_UPDATE: "/api/ledger/invoice/update",
    LEDGER_INVOICE_CANCEL: "/api/ledger/invoice/cancel",
    LEDGER_INVOICE_CHECK_NUMBER: "/api/ledger/invoice/check-number",
    LEDGER_INVOICE_ISSUERS: "/api/ledger/invoice/issuers",
    LEDGER_ROE_PREVIEW: "/api/ledger/roe/preview",
    LEDGER_DUE_DATE_PREVIEW: "/api/ledger/due-date/preview",
    LEDGER_AGENT_OPTIONS: "/api/ledger/agent/options",
    LEDGER_COST_BULK_UPDATE: "/api/ledger/cost/bulk-update",
    LEDGER_COST_CHECK_INVOICE: "/api/ledger/cost/check-invoice",
    LEDGER_COST_SUMMARY: "/api/ledger/cost/summary",
    LEDGER_INVOICE_SUMMARY: "/api/ledger/invoice/summary",
    LEDGER_INVOICE_BULK_UPDATE: "/api/ledger/invoice/bulk-update",
    LEDGER_SO: "/api/ledger/so",
    LEDGER_SO_CREATE: "/api/ledger/so/create",
    LEDGER_SO_UPDATE: "/api/ledger/so/update",
    LEDGER_SO_DELETE: "/api/ledger/so/delete",
    // Master Ledger — Dashboards (contract confirmed by backend, implementation pending)
    LEDGER_DASHBOARD_CASH: "/api/ledger/dashboard/cash",
    LEDGER_DASHBOARD_CLIENT_STATS: "/api/ledger/dashboard/client-stats",
    LEDGER_DASHBOARD_DESTINATIONS: "/api/ledger/dashboard/destinations",
    LEDGER_DASHBOARD_TURNOVER: "/api/ledger/dashboard/turnover",
    LEDGER_DASHBOARD_REGION_SALES: "/api/ledger/dashboard/region-sales",
    LEDGER_DASHBOARD_CLIENT_TURNOVER: "/api/ledger/dashboard/client-turnover",
    // Agent T/O, SO destinations, SO origins (confirmed by backend)
    LEDGER_DASHBOARD_AGENTS: "/api/ledger/dashboard/agents",
    LEDGER_DASHBOARD_SO_DESTINATIONS: "/api/ledger/dashboard/so-destinations",
    LEDGER_DASHBOARD_SO_ORIGINS: "/api/ledger/dashboard/so-origins",
    // SO case Done (confirmed by backend)
    LEDGER_DASHBOARD_SO_DONE: "/api/ledger/dashboard/so-done",
    // Active items: stock received / closed / active per period and client (confirmed by backend)
    LEDGER_DASHBOARD_ACTIVE_ITEMS: "/api/ledger/dashboard/active-items",
    // Client portal: invoice value per vessel (confirmed by backend, feature 015)
    CLIENT_DASHBOARD_VESSEL_INVOICES: "/api/client/dashboard/vessel-invoices",
    // Vessel Turnover per vessel + SO with destination (confirmed by backend, feature 018)
    LEDGER_DASHBOARD_VESSEL_TURNOVER: "/api/ledger/dashboard/vessel-turnover",
    CLIENT_DASHBOARD_VESSEL_TURNOVER: "/api/client/dashboard/vessel-turnover",
    // Client portal: Statement of Account (confirmed by backend, feature 017)
    CLIENT_SOA: "/api/client/soa",
    CLIENT_SALES: "/api/client/sales",
    CLIENT_SALES_CREATE: "/api/client/sales/create",
    CLIENT_SALES_UPDATE: "/api/client/sales/update",
    CLIENT_SALES_DELETE: "/api/client/sales/delete",
    CLIENT_SALES_STATS: "/api/client/sales/stats",
    SHIPPING_ORDER_PACKAGE_CHECK: "/api/shipping/order/package/check",
    SHIPPING_ORDER_PACKAGE_MERGE: "/api/shipping/order/package/merge",
    // Carbon calculator
    CARBON_EMISSION_FACTORS: "/api/carbon/emission-factors",
    CARBON_EMISSION_FACTORS_UPDATE: "/api/carbon/emission-factors/update",
    CARBON_STOCK_EMISSIONS: "/api/carbon/stock-emissions",
    CARBON_SHIPPING_ORDER_EMISSIONS: "/api/carbon/shipping-order-emissions",
    CARBON_SHIPPING_ORDER_EMISSIONS_DETAIL: "/api/carbon/shipping-order-emissions/detail",
    CARBON_CALCULATE: "/api/carbon/calculate",
    CARBON_LOCATION_DISTANCE_UPSERT: "/api/carbon/location-distance/upsert",
    CARBON_STOCK_MANUAL_DISTANCE: "/api/carbon/stock-manual-distance",
  },

  // Request timeout in milliseconds
  TIMEOUT: 60000,

  // Default headers
  DEFAULT_HEADERS: {
    "Content-Type": "application/json",
  },
};

// Helper function to build full API URL
export const buildApiUrl = (endpoint) => {
  if (!API_CONFIG.BASE_URL) {
    throw new Error("API base URL not configured");
  }
  return `${API_CONFIG.BASE_URL}${endpoint}`;
};

// Helper function to get API endpoint
export const getApiEndpoint = (key) => {
  return API_CONFIG.ENDPOINTS[key] || key;
};
