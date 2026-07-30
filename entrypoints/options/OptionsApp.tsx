import { useEffect, useMemo, useRef, useState } from "react";
import { sendRequest } from "../../src/api";
import { ensureProxyAuthPermission } from "../../src/auth-permission";
import { createBackup } from "../../src/backup";
import { downloadTextFile, readTextFile } from "../../src/download";
import { getTranslations } from "../../src/i18n";
import { detectAndParseImport } from "../../src/importers";
import { subscriptionOriginPattern } from "../../src/subscriptions";
import type {
  AppSettings,
  AppState,
  ProxyProfile,
  ProxyStatus,
  ProxySubscription,
} from "../../src/types";
import { ProfileEditor } from "./ProfileEditor";

type Section = "overview" | "subscriptions" | "nodes" | "import" | "settings";

const sectionFromHash = (): Section => {
  const value = location.hash.slice(1);
  return ["overview", "subscriptions", "nodes", "import", "settings"].includes(
    value,
  )
    ? (value as Section)
    : "overview";
};

const profileDescription = (profile: ProxyProfile): string =>
  profile.kind === "pac"
    ? `PAC · ${profile.source === "url" ? profile.url : "Script"}`
    : `${profile.endpoint.scheme.toUpperCase()} · ${profile.endpoint.host}:${profile.endpoint.port}`;

