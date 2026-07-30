export type Language = "en" | "zh";
export type Theme = "system" | "light" | "dark";
export type ProxyScheme = "http" | "https" | "socks4" | "socks5";
export type ConnectionMode = "system" | "direct" | "profile";

export interface ProfileOrigin {
  kind: "subscription";
  subscriptionId: string;
}

export interface ProxyEndpoint {
  scheme: ProxyScheme;
  host: string;
  port: number;
  username?: string;
  password?: string;
}

interface BaseProfile {
  id: string;
  name: string;
  color: string;
  bypassList: string[];
  createdAt: number;
  updatedAt: number;
  origin?: ProfileOrigin;
}

export interface FixedProfile extends BaseProfile {
  kind: "fixed";
  endpoint: ProxyEndpoint;
}

export interface PacProfile extends BaseProfile {
  kind: "pac";
  source: "script" | "url";
  script?: string;
  url?: string;
  mandatory: boolean;
}

export interface SmartProfile extends BaseProfile {
  kind: "smart";
  endpoint: ProxyEndpoint;
  proxyDomains: string[];
  directDomains: string[];
  defaultRoute: "proxy" | "direct";
}

export type ProxyProfile = FixedProfile | PacProfile | SmartProfile;

export interface ProxySubscription {
  id: string;
  name: string;
  url: string;
  refreshIntervalMinutes: number;
  profileIds: string[];
  compatibleCount: number;
  ignoredCount: number;
  lastUpdatedAt: number | null;
  lastError: string | null;
  createdAt: number;
}

export interface AppSettings {
  language: Language;
  theme: Theme;
  confirmBeforeSwitch: boolean;
  rememberLastProfile: boolean;
}

export interface AppState {
  schemaVersion: 2;
  privacyAccepted: boolean;
  connectionMode: ConnectionMode;
  activeProfileId: string | null;
  lastProfileId: string | null;
  profiles: ProxyProfile[];
  subscriptions: ProxySubscription[];
  settings: AppSettings;
}

export interface ProxyStatus {
  levelOfControl:
    | "not_controllable"
    | "controlled_by_other_extensions"
    | "controllable_by_this_extension"
    | "controlled_by_this_extension";
  connectionMode: ConnectionMode;
  activeProfileId: string | null;
  activeProfileName: string | null;
  effectiveMode: string;
  error?: string;
}

export type RuntimeRequest =
  | { type: "GET_STATE" }
  | { type: "GET_STATUS" }
  | { type: "ACCEPT_PRIVACY" }
  | { type: "UPDATE_SETTINGS"; settings: Partial<AppSettings> }
  | { type: "UPSERT_PROFILE"; profile: ProxyProfile }
  | { type: "DELETE_PROFILE"; profileId: string }
  | { type: "ACTIVATE_PROFILE"; profileId: string }
  | { type: "SET_DIRECT" }
  | { type: "SET_SYSTEM" }
  | { type: "IMPORT_PROFILES"; profiles: ProxyProfile[] }
  | {
      type: "ADD_SUBSCRIPTION";
      name: string;
      url: string;
      refreshIntervalMinutes: number;
    }
  | { type: "REFRESH_SUBSCRIPTION"; subscriptionId: string }
  | { type: "REFRESH_ALL_SUBSCRIPTIONS" }
  | { type: "DELETE_SUBSCRIPTION"; subscriptionId: string }
  | { type: "TOGGLE_PROXY"; enabled: boolean }
  | { type: "CLEAR_ALL_DATA" };

export type RuntimeResponse<T = unknown> =
  { ok: true; result: T } | { ok: false; error: string };

export interface ClashFlowBackup {
  format: "clashflow-backup";
  version: 1;
  exportedAt: string;
  includesSecrets: boolean;
  profiles: ProxyProfile[];
  settings: AppSettings;
}
