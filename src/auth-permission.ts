import type { Language, ProxyProfile } from "./types";

export const profileNeedsAuthPermission = (profile: ProxyProfile): boolean =>
  profile.kind !== "pac" && Boolean(profile.endpoint.username);

export const ensureProxyAuthPermission = async (
  profiles: ProxyProfile[],
  language: Language,
): Promise<void> => {
  if (!profiles.some(profileNeedsAuthPermission)) return;
  const origins = ["<all_urls>"];
  if (await chrome.permissions.contains({ origins })) return;
  const granted = await chrome.permissions.request({ origins });
  if (!granted) {
    throw new Error(
      language === "zh"
        ? "代理认证授权被拒绝。请移除用户名和密码，或允许 ClashFlow 响应网站的代理认证请求。"
        : "Proxy authentication permission was declined. Remove the username and password, or allow ClashFlow to respond to proxy authentication requests.",
    );
  }
};
