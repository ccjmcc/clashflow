import { describe, expect, it } from "vitest";
import { createBackup } from "../src/backup";
import { defaultState, STORAGE_KEY } from "../src/constants";
import {
  clearState,
  loadState,
  saveState,
  upsertProfile,
} from "../src/storage";
import type { AppState, FixedProfile } from "../src/types";

const profile: FixedProfile = {
  id: "office",
  kind: "fixed",
  name: "Office",
  color: "#6656e8",
  endpoint: {
    scheme: "https",
    host: "proxy.example",
    port: 443,
    username: "alice",
    password: "secret",
  },
  bypassList: [],
  createdAt: 1,
  updatedAt: 1,
};

const stateWithProfile = (): AppState => ({
  ...defaultState(),
  privacyAccepted: true,
  profiles: [profile],
});

describe("backup and local storage", () => {
  it("redacts credentials unless explicitly requested", () => {
    const redacted = createBackup(stateWithProfile(), false);
    const full = createBackup(stateWithProfile(), true);
    expect(redacted.profiles[0]).toMatchObject({
      endpoint: { scheme: "https", host: "proxy.example", port: 443 },
    });
    expect(
      redacted.profiles[0]?.kind !== "pac"
        ? redacted.profiles[0]?.endpoint.username
        : undefined,
    ).toBeUndefined();
    expect(full.profiles[0]).toMatchObject({
      endpoint: { username: "alice", password: "secret" },
    });
  });

  it("normalizes state when saving and loading", async () => {
    await saveState(stateWithProfile());
    const loaded = await loadState();
    expect(loaded.privacyAccepted).toBe(true);
    expect(loaded.profiles[0]?.bypassList).toContain("<local>");
    expect(chrome.storage.local.set).toHaveBeenCalledWith(
      expect.objectContaining({ [STORAGE_KEY]: expect.any(Object) }),
    );
  });

  it("drops invalid stored profiles and stale active IDs", async () => {
    await chrome.storage.local.set({
      [STORAGE_KEY]: {
        ...defaultState(),
        connectionMode: "profile",
        activeProfileId: "missing",
        profiles: [{ broken: true }],
      },
    });
    const loaded = await loadState();
    expect(loaded.profiles).toEqual([]);
    expect(loaded.activeProfileId).toBeNull();
  });

  it("updates an existing profile rather than duplicating it", () => {
    const initial = stateWithProfile();
    const updated = upsertProfile(initial, { ...profile, name: "Renamed" });
    expect(updated.profiles).toHaveLength(1);
    expect(updated.profiles[0]?.name).toBe("Renamed");
  });

  it("clears the application storage key", async () => {
    await saveState(stateWithProfile());
    expect(await clearState()).toEqual(defaultState());
    expect(
      (await chrome.storage.local.get(STORAGE_KEY))[STORAGE_KEY],
    ).toBeUndefined();
  });
});
