import {
  DEFAULT_BYPASS_LIST,
  MAX_PAC_SCRIPT_BYTES,
  PROFILE_COLORS,
} from "./constants";
import type {
  PacProfile,
  ProxyEndpoint,
  ProxyProfile,
  ProxyScheme,
  SmartProfile,
} from "./types";

const supportedSchemes = new Set<ProxyScheme>([
  "http",
  "https",
  "socks4",
  "socks5",
]);

export const createId = (): string => crypto.randomUUID();

export const cleanName = (value: string): string => {
  const name = [...value]
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code > 31 && code !== 127;
    })
    .join("")
    .trim();
  if (!name) throw new Error("Profile name is required.");
  return name.slice(0, 80);
};

export const validateHost = (value: string): string => {
  const host = value.trim().replace(/^\[|\]$/g, "");
  if (!host || host.length > 253 || /[\s/@?#]/.test(host)) {
    throw new Error("Enter a valid proxy hostname or IP address.");
  }
  return host;
};

export const validatePort = (value: number): number => {
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error("Proxy port must be between 1 and 65535.");
  }
  return value;
};

export const normalizeEndpoint = (endpoint: ProxyEndpoint): ProxyEndpoint => {
  if (!supportedSchemes.has(endpoint.scheme)) {
    throw new Error("Unsupported proxy protocol.");
  }
  const normalized: ProxyEndpoint = {
    scheme: endpoint.scheme,
    host: validateHost(endpoint.host),
    port: validatePort(Number(endpoint.port)),
  };
  const username = endpoint.username?.trim();
  if (username) normalized.username = username.slice(0, 256);
  if (endpoint.password) normalized.password = endpoint.password.slice(0, 512);
  return normalized;
};

export const normalizeRulePattern = (value: string): string => {
  const pattern = value.trim().toLowerCase();
  if (!pattern) throw new Error("Empty routing rule.");
  if (pattern === "<local>") return pattern;
  if (
    pattern.length > 253 ||
    /[:/@?#\s]/.test(pattern) ||
    !/^(?:\*\.)?(?:[a-z0-9_~-]+\.)*[a-z0-9_~-]+$/.test(pattern)
  ) {
    throw new Error(`Invalid domain rule: ${value}`);
  }
  return pattern;
};

export const normalizeRuleList = (items: string[]): string[] =>
  Array.from(
    new Set(
      items
        .map((item) => item.trim())
        .filter(Boolean)
        .map(normalizeRulePattern),
    ),
  ).slice(0, 2_000);

export const normalizeBypassList = (items: string[]): string[] =>
  Array.from(
    new Set(
      [...DEFAULT_BYPASS_LIST, ...items]
        .map((item) => item.trim())
        .filter(Boolean)
        .map((item) => item.slice(0, 253)),
    ),
  ).slice(0, 1_000);

export const normalizeProfile = (profile: ProxyProfile): ProxyProfile => {
  const base = {
    id: profile.id || createId(),
    name: cleanName(profile.name),
    color: /^#[0-9a-f]{6}$/i.test(profile.color)
      ? profile.color
      : PROFILE_COLORS[0]!,
    bypassList: normalizeBypassList(profile.bypassList ?? []),
    createdAt: Number.isFinite(profile.createdAt)
      ? profile.createdAt
      : Date.now(),
    updatedAt: Date.now(),
    ...(profile.origin?.kind === "subscription" &&
    typeof profile.origin.subscriptionId === "string"
      ? {
          origin: {
            kind: "subscription" as const,
            subscriptionId: profile.origin.subscriptionId.slice(0, 100),
          },
        }
      : {}),
  };

  if (profile.kind === "fixed") {
    return {
      ...base,
      kind: "fixed",
      endpoint: normalizeEndpoint(profile.endpoint),
    };
  }

  if (profile.kind === "smart") {
    const smart: SmartProfile = {
      ...base,
      kind: "smart",
      endpoint: normalizeEndpoint(profile.endpoint),
      proxyDomains: normalizeRuleList(profile.proxyDomains),
      directDomains: normalizeRuleList(profile.directDomains),
      defaultRoute: profile.defaultRoute === "direct" ? "direct" : "proxy",
    };
    return smart;
  }

  const pac: PacProfile = {
    ...base,
    kind: "pac",
    source: profile.source === "url" ? "url" : "script",
    mandatory: Boolean(profile.mandatory),
  };
  if (pac.source === "url") {
    const url = new URL(profile.url ?? "");
    if (!["http:", "https:"].includes(url.protocol)) {
      throw new Error("PAC URL must use HTTP or HTTPS.");
    }
    pac.url = url.toString();
  } else {
    const script = profile.script?.trim() ?? "";
    if (
      !script ||
      new TextEncoder().encode(script).length > MAX_PAC_SCRIPT_BYTES
    ) {
      throw new Error("PAC script is empty or too large.");
    }
    if (!script.includes("FindProxyForURL")) {
      throw new Error("PAC script must define FindProxyForURL.");
    }
    pac.script = script;
  }
  return pac;
};
