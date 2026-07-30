import { parse as parseYaml } from "yaml";
import { MAX_IMPORT_BYTES, PROFILE_COLORS } from "./constants";
import type {
  ClashFlowBackup,
  ProxyEndpoint,
  ProxyProfile,
  ProxyScheme,
} from "./types";
import { cleanName, createId, normalizeProfile } from "./validation";

const ensureImportSize = (text: string): void => {
  if (new TextEncoder().encode(text).length > MAX_IMPORT_BYTES) {
    throw new Error("Import is larger than 1 MB.");
  }
};

const profileFromEndpoint = (
  endpoint: ProxyEndpoint,
  name: string,
  index: number,
): ProxyProfile =>
  normalizeProfile({
    id: createId(),
    kind: "fixed",
    name: cleanName(name),
    color: PROFILE_COLORS[index % PROFILE_COLORS.length]!,
    endpoint,
    bypassList: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

const parseProxyUrl = (value: string): ProxyEndpoint | null => {
  try {
    const url = new URL(value);
    const scheme = url.protocol.replace(":", "") as ProxyScheme;
    if (!["http", "https", "socks4", "socks5"].includes(scheme)) return null;
    const defaultPorts: Record<ProxyScheme, number> = {
      http: 80,
      https: 443,
      socks4: 1080,
      socks5: 1080,
    };
    const port = url.port ? Number(url.port) : defaultPorts[scheme];
    if (!port) return null;
    return {
      scheme,
      host: url.hostname,
      port,
      ...(url.username ? { username: decodeURIComponent(url.username) } : {}),
      ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
    };
  } catch {
    return null;
  }
};

export interface SubscriptionParseResult {
  profiles: ProxyProfile[];
  compatibleCount: number;
  ignoredCount: number;
  format: "clash-yaml" | "proxy-list" | "clashflow-backup";
}

const decodeBase64Subscription = (value: string): string | null => {
  const compact = value.replace(/\s/g, "");
  if (
    compact.length < 16 ||
    compact.includes("://") ||
    !/^[A-Za-z0-9+/_=-]+$/.test(compact)
  ) {
    return null;
  }
  try {
    const normalized = compact.replace(/-/g, "+").replace(/_/g, "/");
    const padded =
      normalized + "=".repeat((4 - (normalized.length % 4 || 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (character) =>
      character.charCodeAt(0),
    );
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return decoded.includes("://") || decoded.includes("\n") ? decoded : null;
  } catch {
    return null;
  }
};

const proxyLinesWithStats = (text: string): SubscriptionParseResult => {
  ensureImportSize(text);
  const candidates = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
  const profiles: ProxyProfile[] = [];
  for (const line of candidates) {
    const separator = line.indexOf("|");
    const label = separator > 0 ? line.slice(0, separator).trim() : "";
    const value = separator > 0 ? line.slice(separator + 1).trim() : line;
    let endpoint = parseProxyUrl(value);
    if (!endpoint && !value.includes("://")) {
      const fields = value.split(":");
      if (fields.length === 2 || fields.length === 4) {
        const [host, port, username, password] = fields;
        endpoint = {
          scheme: "http",
          host: host!,
          port: Number(port),
          ...(username ? { username } : {}),
          ...(password ? { password } : {}),
        };
      }
    }
    if (!endpoint) continue;
    try {
      profiles.push(
        profileFromEndpoint(
          endpoint,
          label || `${endpoint.scheme.toUpperCase()} ${endpoint.host}`,
          profiles.length,
        ),
      );
    } catch {
      // An invalid row is counted as ignored below.
    }
  }
  return {
    profiles,
    compatibleCount: profiles.length,
    ignoredCount: Math.max(0, candidates.length - profiles.length),
    format: "proxy-list",
  };
};

export const parseProxyLines = (text: string): ProxyProfile[] => {
  const { profiles } = proxyLinesWithStats(text);
  if (!profiles.length) {
    throw new Error(
      "No supported HTTP, HTTPS, SOCKS4 or SOCKS5 proxies were found.",
    );
  }
  return profiles;
};

const clashYamlWithStats = (text: string): SubscriptionParseResult => {
  ensureImportSize(text);
  const document = parseYaml(text, {
    maxAliasCount: 20,
    prettyErrors: true,
    uniqueKeys: true,
  }) as Record<string, unknown> | null;
  if (!document || !Array.isArray(document.proxies)) {
    throw new Error("Clash YAML does not contain a proxies list.");
  }
  const profiles: ProxyProfile[] = [];
  for (const item of document.proxies) {
    if (!item || typeof item !== "object") continue;
    const proxy = item as Record<string, unknown>;
    const rawType = String(proxy.type ?? "").toLowerCase();
    const scheme: ProxyScheme | null =
      rawType === "http" || rawType === "https"
        ? rawType
        : rawType === "socks5"
          ? "socks5"
          : null;
    if (!scheme) continue;
    const endpoint: ProxyEndpoint = {
      scheme,
      host: String(proxy.server ?? ""),
      port: Number(proxy.port),
      ...(proxy.username ? { username: String(proxy.username) } : {}),
      ...(proxy.password ? { password: String(proxy.password) } : {}),
    };
    try {
      profiles.push(
        profileFromEndpoint(
          endpoint,
          String(proxy.name ?? `${scheme.toUpperCase()} proxy`),
          profiles.length,
        ),
      );
    } catch {
      // Invalid supported nodes are counted as ignored.
    }
  }
  return {
    profiles,
    compatibleCount: profiles.length,
    ignoredCount: Math.max(0, document.proxies.length - profiles.length),
    format: "clash-yaml",
  };
};

export const parseClashYaml = (text: string): ProxyProfile[] => {
  const { profiles } = clashYamlWithStats(text);
  if (!profiles.length) {
    throw new Error(
      "This pure Chrome build can import Clash HTTP and SOCKS5 nodes. The YAML contains no supported nodes.",
    );
  }
  return profiles;
};

export const parseSubscriptionPayload = (
  text: string,
): SubscriptionParseResult => {
  ensureImportSize(text);
  const decoded = decodeBase64Subscription(text.trim());
  const payload = (decoded ?? text).trim();
  if (!payload) throw new Error("Subscription returned an empty response.");
  if (payload.startsWith("{")) {
    try {
      const profiles = parseBackup(payload);
      return {
        profiles,
        compatibleCount: profiles.length,
        ignoredCount: 0,
        format: "clashflow-backup",
      };
    } catch {
      // Continue with the subscription formats below.
    }
  }
  const result =
    /(^|\n)\s*proxies\s*:/m.test(payload) ||
    /(^|\n)\s*proxy-groups\s*:/m.test(payload)
      ? clashYamlWithStats(payload)
      : proxyLinesWithStats(payload);
  if (!result.profiles.length) {
    throw new Error(
      "No Chrome-compatible HTTP, HTTPS, SOCKS4 or SOCKS5 nodes were found. VMess, VLESS, Trojan, Shadowsocks and Hysteria require a native Clash core.",
    );
  }
  return result;
};

export const parseBackup = (text: string): ProxyProfile[] => {
  ensureImportSize(text);
  const value = JSON.parse(text) as Partial<ClashFlowBackup>;
  if (
    value.format !== "clashflow-backup" ||
    value.version !== 1 ||
    !Array.isArray(value.profiles)
  ) {
    throw new Error("Not a ClashFlow backup.");
  }
  return value.profiles.map((profile) =>
    normalizeProfile(profile as ProxyProfile),
  );
};

export const detectAndParseImport = (text: string): ProxyProfile[] => {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("Paste a proxy list, Clash YAML or backup.");
  if (trimmed.startsWith("{")) {
    try {
      return parseBackup(trimmed);
    } catch {
      // Continue with other formats.
    }
  }
  if (
    /(^|\n)\s*proxies\s*:/m.test(trimmed) ||
    /(^|\n)\s*proxy-groups\s*:/m.test(trimmed)
  ) {
    return parseClashYaml(trimmed);
  }
  return parseProxyLines(trimmed);
};
