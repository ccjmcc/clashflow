import React from "react";
import { createRoot } from "react-dom/client";
import { OptionsApp } from "../entrypoints/options/OptionsApp";
import { PopupApp } from "../entrypoints/popup/PopupApp";
import type {
  AppState,
  ProxyProfile,
  ProxyStatus,
  RuntimeRequest,
} from "../src/types";
import "../entrypoints/shared.css";
import "../entrypoints/options/options.css";
import "../entrypoints/popup/popup.css";

const now = Date.now();
const profiles: ProxyProfile[] = [
  {
    id: "work",
    kind: "fixed",
    name: "Work SOCKS",
    color: "#6d3bef",
    endpoint: {
      scheme: "socks5",
      host: "127.0.0.1",
      port: 1080,
    },
    bypassList: ["<local>", "localhost", "127.0.0.1", "::1"],
    createdAt: now,
    updatedAt: now,
    origin: { kind: "subscription", subscriptionId: "provider-one" },
  },
  {
    id: "smart",
    kind: "smart",
    name: "Smart domains",
    color: "#0891b2",
    endpoint: {
      scheme: "https",
      host: "proxy.example",
      port: 443,
    },
    proxyDomains: ["docs.example.com", "*.services.example"],
    directDomains: ["company.internal"],
    defaultRoute: "direct",
    bypassList: ["<local>", "localhost", "127.0.0.1", "::1"],
    createdAt: now,
    updatedAt: now,
  },
  {
    id: "travel",
    kind: "fixed",
    name: "Travel HTTP",
    color: "#059669",
    endpoint: {
      scheme: "http",
      host: "gateway.example",
      port: 8080,
    },
    bypassList: ["<local>", "localhost", "127.0.0.1", "::1"],
    createdAt: now,
    updatedAt: now,
  },
  {
    id: "auto",
    kind: "pac",
    name: "Automatic PAC",
    color: "#ea580c",
    source: "url",
    url: "https://proxy.example/rules.pac",
    mandatory: true,
    bypassList: [],
    createdAt: now,
    updatedAt: now,
  },
];

const language =
  new URLSearchParams(location.search).get("lang") === "zh" ? "zh" : "en";
let state: AppState = {
  schemaVersion: 2,
  privacyAccepted: true,
  connectionMode: "profile",
  activeProfileId: "work",
  lastProfileId: "work",
  profiles,
  subscriptions: [
    {
      id: "provider-one",
      name: "Example Airport",
      url: "https://subscribe.example/client?token=preview",
      refreshIntervalMinutes: 360,
      profileIds: ["work"],
      compatibleCount: 3,
      ignoredCount: 18,
      lastUpdatedAt: now - 12 * 60_000,
      lastError: null,
      createdAt: now - 86_400_000,
    },
  ],
  settings: {
    language,
    theme: "light",
    confirmBeforeSwitch: false,
    rememberLastProfile: true,
  },
};

const status = (): ProxyStatus => ({
  levelOfControl: "controlled_by_this_extension",
  connectionMode: state.connectionMode,
  activeProfileId: state.activeProfileId,
  activeProfileName:
    state.profiles.find((profile) => profile.id === state.activeProfileId)
      ?.name ?? null,
  effectiveMode:
    state.connectionMode === "profile"
      ? state.profiles.find((profile) => profile.id === state.activeProfileId)
          ?.kind === "fixed"
        ? "fixed_servers"
        : "pac_script"
      : state.connectionMode,
});

const respond = async (request: RuntimeRequest) => {
  switch (request.type) {
    case "GET_STATE":
      return { ok: true, result: structuredClone(state) };
    case "GET_STATUS":
      return { ok: true, result: status() };
    case "ACTIVATE_PROFILE":
      state = {
        ...state,
        connectionMode: "profile",
        activeProfileId: request.profileId,
        lastProfileId: request.profileId,
      };
      break;
    case "SET_DIRECT":
      state = { ...state, connectionMode: "direct", activeProfileId: null };
      break;
    case "SET_SYSTEM":
      state = { ...state, connectionMode: "system", activeProfileId: null };
      break;
    case "TOGGLE_PROXY":
      state = request.enabled
        ? {
            ...state,
            connectionMode: "profile",
            activeProfileId: state.lastProfileId,
          }
        : { ...state, connectionMode: "system", activeProfileId: null };
      break;
    case "UPSERT_PROFILE": {
      const withoutCurrent = state.profiles.filter(
        (profile) => profile.id !== request.profile.id,
      );
      state = { ...state, profiles: [request.profile, ...withoutCurrent] };
      break;
    }
    case "DELETE_PROFILE":
      state = {
        ...state,
        profiles: state.profiles.filter(
          (profile) => profile.id !== request.profileId,
        ),
      };
      break;
    case "IMPORT_PROFILES":
      state = { ...state, profiles: [...request.profiles, ...state.profiles] };
      break;
    case "ADD_SUBSCRIPTION":
      state = {
        ...state,
        subscriptions: [
          {
            id: "preview-new",
            name: request.name || "New provider",
            url: request.url,
            refreshIntervalMinutes: request.refreshIntervalMinutes,
            profileIds: [],
            compatibleCount: 0,
            ignoredCount: 0,
            lastUpdatedAt: Date.now(),
            lastError: null,
            createdAt: Date.now(),
          },
          ...state.subscriptions,
        ],
      };
      break;
    case "REFRESH_SUBSCRIPTION":
    case "REFRESH_ALL_SUBSCRIPTIONS":
      state = {
        ...state,
        subscriptions: state.subscriptions.map((item) => ({
          ...item,
          lastUpdatedAt: Date.now(),
          lastError: null,
        })),
      };
      break;
    case "DELETE_SUBSCRIPTION":
      state = {
        ...state,
        subscriptions: state.subscriptions.filter(
          (item) => item.id !== request.subscriptionId,
        ),
        profiles: state.profiles.filter(
          (item) => item.origin?.subscriptionId !== request.subscriptionId,
        ),
      };
      break;
    case "UPDATE_SETTINGS":
      state = {
        ...state,
        settings: { ...state.settings, ...request.settings },
      };
      break;
    case "ACCEPT_PRIVACY":
      state = { ...state, privacyAccepted: true };
      break;
    case "CLEAR_ALL_DATA":
      state = {
        ...state,
        connectionMode: "system",
        activeProfileId: null,
        profiles: [],
        subscriptions: [],
      };
      break;
  }
  return { ok: true, result: structuredClone(state) };
};

globalThis.chrome = {
  runtime: {
    sendMessage: respond,
    openOptionsPage: async () => undefined,
    getManifest: () => ({ version: "0.2.0" }),
  },
  permissions: {
    contains: async () => true,
    request: async () => true,
  },
} as unknown as typeof chrome;

const previewView = new URLSearchParams(location.search).get("view");
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {previewView === "popup" ? <PopupApp /> : <OptionsApp />}
  </React.StrictMode>,
);
