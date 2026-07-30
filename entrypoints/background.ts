import { MAX_PROFILES, MAX_SUBSCRIPTIONS, STORAGE_KEY } from "../src/constants";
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
import {
  createSubscription,
  fetchSubscription,
  replaceSubscriptionProfiles,
  subscriptionOriginPattern,
} from "../src/subscriptions";
import type {
  AppState,
  ProxySubscription,
  RuntimeRequest,
  RuntimeResponse,
} from "../src/types";

let cachedState: AppState | null = null;
const authenticationAttempts = new Map<string, number>();
const SUBSCRIPTION_ALARM = "clashflow-refresh-subscriptions";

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

const saveSubscriptionError = async (
  state: AppState,
  subscriptionId: string,
  error: unknown,
): Promise<AppState> => {
  const message =
    error instanceof Error ? error.message : "Subscription refresh failed.";
  return saveState({
    ...state,
    subscriptions: state.subscriptions.map((subscription) =>
      subscription.id === subscriptionId
        ? { ...subscription, lastError: message.slice(0, 300) }
        : subscription,
    ),
  });
};

const refreshSubscription = async (
  subscriptionId: string,
  throwOnError = true,
): Promise<AppState> => {
  let state = await loadState();
  const subscription = state.subscriptions.find(
    (candidate) => candidate.id === subscriptionId,
  );
  if (!subscription) throw new Error("Subscription not found.");
  try {
    const origin = subscriptionOriginPattern(subscription.url);
    const allowed = await chrome.permissions.contains({ origins: [origin] });
    if (!allowed) {
      throw new Error(
        "Access to this subscription domain is missing. Delete it and add it again to grant access.",
      );
    }
    const result = await fetchSubscription(subscription);
    const updatedSubscription: ProxySubscription = {
      ...subscription,
      compatibleCount: result.compatibleCount,
      ignoredCount: result.ignoredCount,
      lastUpdatedAt: Date.now(),
      lastError: null,
    };
    const remainingCount = state.profiles.filter(
      (profile) => profile.origin?.subscriptionId !== subscription.id,
    ).length;
    if (remainingCount + result.profiles.length > MAX_PROFILES) {
      throw new Error(`ClashFlow supports up to ${MAX_PROFILES} nodes.`);
    }
    state = replaceSubscriptionProfiles(
      state,
      updatedSubscription,
      result.profiles,
    );
    const active = state.profiles.find(
      (profile) => profile.id === state.activeProfileId,
    );
    if (state.connectionMode === "profile" && !active) {
      await chrome.proxy.settings.clear({ scope: "regular" });
      state = {
        ...state,
        connectionMode: "system",
        activeProfileId: null,
      };
      state = await saveState(state);
    } else {
      state = await saveState(state);
      if (active && state.connectionMode === "profile") {
        state = await applyProfile(active);
      }
    }
    cachedState = state;
    await updateBadge();
    return state;
  } catch (error) {
    state = await saveSubscriptionError(state, subscriptionId, error);
    cachedState = state;
    if (throwOnError) throw error;
    return state;
  }
};

const refreshDueSubscriptions = async (): Promise<void> => {
  const state = await loadState();
  const now = Date.now();
  for (const subscription of state.subscriptions) {
    if (
      subscription.refreshIntervalMinutes > 0 &&
      (!subscription.lastUpdatedAt ||
        now - subscription.lastUpdatedAt >=
          subscription.refreshIntervalMinutes * 60_000)
    ) {
      await refreshSubscription(subscription.id, false);
    }
  }
};

const ensureSubscriptionAlarm = async (): Promise<void> => {
  const existing = await chrome.alarms.get(SUBSCRIPTION_ALARM);
  if (!existing) {
    await chrome.alarms.create(SUBSCRIPTION_ALARM, {
      delayInMinutes: 15,
      periodInMinutes: 15,
    });
  }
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
      case "ADD_SUBSCRIPTION": {
        if (state.subscriptions.length >= MAX_SUBSCRIPTIONS) {
          throw new Error(
            `ClashFlow supports up to ${MAX_SUBSCRIPTIONS} subscriptions.`,
          );
        }
        const subscription = createSubscription(
          request.name,
          request.url,
          request.refreshIntervalMinutes,
        );
        state = await saveState({
          ...state,
          subscriptions: [subscription, ...state.subscriptions],
        });
        cachedState = state;
        return {
          ok: true,
          result: await refreshSubscription(subscription.id),
        };
      }
      case "REFRESH_SUBSCRIPTION":
        return {
          ok: true,
          result: await refreshSubscription(request.subscriptionId),
        };
      case "REFRESH_ALL_SUBSCRIPTIONS":
        for (const subscription of state.subscriptions) {
          await refreshSubscription(subscription.id, false);
        }
        state = await loadState();
        break;
      case "DELETE_SUBSCRIPTION": {
        const removedProfileIds = new Set(
          state.profiles
            .filter(
              (profile) =>
                profile.origin?.subscriptionId === request.subscriptionId,
            )
            .map((profile) => profile.id),
        );
        const activeRemoved =
          state.activeProfileId !== null &&
          removedProfileIds.has(state.activeProfileId);
        if (activeRemoved) {
          await chrome.proxy.settings.clear({ scope: "regular" });
        }
        state = await saveState({
          ...state,
          connectionMode: activeRemoved ? "system" : state.connectionMode,
          activeProfileId: activeRemoved ? null : state.activeProfileId,
          lastProfileId:
            state.lastProfileId && removedProfileIds.has(state.lastProfileId)
              ? null
              : state.lastProfileId,
          profiles: state.profiles.filter(
            (profile) =>
              profile.origin?.subscriptionId !== request.subscriptionId,
          ),
          subscriptions: state.subscriptions.filter(
            (subscription) => subscription.id !== request.subscriptionId,
          ),
        });
        break;
      }
      case "TOGGLE_PROXY":
        if (!request.enabled) {
          state = await setConnectionMode("system");
          break;
        }
        if (state.connectionMode === "profile") break;
        if (!state.lastProfileId) {
          throw new Error("Choose a node before turning the proxy on.");
        }
        {
          const profile = state.profiles.find(
            (candidate) => candidate.id === state.lastProfileId,
          );
          if (!profile) throw new Error("The last proxy node is unavailable.");
          state = await applyProfile(profile);
        }
        break;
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
  void ensureSubscriptionAlarm();

  chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason === "install") void chrome.runtime.openOptionsPage();
    void refreshCache().then(updateBadge);
  });

  chrome.runtime.onStartup.addListener(() => {
    void refreshCache().then(updateBadge);
    void ensureSubscriptionAlarm();
  });

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === SUBSCRIPTION_ALARM) void refreshDueSubscriptions();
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
