import type {
  AppState,
  ClashFlowBackup,
  ProxyEndpoint,
  ProxyProfile,
} from "./types";

const redactEndpoint = (endpoint: ProxyEndpoint): ProxyEndpoint => ({
  scheme: endpoint.scheme,
  host: endpoint.host,
  port: endpoint.port,
});

export const redactProfile = (profile: ProxyProfile): ProxyProfile => {
  if (profile.kind === "pac") return { ...profile };
  return { ...profile, endpoint: redactEndpoint(profile.endpoint) };
};

export const createBackup = (
  state: AppState,
  includeSecrets: boolean,
): ClashFlowBackup => ({
  format: "clashflow-backup",
  version: 1,
  exportedAt: new Date().toISOString(),
  includesSecrets: includeSecrets,
  profiles: includeSecrets
    ? state.profiles.map((profile) => structuredClone(profile))
    : state.profiles.map(redactProfile),
  settings: { ...state.settings },
});
