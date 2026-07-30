import type { ProxyEndpoint, ProxyProfile, SmartProfile } from "./types";

export const endpointToPacDirective = (endpoint: ProxyEndpoint): string => {
  const host = endpoint.host.includes(":")
    ? `[${endpoint.host}]`
    : endpoint.host;
  const prefix: Record<ProxyEndpoint["scheme"], string> = {
    http: "PROXY",
    https: "HTTPS",
    socks4: "SOCKS",
    socks5: "SOCKS5",
  };
  return `${prefix[endpoint.scheme]} ${host}:${endpoint.port}`;
};

const pacArray = (items: string[]): string => JSON.stringify(items);

export const generateSmartPac = (profile: SmartProfile): string => {
  const proxy = endpointToPacDirective(profile.endpoint);
  const defaultDirective = profile.defaultRoute === "proxy" ? proxy : "DIRECT";
  return [
    `var CLASHFLOW_PROXY = ${JSON.stringify(proxy)};`,
    `var CLASHFLOW_PROXY_DOMAINS = ${pacArray(profile.proxyDomains)};`,
    `var CLASHFLOW_DIRECT_DOMAINS = ${pacArray(profile.directDomains)};`,
    "function clashFlowMatches(host, pattern) {",
    '  if (pattern === "<local>") return isPlainHostName(host);',
    '  if (pattern.indexOf("*.") === 0) {',
    "    var suffix = pattern.slice(1);",
    "    return host.length > suffix.length && host.slice(-suffix.length) === suffix;",
    "  }",
    "  return host === pattern || (host.length > pattern.length && host.slice(-(pattern.length + 1)) === '.' + pattern);",
    "}",
    "function clashFlowAny(host, patterns) {",
    "  for (var i = 0; i < patterns.length; i++) {",
    "    if (clashFlowMatches(host, patterns[i])) return true;",
    "  }",
    "  return false;",
    "}",
    "function FindProxyForURL(url, host) {",
    "  host = host.toLowerCase();",
    '  if (isPlainHostName(host) || host === "localhost" || host === "127.0.0.1" || host === "::1") return "DIRECT";',
    '  if (clashFlowAny(host, CLASHFLOW_DIRECT_DOMAINS)) return "DIRECT";',
    "  if (clashFlowAny(host, CLASHFLOW_PROXY_DOMAINS)) return CLASHFLOW_PROXY;",
    `  return ${JSON.stringify(defaultDirective)};`,
    "}",
  ].join("\n");
};

export const profileToProxyConfig = (
  profile: ProxyProfile,
): chrome.proxy.ProxyConfig => {
  if (profile.kind === "fixed") {
    return {
      mode: "fixed_servers",
      rules: {
        singleProxy: {
          scheme: profile.endpoint.scheme,
          host: profile.endpoint.host,
          port: profile.endpoint.port,
        },
        bypassList: profile.bypassList,
      },
    };
  }
  if (profile.kind === "smart") {
    return {
      mode: "pac_script",
      pacScript: {
        data: generateSmartPac(profile),
        mandatory: true,
      },
    };
  }
  return {
    mode: "pac_script",
    pacScript:
      profile.source === "url"
        ? { url: profile.url!, mandatory: profile.mandatory }
        : { data: profile.script!, mandatory: profile.mandatory },
  };
};
