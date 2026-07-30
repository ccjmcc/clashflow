import { beforeEach, vi } from "vitest";

const localStore: Record<string, unknown> = {};

const storageLocal = {
  get: vi.fn(async (key: string | string[]) => {
    const keys = Array.isArray(key) ? key : [key];
    return Object.fromEntries(
      keys
        .filter((item) => item in localStore)
        .map((item) => [item, localStore[item]]),
    );
  }),
  set: vi.fn(async (items: Record<string, unknown>) => {
    Object.assign(localStore, items);
  }),
  remove: vi.fn(async (key: string | string[]) => {
    for (const item of Array.isArray(key) ? key : [key])
      delete localStore[item];
  }),
  clear: vi.fn(async () => {
    for (const key of Object.keys(localStore)) delete localStore[key];
  }),
};

const proxySettings = {
  get: vi.fn(async () => ({
    levelOfControl: "controllable_by_this_extension",
    value: { mode: "system" },
  })),
  set: vi.fn(async () => undefined),
  clear: vi.fn(async () => undefined),
};

Object.defineProperty(globalThis, "chrome", {
  configurable: true,
  value: {
    storage: { local: storageLocal },
    proxy: { settings: proxySettings },
    runtime: {
      sendMessage: vi.fn(),
      openOptionsPage: vi.fn(async () => undefined),
      getManifest: vi.fn(() => ({ version: "0.1.0" })),
    },
    permissions: {
      contains: vi.fn(async () => false),
      request: vi.fn(async () => true),
    },
  },
});

beforeEach(() => {
  for (const key of Object.keys(localStore)) delete localStore[key];
  vi.clearAllMocks();
  proxySettings.get.mockResolvedValue({
    levelOfControl: "controllable_by_this_extension",
    value: { mode: "system" },
  });
});
