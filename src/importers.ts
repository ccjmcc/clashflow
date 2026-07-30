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

export const parseProxyLines = (text: string): ProxyProfile[] => {
  ensureImportSize(text);
  const profiles: ProxyProfile[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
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
      // Skip invalid rows so one typo does not discard the entire import.
    }
  }
  if (!profiles.length) {
    throw new Error(
      "No supported HTTP, HTTPS, SOCKS4 or SOCKS5 proxies were found.",
    );
  }
  return profiles;
};

export const parseClashYaml = (text: string): ProxyProfile[] => {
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
    profiles.push(
      profileFromEndpoint(
        endpoint,
        String(proxy.name ?? `${scheme.toUpperCase()} proxy`),
        profiles.length,
      ),
    );
  }
  if (!profiles.length) {
    throw new Error(
      "This pure Chrome build can import Clash HTTP and SOCKS5 nodes. The YAML contains no supported nodes.",
    );
  }
  return profiles;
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
