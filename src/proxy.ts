import { profileToProxyConfig } from "./pac";
import type {
  AppState,
  ConnectionMode,
  ProxyEndpoint,
  ProxyProfile,
  ProxyStatus,
} from "./types";
import { loadState, saveState } from "./storage";

export const applyProfile = async (
  profile: ProxyProfile,
): Promise<AppState> => {
  const state = await loadState();
  if (!state.privacyAccepted) {
    throw new Error("Accept the local-data disclosure before connecting.");
  }
  const details = await chrome.proxy.settings.get({ incognito: false });
  if (
    details.levelOfControl === "not_controllable" ||
    details.levelOfControl === "controlled_by_other_extensions"
  ) {
    throw new Error(
      "Chrome proxy settings are controlled by policy or another extension.",
    );
  }
  await chrome.proxy.settings.set({
    value: profileToProxyConfig(profile),
    scope: "regular",
  });
  return saveState({
    ...state,
    connectionMode: "profile",
    activeProfileId: profile.id,
    lastProfileId: profile.id,
  });
};

export const setConnectionMode = async (
  mode: Exclude<ConnectionMode, "profile">,
): Promise<AppState> => {
  const state = await loadState();
  const details = await chrome.proxy.settings.get({ incognito: false });
  if (
    details.levelOfControl === "not_controllable" ||
    details.levelOfControl === "controlled_by_other_extensions"
  ) {
    throw new Error(
      "Chrome proxy settings are controlled by policy or another extension.",
    );
  }
  if (mode === "system") {
    await chrome.proxy.settings.clear({ scope: "regular" });
  } else {
    await chrome.proxy.settings.set({
      value: { mode: "direct" },
      scope: "regular",
    });
  }
  return saveState({
    ...state,
    connectionMode: mode,
    activeProfileId: null,
  });
};

export const getStatus = async (): Promise<ProxyStatus> => {
  const state = await loadState();
  const details = await chrome.proxy.settings.get({ incognito: false });
  const profile =
    state.connectionMode === "profile"
      ? state.profiles.find(
          (candidate) => candidate.id === state.activeProfileId,
        )
      : null;
  return {
    levelOfControl: details.levelOfControl,
    connectionMode: state.connectionMode,
    activeProfileId: profile?.id ?? null,
    activeProfileName: profile?.name ?? null,
    effectiveMode:
      details.value && typeof details.value === "object"
        ? String((details.value as chrome.proxy.ProxyConfig).mode ?? "unknown")
        : "unknown",
  };
};

export const getProfileCredentials = (
  state: AppState,
): Pick<ProxyEndpoint, "username" | "password"> | null => {
  if (state.connectionMode !== "profile" || !state.activeProfileId) return null;
  const profile = state.profiles.find(
    (candidate) => candidate.id === state.activeProfileId,
  );
  if (!profile || profile.kind === "pac") return null;
  const { username, password } = profile.endpoint;
  if (!username) return null;
  return { username, password: password ?? "" };
};
