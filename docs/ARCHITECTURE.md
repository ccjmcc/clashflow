# Architecture

ClashFlow is a Manifest V3 extension with three runtime surfaces:

1. The popup provides quick status and switching.
2. The options page provides profile, routing, import/export, privacy, and
   settings management.
3. The background service worker owns proxy changes, badge state, storage
   messages, keyboard commands, and proxy authentication.

All state is normalized before writing to `chrome.storage.local`. User input is
bounded by profile, import, PAC-size, port, host, and routing-rule validators.
Smart routing is compiled into a deterministic PAC script and passed to
`chrome.proxy.settings`.

There are no content scripts, external APIs, analytics SDKs, remote application
servers, or remotely executed extension modules.
