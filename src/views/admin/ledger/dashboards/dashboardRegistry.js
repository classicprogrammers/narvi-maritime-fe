import CashTab from "./tabs/CashTab";
import ClientStatsTab from "./tabs/ClientStatsTab";
import AgentsTab from "./tabs/AgentsTab";
import { SoDestinationsTab, SoOriginsTab } from "./tabs/SoVolumeTab";
import TurnoverTab from "./tabs/TurnoverTab";
import RegionSalesTab, { RegionClientsTab } from "./tabs/RegionSalesTab";
import ClientTurnoverTab from "./tabs/ClientTurnoverTab";
import SoDoneTab from "./tabs/SoDoneTab";
import ActiveItemsTab from "./tabs/ActiveItemsTab";
import VesselTurnoverTab from "./tabs/VesselTurnoverTab";

// One entry per dashboard tab, in display order. `filter`: "none" | "period" | "fyMulti".
// Every Component receives { period: { date_from, date_to, label }, interval, clientId, clientLabel, regionFys }.
export const DASHBOARD_TABS = [
  { key: "cash", supportsCurrency: true, label: "Cash", filter: "none", needsClient: false, Component: CashTab },
  { key: "client-stats", supportsCurrency: true, label: "Client Stats", filter: "period", supportsBasis: true, needsClient: false, Component: ClientStatsTab },
  { key: "agents", supportsCurrency: true, label: "Agents", filter: "period", supportsBasis: true, needsClient: false, Component: AgentsTab },
  { key: "so-destinations", label: "Destinations", filter: "period", showInterval: false, needsClient: false, Component: SoDestinationsTab },
  { key: "so-origins", label: "Origins", filter: "period", showInterval: false, needsClient: false, Component: SoOriginsTab },
  { key: "turnover", supportsCurrency: true, label: "Turnover", filter: "period", supportsBasis: true, needsClient: false, Component: TurnoverTab },
  { key: "regions", supportsCurrency: true, label: "Singapore / Greece 1", filter: "fyMulti", needsClient: false, Component: RegionSalesTab },
  { key: "regions-clients", supportsCurrency: true, label: "Singapore / Greece 2", filter: "fyMulti", needsClient: false, Component: RegionClientsTab },
  {
    key: "client-turnover", supportsCurrency: true,
    label: "Client Turnover",
    filter: "period",
    supportsBasis: true,
    needsClient: true,
    Component: ClientTurnoverTab,
  },
  {
    key: "active-items",
    label: "Active items",
    filter: "period",
    clientOptional: true,
    needsClient: false,
    Component: ActiveItemsTab,
  },
  {
    key: "vessel-turnover",
    label: "Vessel Turnover",
    supportsCurrency: true,
    filter: "period",
    showInterval: false,
    supportsBasis: true,
    clientOptional: true,
    needsClient: false,
    Component: VesselTurnoverTab,
  },
  // clientOptional: the Client select is shown but may stay empty (all clients).
  { key: "so-done", supportsCurrency: true, label: "SO case Done", filter: "period", showInterval: false, clientOptional: true, needsClient: false, Component: SoDoneTab },
];

export const DEFAULT_TAB_KEY = DASHBOARD_TABS[0].key;
