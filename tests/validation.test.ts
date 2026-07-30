import { describe, expect, it } from "vitest";
import {
  cleanName,
  normalizeProfile,
  normalizeRuleList,
  validateHost,
  validatePort,
} from "../src/validation";

describe("profile validation", () => {
  it("cleans control characters from names", () => {
    expect(cleanName("  Office\u0000\nProxy  ")).toBe("OfficeProxy");
  });

  it("rejects empty profile names", () => {
    expect(() => cleanName(" \u0007 ")).toThrow("Profile name is required");
  });

  it("normalizes bracketed IPv6 hosts", () => {
    expect(validateHost("[::1]")).toBe("::1");
  });

  it("rejects URL-like hosts", () => {
    expect(() => validateHost("https://proxy.test")).toThrow("valid proxy");
  });

  it("validates the complete TCP port range", () => {
    expect(validatePort(1)).toBe(1);
    expect(validatePort(65535)).toBe(65535);
    expect(() => validatePort(0)).toThrow("between 1 and 65535");
    expect(() => validatePort(1.5)).toThrow("between 1 and 65535");
  });

  it("deduplicates normalized routing rules", () => {
    expect(
      normalizeRuleList([" Example.com ", "example.com", "*.EXAMPLE.net"]),
    ).toEqual(["example.com", "*.example.net"]);
  });

  it("adds safe local bypass entries to fixed profiles", () => {
    const profile = normalizeProfile({
      id: "office",
      kind: "fixed",
      name: "Office",
      color: "#6656e8",
      endpoint: { scheme: "socks5", host: "127.0.0.1", port: 1080 },
      bypassList: ["intranet.test"],
      createdAt: 1,
      updatedAt: 1,
    });
    expect(profile.bypassList).toEqual(
      expect.arrayContaining([
        "<local>",
        "localhost",
        "127.0.0.1",
        "::1",
        "intranet.test",
      ]),
    );
  });

  it("validates PAC URLs and inline scripts", () => {
    const base = {
      id: "pac",
      kind: "pac" as const,
      name: "PAC",
      color: "#6656e8",
      bypassList: [],
      createdAt: 1,
      updatedAt: 1,
      mandatory: true,
    };
    expect(
      normalizeProfile({
        ...base,
        source: "url",
        url: "https://proxy.test/file.pac",
      }),
    ).toMatchObject({ source: "url", url: "https://proxy.test/file.pac" });
    expect(() =>
      normalizeProfile({ ...base, source: "url", url: "file:///tmp/test.pac" }),
    ).toThrow("HTTP or HTTPS");
    expect(() =>
      normalizeProfile({
        ...base,
        source: "script",
        script: "return 'DIRECT';",
      }),
    ).toThrow("FindProxyForURL");
  });
});
