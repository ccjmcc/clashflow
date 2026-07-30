import { describe, expect, it } from "vitest";
import {
  detectAndParseImport,
  parseBackup,
  parseClashYaml,
  parseProxyLines,
  parseSubscriptionPayload,
} from "../src/importers";

describe("profile importers", () => {
  it("imports named proxy URLs and decodes credentials", () => {
    const [profile] = parseProxyLines(
      "Work|socks5://hello%40mail:p%40ss@proxy.example:1080",
    );
    expect(profile).toMatchObject({
      kind: "fixed",
      name: "Work",
      endpoint: {
        scheme: "socks5",
        host: "proxy.example",
        port: 1080,
        username: "hello@mail",
        password: "p@ss",
      },
    });
  });

  it("imports host:port and host:port:user:password lines", () => {
    const profiles = parseProxyLines(
      "one.test:8080\nsecure.test:3128:alice:secret",
    );
    expect(profiles).toHaveLength(2);
    expect(profiles[1]).toMatchObject({
      endpoint: {
        host: "secure.test",
        port: 3128,
        username: "alice",
        password: "secret",
      },
    });
  });

  it("ignores comments and unsupported URL schemes", () => {
    expect(() => parseProxyLines("# comment\nvmess://example")).toThrow(
      "No supported HTTP",
    );
  });

  it("extracts only Chrome-supported nodes from Clash YAML", () => {
    const profiles = parseClashYaml(`
proxies:
  - name: "Web"
    type: http
    server: web.example
    port: 8080
  - name: "Socks"
    type: socks5
    server: socks.example
    port: 1080
    username: user
    password: pass
  - name: "Tunnel"
    type: vmess
    server: ignored.example
    port: 443
`);
    expect(profiles).toHaveLength(2);
    expect(profiles.map((profile) => profile.name)).toEqual(["Web", "Socks"]);
  });

  it("explains when Clash YAML has no supported nodes", () => {
    expect(() =>
      parseClashYaml(
        "proxies:\n  - { name: Tunnel, type: vmess, server: x, port: 443 }",
      ),
    ).toThrow("pure Chrome build");
  });

  it("imports a valid ClashFlow backup", () => {
    const profiles = parseBackup(
      JSON.stringify({
        format: "clashflow-backup",
        version: 1,
        profiles: [
          {
            id: "one",
            kind: "fixed",
            name: "One",
            color: "#6656e8",
            endpoint: { scheme: "http", host: "proxy.test", port: 8080 },
            bypassList: [],
            createdAt: 1,
            updatedAt: 1,
          },
        ],
      }),
    );
    expect(profiles).toHaveLength(1);
  });

  it("auto-detects backup, YAML, and line formats", () => {
    const backup = JSON.stringify({
      format: "clashflow-backup",
      version: 1,
      profiles: [
        {
          id: "one",
          kind: "fixed",
          name: "One",
          color: "#6656e8",
          endpoint: { scheme: "http", host: "proxy.test", port: 8080 },
          bypassList: [],
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    });
    expect(detectAndParseImport(backup)).toHaveLength(1);
    expect(
      detectAndParseImport(
        "proxies:\n  - { name: S, type: socks5, server: x.test, port: 1080 }",
      ),
    ).toHaveLength(1);
    expect(detectAndParseImport("http://x.test:80")).toHaveLength(1);
  });

  it("limits imports to one megabyte", () => {
    expect(() => parseProxyLines("x".repeat(1_000_001))).toThrow(
      "larger than 1 MB",
    );
  });

  it("decodes base64 subscriptions and counts unsupported nodes", () => {
    const payload = [
      "socks5://proxy.test:1080",
      "vmess://unsupported",
      "trojan://unsupported",
    ].join("\n");
    const encoded = btoa(payload);
    expect(parseSubscriptionPayload(encoded)).toMatchObject({
      compatibleCount: 1,
      ignoredCount: 2,
      format: "proxy-list",
    });
  });

  it("reports compatible and ignored Clash YAML nodes", () => {
    expect(
      parseSubscriptionPayload(`
proxies:
  - { name: Web, type: http, server: web.test, port: 8080 }
  - { name: Tunnel, type: vless, server: tunnel.test, port: 443 }
`),
    ).toMatchObject({ compatibleCount: 1, ignoredCount: 1 });
  });
});
