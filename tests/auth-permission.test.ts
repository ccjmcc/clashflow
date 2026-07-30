import { describe, expect, it, vi } from "vitest";
import {
  ensureProxyAuthPermission,
  profileNeedsAuthPermission,
} from "../src/auth-permission";
import type { FixedProfile } from "../src/types";

const profile = (username?: string): FixedProfile => ({
  id: "one",
  kind: "fixed",
  name: "One",
  color: "#6656e8",
  endpoint: {
    scheme: "http",
    host: "proxy.test",
    port: 8080,
    ...(username ? { username, password: "secret" } : {}),
  },
  bypassList: [],
  createdAt: 1,
  updatedAt: 1,
});

describe("optional proxy authentication permission", () => {
  it("does not request broad host access for credential-free profiles", async () => {
    expect(profileNeedsAuthPermission(profile())).toBe(false);
    await ensureProxyAuthPermission([profile()], "en");
    expect(chrome.permissions.request).not.toHaveBeenCalled();
  });

  it("requests access only when a username is configured", async () => {
    expect(profileNeedsAuthPermission(profile("alice"))).toBe(true);
    await ensureProxyAuthPermission([profile("alice")], "en");
    expect(chrome.permissions.request).toHaveBeenCalledWith({
      origins: ["<all_urls>"],
    });
  });

  it("does not prompt again when access is already granted", async () => {
    (
      chrome.permissions.contains as unknown as ReturnType<typeof vi.fn>
    ).mockResolvedValueOnce(true);
    await ensureProxyAuthPermission([profile("alice")], "en");
    expect(chrome.permissions.request).not.toHaveBeenCalled();
  });

  it("stops credential setup when permission is declined", async () => {
    (
      chrome.permissions.request as unknown as ReturnType<typeof vi.fn>
    ).mockResolvedValueOnce(false);
    await expect(
      ensureProxyAuthPermission([profile("alice")], "zh"),
    ).rejects.toThrow("代理认证授权被拒绝");
  });
});
