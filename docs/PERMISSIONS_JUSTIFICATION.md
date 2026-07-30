# Chrome permission justifications

## Single purpose

ClashFlow's single purpose is to let users configure and switch Chrome's
standard proxy modes and locally route domains through user-provided proxy
profiles, including profiles downloaded from user-provided subscription URLs.

## Required permissions

### `proxy`

Reads Chrome's proxy control status and sets the user's selected system, direct,
fixed-server, or PAC configuration. This is the core product function.

### `storage`

Stores profiles, subscription URLs and refresh status, routing rules, optional
credentials, settings, active mode, and privacy-consent state locally in the
user's Chrome profile.

### `alarms`

Runs a lightweight periodic check for subscription sources whose user-selected
refresh interval has elapsed. It does not run analytics or background browsing.

### `webRequest`

Receives Chrome's proxy authentication challenge events. ClashFlow does not
inspect response bodies, modify page content, or store request history.

### `webRequestAuthProvider`

Allows Manifest V3 to answer a proxy authentication challenge with the username
and password from the active local profile.

## Optional host permission

### Subscription provider domains

When a user adds a subscription URL, ClashFlow requests access only to that
URL's HTTP or HTTPS origin. This lets the background service worker fetch the
provider's proxy list. The request happens directly between the user's browser
and the chosen provider.

### `<all_urls>` for proxy authentication

Chrome filters `onAuthRequired` events by host access, and a proxy challenge can
occur while any website is loading. ClashFlow therefore requests optional
access to all URLs only when the user selects a proxy username.

The permission is not requested for credential-free HTTP/HTTPS/SOCKS profiles,
smart routing, or PAC-only use. When granted, it is used only for proxy
authentication (`details.isProxy === true`). ClashFlow does not inject content
scripts, read page content, collect history, or transmit URLs.

## Remote code

ClashFlow does not download or execute extension JavaScript or WebAssembly.
React, YAML parsing, and all application code are bundled in the store package.
A user-provided PAC URL is passed to Chrome through the documented
`chrome.proxy` PAC configuration and is not loaded as extension JavaScript.

## Code execution

ClashFlow does not use `eval`, `new Function`, remotely hosted scripts, or an
unsafe extension content-security policy.
