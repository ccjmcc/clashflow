import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifest: {
    default_locale: "en",
    name: "__MSG_extName__",
    short_name: "__MSG_extShortName__",
    description: "__MSG_extDescription__",
    version: "0.2.0",
    minimum_chrome_version: "121",
    permissions: [
      "alarms",
      "proxy",
      "storage",
      "webRequest",
      "webRequestAuthProvider",
    ],
    optional_host_permissions: ["<all_urls>"],
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'self';",
    },
    action: {
      default_popup: "popup.html",
      default_title: "__MSG_actionTitle__",
      default_icon: {
        "16": "icons/icon-16.png",
        "32": "icons/icon-32.png",
        "48": "icons/icon-48.png",
        "128": "icons/icon-128.png",
      },
    },
    icons: {
      "16": "icons/icon-16.png",
      "32": "icons/icon-32.png",
      "48": "icons/icon-48.png",
      "128": "icons/icon-128.png",
    },
    commands: {
      "toggle-proxy": {
        suggested_key: {
          default: "Alt+Shift+C",
          mac: "Alt+Shift+C",
        },
        description: "Toggle the last proxy profile",
      },
    },
  },
  vite: () => ({
    build: {
      sourcemap: false,
    },
  }),
});
