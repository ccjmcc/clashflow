import { defaultState, MAX_PROFILES, STORAGE_KEY } from "./constants";
import type { AppState, ProxyProfile } from "./types";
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
  return {
    schemaVersion: 1,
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
