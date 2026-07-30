import { MAX_PROFILES, STORAGE_KEY } from "../src/constants";
import {
  applyProfile,
  getProfileCredentials,
  getStatus,
  setConnectionMode,
} from "../src/proxy";
import {
  clearState,
  loadState,
  saveState,
  upsertProfile,
} from "../src/storage";
import type { AppState, RuntimeRequest, RuntimeResponse } from "../src/types";

let cachedState: AppState | null = null;
const authenticationAttempts = new Map<string, number>();

const refreshCache = async (): Promise<AppState> => {
  cachedState = await loadState();
  return cachedState;
};

const updateBadge = async (): Promise<void> => {
  const state = cachedState ?? (await refreshCache());
  const status = await getStatus();
  if (
    status.levelOfControl === "not_controllable" ||
    status.levelOfControl === "controlled_by_other_extensions"
  ) {
    await chrome.action.setBadgeText({ text: "!" });
    await chrome.action.setBadgeBackgroundColor({ color: "#dc2626" });
    return;
  }
  if (state.connectionMode === "profile") {
    await chrome.action.setBadgeText({ text: "ON" });
    const profile = state.profiles.find(
      (candidate) => candidate.id === state.activeProfileId,
    );
    await chrome.action.setBadgeBackgroundColor({
      color: profile?.color ?? "#6d3bef",
    });
    return;
  }
  if (state.connectionMode === "direct") {
    await chrome.action.setBadgeText({ text: "D" });
    await chrome.action.setBadgeBackgroundColor({ color: "#0891b2" });
    return;
  }
  await chrome.action.setBadgeText({ text: "" });
};

const handleRequest = async (
  request: RuntimeRequest,
): Promise<RuntimeResponse> => {
  try {
    let state = await loadState();
    switch (request.type) {
      case "GET_STATE":
        return { ok: true, result: state };
      case "GET_STATUS":
        return { ok: true, result: await getStatus() };
      case "ACCEPT_PRIVACY":
        state = await saveState({ ...state, privacyAccepted: true });
        break;
      case "UPDATE_SETTINGS":
        state = await saveState({
          ...state,
          settings: { ...state.settings, ...request.settings },
        });
        break;
      case "UPSERT_PROFILE":
        state = await saveState(upsertProfile(state, request.profile));
        break;
      case "DELETE_PROFILE": {
        if (state.activeProfileId === request.profileId) {
          state = await setConnectionMode("system");
        }
        state = await saveState({
          ...state,
          profiles: state.profiles.filter(
            (profile) => profile.id !== request.profileId,
          ),
          activeProfileId:
            state.activeProfileId === request.profileId
              ? null
              : state.activeProfileId,
          lastProfileId:
            state.lastProfileId === request.profileId
              ? null
              : state.lastProfileId,
        });
        break;
      }
      case "ACTIVATE_PROFILE": {
        const profile = state.profiles.find(
          (candidate) => candidate.id === request.profileId,
        );
        if (!profile) throw new Error("Proxy profile not found.");
        state = await applyProfile(profile);
        break;
      }
      case "SET_DIRECT":
        state = await setConnectionMode("direct");
        break;
      case "SET_SYSTEM":
        state = await setConnectionMode("system");
        break;
      case "TOGGLE_PROXY":
        if (!request.enabled) {
          state = await setConnectionMode("system");
          break;
        }
        if (state.connectionMode === "profile") break;
        if (!state.lastProfileId) {
          throw new Error("Choose a proxy before turning it on.");
        }
        {
          const profile = state.profiles.find(
            (candidate) => candidate.id === state.lastProfileId,
          );
          if (!profile) throw new Error("The last proxy is unavailable.");
          state = await applyProfile(profile);
        }
        break;
      case "IMPORT_PROFILES": {
        if (state.profiles.length + request.profiles.length > MAX_PROFILES) {
          throw new Error(`ClashFlow supports up to ${MAX_PROFILES} profiles.`);
        }
        for (const profile of request.profiles) {
          state = upsertProfile(state, profile);
        }
        state = await saveState(state);
        break;
      }
      case "CLEAR_ALL_DATA":
        await chrome.proxy.settings.clear({ scope: "regular" });
        state = await clearState();
        break;
    }
    cachedState = state;
    await updateBadge();
    return { ok: true, result: state };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
};

export default defineBackground(() => {
  void refreshCache().then(updateBadge);

  chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason === "install") void chrome.runtime.openOptionsPage();
    void refreshCache().then(updateBadge);
  });

  chrome.runtime.onStartup.addListener(() => {
    void refreshCache().then(updateBadge);
  });

  chrome.runtime.onMessage.addListener(
    (request: RuntimeRequest, _sender, sendResponse) => {
      void handleRequest(request).then(sendResponse);
      return true;
    },
  );

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && changes[STORAGE_KEY]) {
      void refreshCache().then(updateBadge);
    }
  });

  chrome.proxy.onProxyError.addListener(() => {
    void chrome.action.setBadgeText({ text: "!" });
    void chrome.action.setBadgeBackgroundColor({ color: "#dc2626" });
  });

  chrome.webRequest.onAuthRequired.addListener(
    (details) => {
      if (!details.isProxy) return {};
      const attempts = authenticationAttempts.get(details.requestId) ?? 0;
      if (attempts >= 2) return {};
      const credentials = cachedState
        ? getProfileCredentials(cachedState)
        : null;
      if (!credentials?.username) return {};
      authenticationAttempts.set(details.requestId, attempts + 1);
      return {
        authCredentials: {
          username: credentials.username,
          password: credentials.password ?? "",
        },
      };
    },
    { urls: ["<all_urls>"] },
    ["blocking"],
  );

  const clearAuthenticationAttempt = (details: { requestId: string }) => {
    authenticationAttempts.delete(details.requestId);
  };
  chrome.webRequest.onCompleted.addListener(clearAuthenticationAttempt, {
    urls: ["<all_urls>"],
  });
  chrome.webRequest.onErrorOccurred.addListener(clearAuthenticationAttempt, {
    urls: ["<all_urls>"],
  });

  chrome.commands.onCommand.addListener((command) => {
    if (command !== "toggle-proxy") return;
    void loadState().then(async (state) => {
      if (state.connectionMode === "profile") {
        await setConnectionMode("system");
      } else if (state.lastProfileId) {
        const profile = state.profiles.find(
          (candidate) => candidate.id === state.lastProfileId,
        );
        if (profile) await applyProfile(profile);
      }
      await refreshCache();
      await updateBadge();
    });
  });
});
