import { describe, expect, it } from "vitest";
import {
  endpointToPacDirective,
  generateSmartPac,
  profileToProxyConfig,
} from "../src/pac";
import type { SmartProfile } from "../src/types";

const smartProfile: SmartProfile = {
  id: "smart",
  kind: "smart",
  name: "Smart",
  color: "#6656e8",
  endpoint: { scheme: "socks5", host: "proxy.test", port: 1080 },
  proxyDomains: ["example.com", "*.blocked.test"],
  directDomains: ["internal.test"],
  defaultRoute: "direct",
  bypassList: [],
  createdAt: 1,
  updatedAt: 1,
};

describe("PAC generation", () => {
  it("uses Chrome PAC directives for every supported proxy type", () => {
    expect(endpointToPacDirective({ scheme: "http", host: "a", port: 1 })).toBe(
      "PROXY a:1",
    );
    expect(
      endpointToPacDirective({ scheme: "https", host: "a", port: 2 }),
    ).toBe("HTTPS a:2");
    expect(
      endpointToPacDirective({ scheme: "socks4", host: "a", port: 3 }),
    ).toBe("SOCKS a:3");
    expect(
      endpointToPacDirective({ scheme: "socks5", host: "::1", port: 4 }),
    ).toBe("SOCKS5 [::1]:4");
  });

  it("generates deterministic smart-routing PAC logic", () => {
    const script = generateSmartPac(smartProfile);
    expect(script).toContain('var CLASHFLOW_PROXY = "SOCKS5 proxy.test:1080"');
    expect(script).toContain('"example.com","*.blocked.test"');
    expect(script).toContain('return "DIRECT";');
    expect(script).toContain("function FindProxyForURL");
  });

  it("maps fixed profiles to fixed_servers config", () => {
    expect(
      profileToProxyConfig({
        id: "one",
        kind: "fixed",
        name: "One",
        color: "#6656e8",
        endpoint: { scheme: "http", host: "proxy.test", port: 8080 },
        bypassList: ["localhost"],
        createdAt: 1,
        updatedAt: 1,
      }),
    ).toEqual({
      mode: "fixed_servers",
      rules: {
        singleProxy: { scheme: "http", host: "proxy.test", port: 8080 },
        bypassList: ["localhost"],
      },
    });
  });

  it("maps smart and user PAC profiles to pac_script config", () => {
    expect(profileToProxyConfig(smartProfile)).toMatchObject({
      mode: "pac_script",
      pacScript: { mandatory: true },
    });
    expect(
      profileToProxyConfig({
        id: "pac",
        kind: "pac",
        name: "PAC",
        color: "#6656e8",
        source: "url",
        url: "https://proxy.test/file.pac",
        mandatory: false,
        bypassList: [],
        createdAt: 1,
        updatedAt: 1,
      }),
    ).toEqual({
      mode: "pac_script",
      pacScript: { url: "https://proxy.test/file.pac", mandatory: false },
    });
  });
});