const formatTime = (value: number | null, language: "en" | "zh"): string =>
  value
    ? new Intl.DateTimeFormat(language === "zh" ? "zh-CN" : "en", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(value)
    : language === "zh"
      ? "尚未更新"
      : "Not updated";

export function OptionsApp() {
  const [state, setState] = useState<AppState | null>(null);
  const [status, setStatus] = useState<ProxyStatus | null>(null);
  const [section, setSection] = useState<Section>(sectionFromHash);
  const [editing, setEditing] = useState<ProxyProfile | null | undefined>();
  const [importText, setImportText] = useState("");
  const [includeSecrets, setIncludeSecrets] = useState(false);
  const [subscriptionName, setSubscriptionName] = useState("");
  const [subscriptionUrl, setSubscriptionUrl] = useState("");
  const [refreshInterval, setRefreshInterval] = useState(360);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const language = state?.settings.language ?? "en";
  const isZh = language === "zh";
  const t = useMemo(() => getTranslations(language), [language]);

  const refresh = async () => {
    const [nextState, nextStatus] = await Promise.all([
      sendRequest<AppState>({ type: "GET_STATE" }),
      sendRequest<ProxyStatus>({ type: "GET_STATUS" }),
    ]);
    setState(nextState);
    setStatus(nextStatus);
    document.documentElement.dataset.theme = nextState.settings.theme;
    document.documentElement.lang =
      nextState.settings.language === "zh" ? "zh-CN" : "en";
  };

  useEffect(() => {
    void refresh().catch((cause) =>
      setError(cause instanceof Error ? cause.message : "Failed to load."),
    );
  }, []);

  const run = async <T,>(
    action: () => Promise<T>,
    message?: string,
  ): Promise<T | undefined> => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await action();
      await refresh();
      if (message) setNotice(message);
      return result;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.error);
      await refresh().catch(() => undefined);
      return undefined;
    } finally {
      setBusy(false);
    }
  };

  if (!state || !status)
    return <main className="options-loading">ClashFlow</main>;

  const conflict =
    status.levelOfControl === "not_controllable" ||
    status.levelOfControl === "controlled_by_other_extensions";
  const proxyEnabled = state.connectionMode === "profile";
  const currentProfile = state.profiles.find(
    (profile) => profile.id === state.activeProfileId,
  );
  const manualProfiles = state.profiles.filter((profile) => !profile.origin);
  const title: Record<Section, string> = {
    overview: isZh ? "概览" : "Overview",
    subscriptions: isZh ? "订阅" : "Subscriptions",
    nodes: isZh ? "节点" : "Nodes",
    import: isZh ? "导入与备份" : "Import & backup",
    settings: t.settings,
  };

  const navigate = (next: Section) => {
    history.replaceState(null, "", `#${next}`);
    setSection(next);
  };

  const toggleProxy = async (enabled: boolean) => {
    if (enabled && state.lastProfileId) {
      const lastProfile = state.profiles.find(
        (profile) => profile.id === state.lastProfileId,
      );
      if (lastProfile) {
        try {
          await ensureProxyAuthPermission([lastProfile], language);
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : t.error);
          return;
        }
      }
    }
    await run(
      () => sendRequest({ type: "TOGGLE_PROXY", enabled }),
      enabled
        ? isZh
          ? "代理已开启"
          : "Proxy enabled"
        : isZh
          ? "代理已关闭"
          : "Proxy disabled",
    );
  };

  const activate = async (profileId: string) => {
    const profile = state.profiles.find(
      (candidate) => candidate.id === profileId,
    );
    if (profile) {
      try {
        await ensureProxyAuthPermission([profile], language);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t.error);
        return;
      }
    }
    await run(
      () => sendRequest({ type: "ACTIVATE_PROFILE", profileId }),
      t.switched,
    );
  };

  const addSubscription = async () => {
    let origin: string;
    try {
      origin = subscriptionOriginPattern(subscriptionUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.error);
      return;
    }
    const granted = await chrome.permissions.request({ origins: [origin] });
    if (!granted) {
      setError(
        isZh
          ? "需要允许访问该订阅域名，才能下载节点列表。"
          : "Access to the subscription domain is required.",
      );
      return;
    }
    const result = await run(
      () =>
        sendRequest({
          type: "ADD_SUBSCRIPTION",
          name: subscriptionName,
          url: subscriptionUrl,
          refreshIntervalMinutes: refreshInterval,
        }),
      isZh ? "订阅已添加" : "Subscription added",
    );
    if (result) {
      setSubscriptionName("");
      setSubscriptionUrl("");
    }
  };

  const saveProfile = async (profile: ProxyProfile) => {
    const result = await run(async () => {
      await ensureProxyAuthPermission([profile], language);
      return sendRequest({ type: "UPSERT_PROFILE", profile });
    }, t.saved);
    if (result) setEditing(undefined);
  };

  const deleteProfile = async (profile: ProxyProfile) => {
    if (!confirm(t.confirmDelete)) return;
    await run(
      () => sendRequest({ type: "DELETE_PROFILE", profileId: profile.id }),
      t.deleted,
    );
  };

  const importProfiles = async () => {
    const profiles = detectAndParseImport(importText);
    const result = await run(async () => {
      await ensureProxyAuthPermission(profiles, language);
      return sendRequest({ type: "IMPORT_PROFILES", profiles });
    }, `${profiles.length} ${t.imported}`);
    if (result) {
      setImportText("");
      navigate("nodes");
    }
  };

  const navItems: Array<[Section, string, string]> = [
    ["overview", "⌂", isZh ? "概览" : "Overview"],
    ["subscriptions", "↻", isZh ? "订阅" : "Subscriptions"],
    ["nodes", "◉", isZh ? "节点" : "Nodes"],
    ["import", "⇩", isZh ? "导入与备份" : "Import & backup"],
    ["settings", "⚙", t.settings],
  ];

  return (
    <div className="options-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <img src="/icons/icon-48.png" alt="" />
          <div>
            <strong>ClashFlow</strong>
            <span>{t.tagline}</span>
          </div>
        </div>
        <nav aria-label={isZh ? "主导航" : "Main navigation"}>
          {navItems.map(([id, icon, label]) => (
            <button
              key={id}
              className={section === id ? "active" : ""}
              onClick={() => navigate(id)}
            >
              <span aria-hidden="true">{icon}</span>
              {label}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span>{isZh ? "仅保存在本机" : "Stored locally"}</span>
          <a href="https://www.easytool.me/clashflow/" target="_blank">
            {t.support}
          </a>
          <small>v{chrome.runtime.getManifest().version}</small>
        </div>
      </aside>

      <main className="options-main">
        <header className="topbar">
          <div>
            <h1>{title[section]}</h1>
            <p>
              {isZh
                ? `${state.subscriptions.length} 个订阅 · ${state.profiles.length} 个可用节点`
                : `${state.subscriptions.length} subscriptions · ${state.profiles.length} available nodes`}
            </p>
          </div>
          <div className="master-control">
            <div>
              <strong>{isZh ? "系统代理" : "System proxy"}</strong>
              <span>
                {proxyEnabled
                  ? (currentProfile?.name ?? t.connected)
                  : isZh
                    ? "已关闭"
                    : "Off"}
              </span>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                aria-label={isZh ? "代理开关" : "Proxy switch"}
                checked={proxyEnabled}
                disabled={busy || conflict}
                onChange={(event) => void toggleProxy(event.target.checked)}
              />
              <span />
            </label>
          </div>
        </header>

        {error && <p className="message error-banner">{error}</p>}
        {notice && <p className="message success-banner">{notice}</p>}
        {conflict && <p className="message error-banner">{t.managedByOther}</p>}

        {section === "overview" && (
          <div className="dashboard-grid">
            <section className="panel connection-panel">
              <div className={`connection-state ${proxyEnabled ? "on" : ""}`}>
                <span className="state-dot" />
                <div>
                  <h2>
                    {proxyEnabled
                      ? isZh
                        ? "代理运行中"
                        : "Proxy is running"
                      : isZh
                        ? "代理已关闭"
                        : "Proxy is off"}
                  </h2>
                  <p>
                    {proxyEnabled
                      ? profileDescription(currentProfile!)
                      : isZh
                        ? "Chrome 当前跟随系统网络设置"
                        : "Chrome is using the system network settings"}
                  </p>
                </div>
              </div>
              <button
                className={proxyEnabled ? "danger-outline" : "primary"}
                disabled={
                  busy || conflict || (!proxyEnabled && !state.lastProfileId)
                }
                onClick={() => void toggleProxy(!proxyEnabled)}
              >
                {proxyEnabled
                  ? isZh
                    ? "关闭代理"
                    : "Turn off"
                  : isZh
                    ? "开启代理"
                    : "Turn on"}
              </button>
            </section>

            <section className="panel stats-panel">
              <div>
                <span>{isZh ? "订阅" : "Subscriptions"}</span>
                <strong>{state.subscriptions.length}</strong>
              </div>
              <div>
                <span>{isZh ? "可用节点" : "Available nodes"}</span>
                <strong>{state.profiles.length}</strong>
              </div>
              <div>
                <span>{isZh ? "未兼容节点" : "Unsupported nodes"}</span>
                <strong>
                  {state.subscriptions.reduce(
                    (total, item) => total + item.ignoredCount,
                    0,
                  )}
                </strong>
              </div>
            </section>

            <section className="panel recent-panel">
              <div className="section-heading">
                <div>
                  <h2>{isZh ? "快速选择节点" : "Quick node selection"}</h2>
                  <p>
                    {isZh
                      ? "选择节点后会立即开启代理"
                      : "Selecting a node turns the proxy on"}
                  </p>
                </div>
                <button
                  className="text-button"
                  onClick={() => navigate("nodes")}
                >
                  {isZh ? "全部节点" : "All nodes"} →
                </button>
              </div>
              <NodeList
                profiles={state.profiles.slice(0, 8)}
                activeId={state.activeProfileId}
                busy={busy || conflict}
                isZh={isZh}
                onActivate={activate}
              />
              {!state.profiles.length && (
                <button
                  className="empty-row"
                  onClick={() => navigate("subscriptions")}
                >
                  {isZh
                    ? "添加订阅 URL 获取节点"
                    : "Add a subscription URL to get nodes"}
                </button>
              )}
            </section>

            <section className="panel notice-panel">
              <strong>{isZh ? "浏览器版支持范围" : "Browser support"}</strong>
              <p>{t.limitationBody}</p>
            </section>
          </div>
        )}

        {section === "subscriptions" && (
          <div className="content-stack">
            <section className="panel add-subscription">
              <div className="section-heading">
                <div>
                  <h2>{isZh ? "添加订阅" : "Add subscription"}</h2>
                  <p>
                    {isZh
                      ? "支持 Clash YAML、Base64 节点列表和普通代理列表"
                      : "Clash YAML, Base64 node lists and proxy lists"}
                  </p>
                </div>
              </div>
              <div className="subscription-form">
                <label>
                  <span>{isZh ? "名称" : "Name"}</span>
                  <input
                    value={subscriptionName}
                    onChange={(event) =>
                      setSubscriptionName(event.target.value)
                    }
                    placeholder={isZh ? "我的机场" : "My provider"}
                  />
                </label>
                <label className="url-field">
                  <span>{isZh ? "订阅 URL" : "Subscription URL"}</span>
                  <input
                    type="url"
                    value={subscriptionUrl}
                    onChange={(event) => setSubscriptionUrl(event.target.value)}
                    placeholder="https://example.com/api/v1/client/subscribe?token=..."
                  />
                </label>
                <label>
                  <span>{isZh ? "自动更新" : "Auto refresh"}</span>
                  <select
                    value={refreshInterval}
                    onChange={(event) =>
                      setRefreshInterval(Number(event.target.value))
                    }
                  >
                    <option value={60}>{isZh ? "每小时" : "Every hour"}</option>
                    <option value={360}>
                      {isZh ? "每 6 小时" : "Every 6 hours"}
                    </option>
                    <option value={1440}>{isZh ? "每天" : "Daily"}</option>
                    <option value={0}>{isZh ? "仅手动" : "Manual only"}</option>
                  </select>
                </label>
                <button
                  className="primary"
                  disabled={busy || !subscriptionUrl.trim()}
                  onClick={() => void addSubscription()}
                >
                  {busy
                    ? isZh
                      ? "正在导入…"
                      : "Importing…"
                    : isZh
                      ? "添加"
                      : "Add"}
                </button>
              </div>
              <p className="form-note">
                {isZh
                  ? "添加时 Chrome 会询问是否允许访问该订阅域名。订阅 URL 可能包含账户令牌，只保存在本机。"
                  : "Chrome asks for access to that subscription domain. URLs may contain account tokens and are stored locally."}
              </p>
            </section>

            <section className="panel">
              <div className="section-heading">
                <div>
                  <h2>{isZh ? "订阅列表" : "Subscription list"}</h2>
                  <p>{state.subscriptions.length} / 20</p>
                </div>
                {!!state.subscriptions.length && (
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () =>
                          sendRequest({ type: "REFRESH_ALL_SUBSCRIPTIONS" }),
                        isZh ? "订阅刷新完成" : "Subscriptions refreshed",
                      )
                    }
                  >
                    ↻ {isZh ? "全部更新" : "Refresh all"}
                  </button>
                )}
              </div>
              <div className="subscription-list">
                {state.subscriptions.map((subscription) => (
                  <SubscriptionRow
                    key={subscription.id}
                    subscription={subscription}
                    isZh={isZh}
                    busy={busy}
                    onRefresh={() =>
                      void run(
                        () =>
                          sendRequest({
                            type: "REFRESH_SUBSCRIPTION",
                            subscriptionId: subscription.id,
                          }),
                        isZh ? "订阅已更新" : "Subscription refreshed",
                      )
                    }
                    onDelete={() => {
                      if (
                        confirm(
                          isZh
                            ? "删除这个订阅及其全部节点？"
                            : "Delete this subscription and all of its nodes?",
                        )
                      ) {
                        void run(
                          () =>
                            sendRequest({
                              type: "DELETE_SUBSCRIPTION",
                              subscriptionId: subscription.id,
                            }),
                          t.deleted,
                        );
                      }
                    }}
                  />
                ))}
                {!state.subscriptions.length && (
                  <div className="empty-block">
                    <strong>
                      {isZh ? "还没有订阅" : "No subscriptions yet"}
                    </strong>
                    <span>
                      {isZh
                        ? "把机场提供的订阅 URL 粘贴到上方即可"
                        : "Paste a provider subscription URL above"}
                    </span>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {section === "nodes" && (
          <section className="panel">
            <div className="section-heading">
              <div>
                <h2>
                  {state.profiles.length} {isZh ? "个节点" : "nodes"}
                </h2>
                <p>
                  {isZh
                    ? "订阅节点由订阅统一管理，手动节点可以编辑"
                    : "Subscription nodes are managed by their provider"}
                </p>
              </div>
              <button className="primary" onClick={() => setEditing(null)}>
                + {isZh ? "手动添加" : "Add manually"}
              </button>
            </div>
            <NodeList
              profiles={state.profiles}
              activeId={state.activeProfileId}
              busy={busy || conflict}
              isZh={isZh}
              onActivate={activate}
              onEdit={(profile) => setEditing(profile)}
              onDelete={deleteProfile}
            />
            {!state.profiles.length && (
              <div className="empty-block">
                <strong>{isZh ? "没有可用节点" : "No available nodes"}</strong>
                <button
                  className="text-button"
                  onClick={() => navigate("subscriptions")}
                >
                  {isZh ? "添加订阅" : "Add subscription"}
                </button>
              </div>
            )}
          </section>
        )}

        {section === "import" && (
          <div className="two-column">
            <section className="panel">
              <div className="section-heading">
                <div>
                  <h2>{t.importTitle}</h2>
                  <p>{t.importHelp}</p>
                </div>
              </div>
              <textarea
                className="import-area"
                value={importText}
                onChange={(event) => setImportText(event.target.value)}
                placeholder={t.importPlaceholder}
                rows={13}
              />
              <input
                hidden
                ref={fileRef}
                type="file"
                accept=".json,.yaml,.yml,.txt,application/json,text/yaml,text/plain"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file)
                    void readTextFile(file)
                      .then(setImportText)
                      .catch((cause) =>
                        setError(
                          cause instanceof Error ? cause.message : t.error,
                        ),
                      );
                }}
              />
              <div className="button-row">
                <button
                  className="secondary"
                  onClick={() => fileRef.current?.click()}
                >
                  {isZh ? "选择文件" : "Choose file"}
                </button>
                <button
                  className="primary"
                  disabled={busy || !importText.trim()}
                  onClick={() => void importProfiles()}
                >
                  {t.import}
                </button>
              </div>
            </section>
            <section className="panel">
              <div className="section-heading">
                <div>
                  <h2>{t.exportTitle}</h2>
                  <p>
                    {isZh
                      ? "导出手动档案和设置；订阅 URL 不会写入备份"
                      : "Exports manual profiles and settings; subscription URLs are excluded"}
                  </p>
                </div>
              </div>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={includeSecrets}
                  onChange={(event) => setIncludeSecrets(event.target.checked)}
                />
                <span>{t.includeSecrets}</span>
              </label>
              <button
                className="secondary"
                onClick={() => {
                  const backupState = { ...state, profiles: manualProfiles };
                  downloadTextFile(
                    `clashflow-backup-${new Date().toISOString().slice(0, 10)}.json`,
                    JSON.stringify(
                      createBackup(backupState, includeSecrets),
                      null,
                      2,
                    ),
                  );
                }}
              >
                {t.export}
              </button>
            </section>
          </div>
        )}

        {section === "settings" && (
          <div className="content-stack">
            <section className="panel setting-row">
              <div>
                <h2>{t.language}</h2>
                <p>Language / 语言</p>
              </div>
              <select
                value={state.settings.language}
                onChange={(event) =>
                  void run(() =>
                    sendRequest({
                      type: "UPDATE_SETTINGS",
                      settings: { language: event.target.value as "en" | "zh" },
                    }),
                  )
                }
              >
                <option value="en">{t.english}</option>
                <option value="zh">{t.chinese}</option>
              </select>
            </section>
            <section className="panel setting-row">
              <div>
                <h2>{t.theme}</h2>
                <p>
                  {isZh
                    ? "跟随系统或手动选择"
                    : "Follow system or choose manually"}
                </p>
              </div>
              <select
                value={state.settings.theme}
                onChange={(event) =>
                  void run(() =>
                    sendRequest({
                      type: "UPDATE_SETTINGS",
                      settings: {
                        theme: event.target.value as AppSettings["theme"],
                      },
                    }),
                  )
                }
              >
                <option value="system">{t.followSystem}</option>
                <option value="light">{t.light}</option>
                <option value="dark">{t.dark}</option>
              </select>
            </section>
            <section className="panel danger-panel">
              <div>
                <h2>{t.dangerZone}</h2>
                <p>{t.clearConfirm}</p>
              </div>
              <button
                className="danger-outline"
                onClick={() => {
                  if (confirm(t.confirmClear)) {
                    void run(
                      () => sendRequest({ type: "CLEAR_ALL_DATA" }),
                      t.cleared,
                    );
                  }
                }}
              >
                {t.clearAll}
              </button>
            </section>
          </div>
        )}
      </main>

      {editing !== undefined && (
        <ProfileEditor
          profile={editing}
          language={language}
          onCancel={() => setEditing(undefined)}
          onSave={saveProfile}
        />
      )}

      {!state.privacyAccepted && (
        <div className="consent-overlay">
          <section className="consent-card">
            <img src="/icons/icon-128.png" alt="" />
            <h1>{t.privacyTitle}</h1>
            <p>{t.privacyBody}</p>
            <button
              className="primary"
              onClick={() =>
                void run(() => sendRequest({ type: "ACCEPT_PRIVACY" }))
              }
            >
              {t.agreeContinue}
            </button>
          </section>
        </div>
      )}
    </div>
  );
}

function NodeList({
  profiles,
  activeId,
  busy,
  isZh,
  onActivate,
  onEdit,
  onDelete,
}: {
  profiles: ProxyProfile[];
  activeId: string | null;
  busy: boolean;
  isZh: boolean;
  onActivate: (id: string) => Promise<void>;
  onEdit?: (profile: ProxyProfile) => void;
  onDelete?: (profile: ProxyProfile) => Promise<void>;
}) {
  return (
    <div className="node-list">
      {profiles.map((profile) => (
        <div
          className={`node-row ${activeId === profile.id ? "active" : ""}`}
          key={profile.id}
        >
          <span
            className="profile-color"
            style={{ background: profile.color }}
          />
          <div className="node-main">
            <strong>{profile.name}</strong>
            <span>{profileDescription(profile)}</span>
          </div>
          <span className="node-source">
            {profile.origin
              ? isZh
                ? "订阅"
                : "Subscription"
              : isZh
                ? "手动"
                : "Manual"}
          </span>
          <div className="row-actions">
            <button
              className={
                activeId === profile.id ? "active-button" : "secondary"
              }
              disabled={busy}
              onClick={() => void onActivate(profile.id)}
            >
              {activeId === profile.id
                ? isZh
                  ? "使用中"
                  : "Active"
                : isZh
                  ? "连接"
                  : "Connect"}
            </button>
            {!profile.origin && onEdit && (
              <button className="text-button" onClick={() => onEdit(profile)}>
                {isZh ? "编辑" : "Edit"}
              </button>
            )}
            {!profile.origin && onDelete && (
              <button
                className="text-button danger-text"
                onClick={() => void onDelete(profile)}
              >
                {isZh ? "删除" : "Delete"}
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function SubscriptionRow({
  subscription,
  isZh,
  busy,
  onRefresh,
  onDelete,
}: {
  subscription: ProxySubscription;
  isZh: boolean;
  busy: boolean;
  onRefresh: () => void;
  onDelete: () => void;
}) {
  let host = subscription.url;
  try {
    host = new URL(subscription.url).host;
  } catch {
    // Keep the saved value visible when malformed legacy data is encountered.
  }
  return (
    <div className="subscription-row">
      <div className="subscription-icon">S</div>
      <div className="subscription-main">
        <strong>{subscription.name}</strong>
        <span>{host}</span>
        <small className={subscription.lastError ? "error-text" : ""}>
          {subscription.lastError ??
            `${formatTime(subscription.lastUpdatedAt, isZh ? "zh" : "en")} · ${subscription.compatibleCount} ${
              isZh ? "个可用" : "compatible"
            }${subscription.ignoredCount ? ` · ${subscription.ignoredCount} ${isZh ? "个未兼容" : "unsupported"}` : ""}`}
        </small>
      </div>
      <div className="row-actions">
        <button className="secondary" disabled={busy} onClick={onRefresh}>
          ↻ {isZh ? "更新" : "Refresh"}
        </button>
        <button
          className="text-button danger-text"
          disabled={busy}
          onClick={onDelete}
        >
          {isZh ? "删除" : "Delete"}
        </button>
      </div>
    </div>
  );
}
