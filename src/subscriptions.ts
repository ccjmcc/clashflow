import { MAX_IMPORT_BYTES } from "./constants";
import { parseSubscriptionPayload } from "./importers";
import type { AppState, ProxyProfile, ProxySubscription } from "./types";
import { cleanName, createId } from "./validation";

export const normalizeSubscriptionUrl = (value: string): URL => {
  const url = new URL(value.trim());
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("Subscription URL must use HTTP or HTTPS.");
  }
  if (url.username || url.password) {
    throw new Error("Put access tokens in the URL query, not URL credentials.");
  }
  return url;
};

export const subscriptionOriginPattern = (value: string): string => {
  const url = normalizeSubscriptionUrl(value);
  return `${url.protocol}//${url.host}/*`;
};

const hashText = (value: string): string => {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
};

const profileIdentity = (profile: ProxyProfile): string => {
  if (profile.kind === "pac") {
    return `${profile.name}|pac|${profile.url ?? profile.script ?? ""}`;
  }
  return `${profile.name}|${profile.endpoint.scheme}|${profile.endpoint.host}|${profile.endpoint.port}|${profile.endpoint.username ?? ""}`;
};

export const attachSubscriptionOrigin = (
  profiles: ProxyProfile[],
  subscriptionId: string,
): ProxyProfile[] => {
  const seen = new Map<string, number>();
  return profiles.map((profile) => {
    const identity = profileIdentity(profile);
    const occurrence = seen.get(identity) ?? 0;
    seen.set(identity, occurrence + 1);
    return {
      ...profile,
      id: `sub-${subscriptionId}-${hashText(`${identity}|${occurrence}`)}`,
      origin: { kind: "subscription", subscriptionId },
    };
  });
};

export const createSubscription = (
  name: string,
  url: string,
  refreshIntervalMinutes: number,
): ProxySubscription => {
  const normalizedUrl = normalizeSubscriptionUrl(url);
  return {
    id: createId(),
    name: cleanName(name || normalizedUrl.hostname),
    url: normalizedUrl.toString(),
    refreshIntervalMinutes: [0, 60, 360, 1440].includes(refreshIntervalMinutes)
      ? refreshIntervalMinutes
      : 360,
    profileIds: [],
    compatibleCount: 0,
    ignoredCount: 0,
    lastUpdatedAt: null,
    lastError: null,
    createdAt: Date.now(),
  };
};

export const fetchSubscription = async (
  subscription: ProxySubscription,
): Promise<{
  profiles: ProxyProfile[];
  compatibleCount: number;
  ignoredCount: number;
}> => {
  const url = normalizeSubscriptionUrl(subscription.url);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(url, {
      cache: "no-store",
      credentials: "omit",
      redirect: "follow",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Subscription request failed (${response.status}).`);
    }
    const declaredLength = Number(response.headers.get("content-length"));
    if (declaredLength > MAX_IMPORT_BYTES) {
      throw new Error("Subscription is larger than 1 MB.");
    }
    const text = await response.text();
    if (new TextEncoder().encode(text).length > MAX_IMPORT_BYTES) {
      throw new Error("Subscription is larger than 1 MB.");
    }
    const result = parseSubscriptionPayload(text);
    return {
      profiles: attachSubscriptionOrigin(result.profiles, subscription.id),
      compatibleCount: result.compatibleCount,
      ignoredCount: result.ignoredCount,
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("Subscription request timed out.", { cause: error });
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
};

export const replaceSubscriptionProfiles = (
  state: AppState,
  subscription: ProxySubscription,
  profiles: ProxyProfile[],
): AppState => {
  const remaining = state.profiles.filter(
    (profile) => profile.origin?.subscriptionId !== subscription.id,
  );
  return {
    ...state,
    profiles: [...profiles, ...remaining],
    subscriptions: state.subscriptions.map((candidate) =>
      candidate.id === subscription.id
        ? {
            ...subscription,
            profileIds: profiles.map((profile) => profile.id),
          }
        : candidate,
    ),
  };
};
