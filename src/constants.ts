import type { AppState } from "./types";

export const STORAGE_KEY = "clashflow-state";
export const MAX_PROFILES = 500;
export const MAX_SUBSCRIPTIONS = 20;
export const MAX_IMPORT_BYTES = 1_000_000;
export const MAX_PAC_SCRIPT_BYTES = 250_000;
export const DEFAULT_BYPASS_LIST = ["<local>", "localhost", "127.0.0.1", "::1"];
export const PROFILE_COLORS = [
  "#6d3bef",
  "#2563eb",
  "#0891b2",
  "#059669",
  "#ca8a04",
  "#ea580c",
  "#db2777",
];

export const defaultState = (): AppState => ({
  schemaVersion: 2,
  privacyAccepted: false,
  connectionMode: "system",
  activeProfileId: null,
  lastProfileId: null,
  profiles: [],
  subscriptions: [],
  settings: {
    language: "en",
    theme: "system",
    confirmBeforeSwitch: false,
    rememberLastProfile: true,
  },
});
