# ClashFlow

ClashFlow is a local-first proxy profile and smart-routing extension for Google
Chrome. It switches Chrome between system, direct, HTTP, HTTPS, SOCKS4, SOCKS5,
and PAC modes without accounts, analytics, ads, or a bundled proxy service.

[Website](https://www.easytool.me/clashflow/) ·
[Privacy](https://www.easytool.me/clashflow/privacy/) ·
[Support](https://github.com/ccjmcc/clashflow/issues)

## What it does

- Create and switch standard Chrome proxy profiles.
- Turn the selected proxy on or off with one master switch.
- Route selected domains through a proxy with locally generated PAC rules.
- Use inline PAC scripts or user-provided PAC URLs.
- Import HTTP/SOCKS proxy lines, supported nodes from Clash YAML, or ClashFlow
  JSON backups.
- Export redacted backups by default; credentials are included only after an
  explicit opt-in.
- Respond to proxy authentication challenges for the active profile.
- Keep settings in `chrome.storage.local`; no telemetry or remote application
  backend.
- Offer English and Simplified Chinese interfaces, light/dark themes, a compact
  popup, a straightforward dashboard, and the `Alt+Shift+C` toggle shortcut.

## Important scope

ClashFlow is a pure Chrome extension. Chrome natively supports HTTP, HTTPS,
SOCKS4, SOCKS5, and PAC proxy configurations. Protocols that require a native
network core—such as VMess, VLESS, Trojan, Hysteria, WireGuard, or TUN—cannot
run inside this extension.

Clash YAML import is intentionally limited to `http`, `https`, and `socks5`
nodes. ClashFlow is an independent project and is not affiliated with Clash,
Mihomo, or any proxy provider.

## Privacy and permissions

Profiles, routing rules, optional usernames/passwords, and preferences stay in
Chrome's local extension storage. ClashFlow does not upload or analyze browsing
data. The optional `<all_urls>` host permission is requested only when a user
saves a proxy username, because Chrome requires it to deliver proxy
authentication challenges. It is not required for credential-free profiles.

See [Privacy Policy](docs/PRIVACY_POLICY.md) and
[Permission Justifications](docs/PERMISSIONS_JUSTIFICATION.md).

## Local development

Requirements: Node.js 22+ and npm 10+.

```bash
npm install
npm run assets
npm run dev
```

For a production check and package:

```bash
npm run check
npm run zip
```

Load `.output/chrome-mv3` from `chrome://extensions` using **Load unpacked**.
The generated store ZIP is written under `.output/`.

## Import formats

Proxy line:

```text
Office|socks5://username:password@127.0.0.1:1080
http://proxy.example:8080
proxy.example:3128:user:password
```

Clash YAML:

```yaml
proxies:
  - name: Office
    type: socks5
    server: 127.0.0.1
    port: 1080
```

## Security

Please report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).
Do not include live proxy credentials in public issues.

## License

[MIT](LICENSE) © 2026 cieuly

---

## 中文简介

ClashFlow 是一个纯 Chrome、本地优先的代理档案与智能分流扩展，支持
HTTP、HTTPS、SOCKS4、SOCKS5 和 PAC。无需账号，不含广告和统计，也不提供
代理服务器。配置保存在浏览器本地。

由于 Chrome 扩展不能运行本机网络内核，VMess、VLESS、Trojan、Hysteria 和
TUN 不在支持范围内；Clash YAML 只会导入 Chrome 能直接使用的 HTTP、HTTPS
和 SOCKS5 节点。
