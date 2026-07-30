# Privacy practices 与权限申报

## Single purpose

```text
ClashFlow lets users configure, switch, and locally route Chrome traffic through user-provided HTTP, HTTPS, SOCKS, and PAC proxy profiles, including compatible nodes downloaded from user-provided subscription URLs.
```

## Data categories

采用保守、与代码一致的申报：

- Authentication information：**Yes**
- Web history：**Yes**
- 其他类别：**No**

说明：代理账号密码及可能包含服务商令牌的订阅 URL 仅保存在本机；订阅 URL
只在添加或刷新时发送给用户选择的服务商。Chrome 在代理认证事件中可能提供
当前请求 URL，ClashFlow 只在内存中处理，不记录、不上传。

## Data use certifications

全部确认：

- 不出售数据。
- 不将数据用于与单一用途无关的目的。
- 不用于个性化广告。
- 不用于信用评估或借贷。
- 不向开发者传输数据；订阅 URL 只发送给用户明确选择的订阅服务商。

## Privacy URL

`https://www.easytool.me/clashflow/privacy/`

## Remote code

选择 **No**。

```text
All extension JavaScript and dependencies are bundled in the submitted package. ClashFlow does not download or execute remote extension code. A user-provided PAC URL is passed to Chrome's documented proxy API and is not loaded as extension JavaScript.
```

## Permission justifications

### proxy

```text
Reads Chrome's proxy control status and sets the user-selected system, direct, fixed-server, or PAC configuration. This is ClashFlow's core function.
```

### storage

```text
Stores proxy profiles, subscription URLs and refresh status, routing rules, optional credentials, preferences, active mode, and consent state locally in the user's Chrome profile.
```

### alarms

```text
Checks periodically whether a user-configured proxy subscription is due for refresh. It is not used for analytics or background browsing.
```

### webRequest

```text
Receives proxy authentication challenge events. ClashFlow does not inspect response bodies, inject page content, or store request history.
```

### webRequestAuthProvider

```text
Allows Manifest V3 to answer a proxy authentication challenge with the username and password from the active local profile.
```

### Optional host access: all URLs

```text
ClashFlow requests access to a subscription provider's exact origin when the user adds its URL so the extension can retrieve that proxy list. Chrome also filters onAuthRequired events by host access, and a proxy challenge can occur while any website loads. ClashFlow requests all-URL access only when the user selects a proxy username. It uses that access only when details.isProxy is true, and does not read page content, collect history, inject scripts, or transmit browsing URLs.
```

## Account/payment

- 不需要账号。
- 不收费、无许可证、无订阅。
- 不提供代理服务。
