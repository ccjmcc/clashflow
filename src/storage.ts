import { defaultState, MAX_PROFILES, STORAGE_KEY } from "./constants";
import type { AppState, ProxyProfile, ProxySubscription } from "./types";
import { normalizeProfile } from "./validation";

const normalizeState = (value: unknown): AppState => {
  const fallback = defaultState();
  if (!value || typeof value !== "object") return fallback;
  const raw = value as Partial<AppState>;
  const profiles = Array.isArray(raw.profiles)
    ? raw.profiles
        .slice(0, MAX_PROFILES)
        .map((profile) => {
          try {
            return normalizeProfile(profile as ProxyProfile);
          } catch {
            return null;
          }
        })
        .filter((profile): profile is ProxyProfile => Boolean(profile))
    : [];
  const activeExists = profiles.some(
    (profile) => profile.id === raw.activeProfileId,
  );
  const subscriptions = Array.isArray(raw.subscriptions)
    ? raw.subscriptions
        .slice(0, 20)
        .map((item): ProxySubscription | null => {
          if (!item || typeof item !== "object") return null;
          const subscription = item as Partial<ProxySubscription>;
          try {
            const url = new URL(subscription.url ?? "");
            if (!["http:", "https:"].includes(url.protocol)) return null;
            return {
              id: String(subscription.id ?? "").slice(0, 100),
              name:
                String(subscription.name ?? "")
                  .trim()
                  .slice(0, 80) || url.hostname,
              url: url.toString(),
              refreshIntervalMinutes: [0, 60, 360, 1440].includes(
                Number(subscription.refreshIntervalMinutes),
              )
                ? Number(subscription.refreshIntervalMinutes)
                : 360,
              profileIds: Array.isArray(subscription.profileIds)
                ? subscription.profileIds
                    .filter((id): id is string => typeof id === "string")
                    .slice(0, 500)
                : [],
              compatibleCount: Math.max(
                0,
                Number(subscription.compatibleCount) || 0,
              ),
              ignoredCount: Math.max(0, Number(subscription.ignoredCount) || 0),
              lastUpdatedAt: Number.isFinite(subscription.lastUpdatedAt)
                ? Number(subscription.lastUpdatedAt)
                : null,
              lastError:
                typeof subscription.lastError === "string"
                  ? subscription.lastError.slice(0, 300)
                  : null,
              createdAt: Number.isFinite(subscription.createdAt)
                ? Number(subscription.createdAt)
                : Date.now(),
            };
          } catch {
            return null;
          }
        })
        .filter((item): item is ProxySubscription => Boolean(item?.id))
    : [];
  return {
    schemaVersion: 2,
    privacyAccepted: Boolean(raw.privacyAccepted),
    connectionMode:
      raw.connectionMode === "direct" || raw.connectionMode === "profile"
        ? raw.connectionMode
        : "system",
    activeProfileId: activeExists ? (raw.activeProfileId ?? null) : null,
    lastProfileId: profiles.some((profile) => profile.id === raw.lastProfileId)
      ? (raw.lastProfileId ?? null)
      : null,
    profiles,
    subscriptions,
    settings: {
      language: raw.settings?.language === "zh" ? "zh" : "en",
      theme:
        raw.settings?.theme === "light" || raw.settings?.theme === "dark"
          ? raw.settings.theme
          : "system",
      confirmBeforeSwitch: Boolean(raw.settings?.confirmBeforeSwitch),
      rememberLastProfile: raw.settings?.rememberLastProfile !== false,
    },
  };
};

export const loadState = async (): Promise<AppState> => {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  return normalizeState(result[STORAGE_KEY]);
};

export const saveState = async (state: AppState): Promise<AppState> => {
  const normalized = normalizeState(state);
  await chrome.storage.local.set({ [STORAGE_KEY]: normalized });
  return normalized;
};

export const clearState = async (): Promise<AppState> => {
  await chrome.storage.local.remove(STORAGE_KEY);
  return defaultState();
};

export const upsertProfile = (
  state: AppState,
  profile: ProxyProfile,
): AppState => {
  const normalized = normalizeProfile(profile);
  const existing = state.profiles.findIndex(
    (candidate) => candidate.id === normalized.id,
  );
  const profiles = [...state.profiles];
  if (existing >= 0) profiles[existing] = normalized;
  else profiles.unshift(normalized);
  if (profiles.length > MAX_PROFILES) {
    throw new Error(`ClashFlow supports up to ${MAX_PROFILES} profiles.`);
  }
  return { ...state, profiles };
};
