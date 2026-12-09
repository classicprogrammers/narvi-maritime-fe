import CashTab from "./tabs/CashTab";
import ClientStatsTab from "./tabs/ClientStatsTab";
import AgentsTab from "./tabs/AgentsTab";
import { SoDestinationsTab, SoOriginsTab } from "./tabs/SoVolumeTab";
import TurnoverTab from "./tabs/TurnoverTab";
import RegionSalesTab from "./tabs/RegionSalesTab";
import ClientTurnoverTab from "./tabs/ClientTurnoverTab";
import SoDoneTab from "./tabs/SoDoneTab";

// One entry per dashboard tab, in display order. `filter`: "none" | "period" | "fyMulti".
// Every Component receives { period: { date_from, date_to, label }, interval, clientId, clientLabel, regionFys }.
export const DASHBOARD_TABS = [
  { key: "cash", label: "Cash", filter: "none", needsClient: false, Component: CashTab },
  { key: "client-stats", label: "Client Stats", filter: "period", supportsBasis: true, needsClient: false, Component: ClientStatsTab },
  { key: "agents", label: "Agents", filter: "period", supportsBasis: true, needsClient: false, Component: AgentsTab },
  { key: "so-destinations", label: "Destinations", filter: "period", showInterval: false, needsClient: false, Component: SoDestinationsTab },
  { key: "so-origins", label: "Origins", filter: "period", showInterval: false, needsClient: false, Component: SoOriginsTab },
  { key: "turnover", label: "Turnover", filter: "period", supportsBasis: true, needsClient: false, Component: TurnoverTab },
  { key: "regions", label: "Singapore / Greece", filter: "fyMulti", needsClient: false, Component: RegionSalesTab },
  {
    key: "client-turnover",
    label: "Client Turnover",
    filter: "period",
    supportsBasis: true,
    needsClient: true,
    Component: ClientTurnoverTab,
  },
  // clientOptional: the Client select is shown but may stay empty (all clients).
  { key: "so-done", label: "SO case Done", filter: "period", showInterval: false, clientOptional: true, needsClient: false, Component: SoDoneTab },
];

export const DEFAULT_TAB_KEY = DASHBOARD_TABS[0].key;
