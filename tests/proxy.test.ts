import { describe, expect, it, vi } from "vitest";
import { STORAGE_KEY, defaultState } from "../src/constants";
import {
  applyProfile,
  getProfileCredentials,
  getStatus,
  setConnectionMode,
} from "../src/proxy";
import type { AppState, FixedProfile } from "../src/types";

const profile: FixedProfile = {
  id: "office",
  kind: "fixed",
  name: "Office",
  color: "#6656e8",
  endpoint: {
    scheme: "http",
    host: "proxy.example",
    port: 8080,
    username: "alice",
    password: "secret",
  },
  bypassList: [],
  createdAt: 1,
  updatedAt: 1,
};

const storedState = (accepted = true): AppState => ({
  ...defaultState(),
  privacyAccepted: accepted,
  profiles: [profile],
});

describe("Chrome proxy control", () => {
  it("requires the local-data disclosure before activation", async () => {
    await chrome.storage.local.set({ [STORAGE_KEY]: storedState(false) });
    await expect(applyProfile(profile)).rejects.toThrow(
      "local-data disclosure",
    );
    expect(chrome.proxy.settings.set).not.toHaveBeenCalled();
  });

  it("applies a profile and records it as active", async () => {
    await chrome.storage.local.set({ [STORAGE_KEY]: storedState() });
    const state = await applyProfile(profile);
    expect(chrome.proxy.settings.set).toHaveBeenCalledWith({
      value: expect.objectContaining({ mode: "fixed_servers" }),
      scope: "regular",
    });
    expect(state).toMatchObject({
      connectionMode: "profile",
      activeProfileId: "office",
      lastProfileId: "office",
    });
  });

  it("refuses to override another extension", async () => {
    await chrome.storage.local.set({ [STORAGE_KEY]: storedState() });
    (
      chrome.proxy.settings.get as unknown as ReturnType<typeof vi.fn>
    ).mockResolvedValueOnce({
      levelOfControl: "controlled_by_other_extensions",
      value: { mode: "system" },
    });
    await expect(applyProfile(profile)).rejects.toThrow("controlled by policy");
  });

  it("switches cleanly between direct and system mode", async () => {
    await chrome.storage.local.set({ [STORAGE_KEY]: storedState() });
    expect((await setConnectionMode("direct")).connectionMode).toBe("direct");
    expect(chrome.proxy.settings.set).toHaveBeenCalledWith({
      value: { mode: "direct" },
      scope: "regular",
    });
    expect((await setConnectionMode("system")).connectionMode).toBe("system");
    expect(chrome.proxy.settings.clear).toHaveBeenCalledWith({
      scope: "regular",
    });
  });

  it("reports the active profile and effective mode", async () => {
    await chrome.storage.local.set({
      [STORAGE_KEY]: {
        ...storedState(),
        connectionMode: "profile",
        activeProfileId: "office",
      },
    });
    (
      chrome.proxy.settings.get as unknown as ReturnType<typeof vi.fn>
    ).mockResolvedValueOnce({
      levelOfControl: "controlled_by_this_extension",
      value: { mode: "fixed_servers" },
    });
    await expect(getStatus()).resolves.toMatchObject({
      activeProfileId: "office",
      activeProfileName: "Office",
      effectiveMode: "fixed_servers",
    });
  });

  it("returns credentials only for an active non-PAC profile", () => {
    const state = {
      ...storedState(),
      connectionMode: "profile" as const,
      activeProfileId: "office",
    };
    expect(getProfileCredentials(state)).toEqual({
      username: "alice",
      password: "secret",
    });
    expect(
      getProfileCredentials({ ...state, connectionMode: "system" }),
    ).toBeNull();
  });
});
