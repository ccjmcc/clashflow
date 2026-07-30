import { useEffect, useMemo, useRef, useState } from "react";
import { sendRequest } from "../../src/api";
import { ensureProxyAuthPermission } from "../../src/auth-permission";
import { createBackup } from "../../src/backup";
import { downloadTextFile, readTextFile } from "../../src/download";
import { getTranslations } from "../../src/i18n";
import { detectAndParseImport } from "../../src/importers";
import type {
  AppSettings,
  AppState,
  ProxyProfile,
  ProxyStatus,
} from "../../src/types";
import { ProfileEditor } from "./ProfileEditor";

type Section = "overview" | "proxies" | "import" | "settings";

const initialSection = (): Section => {
  const hash = location.hash.slice(1);
  return hash === "proxies" || hash === "import" || hash === "settings"
    ? hash
    : "overview";
};

const profileDescription = (profile: ProxyProfile, pacScript: string) =>
  profile.kind === "pac"
    ? `PAC · ${profile.source === "url" ? profile.url : pacScript}`
    : `${profile.endpoint.scheme.toUpperCase()} · ${profile.endpoint.host}:${profile.endpoint.port}`;

export function OptionsApp() {
  const [state, setState] = useState<AppState | null>(null);
  const [status, setStatus] = useState<ProxyStatus | null>(null);
  const [section, setSection] = useState<Section>(initialSection);
  const [editing, setEditing] = useState<ProxyProfile | null | undefined>();
  const [importText, setImportText] = useState("");
  const [includeSecrets, setIncludeSecrets] = useState(false);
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
  const enabled = state.connectionMode === "profile";
  const activeProfile = state.profiles.find(
    (profile) => profile.id === state.activeProfileId,
  );

  const navigate = (next: Section) => {
    history.replaceState(null, "", `#${next}`);
    setSection(next);
  };

  const activate = async (profile: ProxyProfile) => {
    try {
      await ensureProxyAuthPermission([profile], language);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.error);
      return;
    }
    await run(
      () => sendRequest({ type: "ACTIVATE_PROFILE", profileId: profile.id }),
      t.switched,
    );
  };

  const toggle = async (nextEnabled: boolean) => {
    if (nextEnabled && state.lastProfileId) {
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
      () => sendRequest({ type: "TOGGLE_PROXY", enabled: nextEnabled }),
      nextEnabled
        ? isZh
          ? "代理已开启"
          : "Proxy enabled"
        : isZh
          ? "代理已关闭"
          : "Proxy disabled",
    );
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
    let profiles: ProxyProfile[];
    try {
      profiles = detectAndParseImport(importText);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.error);
      return;
    }
    const result = await run(async () => {
      await ensureProxyAuthPermission(profiles, language);
      return sendRequest({ type: "IMPORT_PROFILES", profiles });
    }, `${profiles.length} ${t.imported}`);
    if (result) {
      setImportText("");
      navigate("proxies");
    }
  };

  const sectionTitle: Record<Section, string> = {
    overview: isZh ? "概览" : "Overview",
    proxies: isZh ? "代理" : "Proxies",
    import: isZh ? "导入与备份" : "Import & backup",
    settings: t.settings,
  };

  const navItems: Array<[Section, string, string]> = [
    ["overview", "⌂", isZh ? "概览" : "Overview"],
    ["proxies", "◉", isZh ? "代理" : "Proxies"],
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
            <span>{isZh ? "Chrome 代理开关" : "Chrome proxy switcher"}</span>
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
          <span>
            {isZh ? "配置仅保存在本机" : "Settings stay on this device"}
          </span>
          <a href="https://www.easytool.me/clashflow/" target="_blank">
            {t.support}
          </a>
          <small>v{chrome.runtime.getManifest().version}</small>
        </div>
      </aside>

      <main className="options-main">
        <header className="topbar">
          <div>
            <h1>{sectionTitle[section]}</h1>
            <p>
              {state.profiles.length} {isZh ? "个已保存代理" : "saved proxies"}
            </p>
          </div>
          <div className="master-control">
            <div>
              <strong>{isZh ? "代理" : "Proxy"}</strong>
              <span>
                {enabled
                  ? (activeProfile?.name ?? t.connected)
                  : isZh
                    ? "已关闭"
                    : "Off"}
              </span>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                aria-label={isZh ? "代理开关" : "Proxy switch"}
                checked={enabled}
                disabled={busy || conflict}
                onChange={(event) => void toggle(event.target.checked)}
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
              <div className={`connection-state ${enabled ? "on" : ""}`}>
                <span className="state-dot" />
                <div>
                  <h2>
                    {enabled
                      ? isZh
                        ? "代理运行中"
                        : "Proxy is running"
                      : isZh
                        ? "代理已关闭"
                        : "Proxy is off"}
                  </h2>
                  <p>
                    {activeProfile
                      ? profileDescription(activeProfile, t.pacScript)
                      : isZh
                        ? "Chrome 当前跟随系统网络设置"
                        : "Chrome is using system network settings"}
                  </p>
                </div>
              </div>
              <button
                className={enabled ? "danger-outline" : "primary"}
                disabled={
                  busy || conflict || (!enabled && !state.lastProfileId)
                }
                onClick={() => void toggle(!enabled)}
              >
                {enabled
                  ? isZh
                    ? "关闭代理"
                    : "Turn off"
                  : isZh
                    ? "开启代理"
                    : "Turn on"}
              </button>
            </section>

            <section className="panel quick-add">
              <strong>{isZh ? "添加代理" : "Add proxy"}</strong>
              <p>
                {isZh
                  ? "输入服务器地址和端口即可"
                  : "Enter a server address and port"}
              </p>
              <button className="primary" onClick={() => setEditing(null)}>
                + {isZh ? "新建代理" : "New proxy"}
              </button>
            </section>

            <section className="panel proxy-panel">
              <div className="section-heading">
                <div>
                  <h2>{isZh ? "选择代理" : "Choose a proxy"}</h2>
                  <p>
                    {isZh ? "点击连接后立即切换" : "Connect with one click"}
                  </p>
                </div>
                <button
                  className="text-button"
                  onClick={() => navigate("proxies")}
                >
                  {isZh ? "管理" : "Manage"} →
                </button>
              </div>
              <ProxyList
                profiles={state.profiles.slice(0, 8)}
                activeId={state.activeProfileId}
                busy={busy || conflict}
                isZh={isZh}
                pacScript={t.pacScript}
                onActivate={activate}
              />
              {!state.profiles.length && (
                <button className="empty-row" onClick={() => setEditing(null)}>
                  {isZh
                    ? "还没有代理，点击添加"
                    : "No proxies yet. Add one to get started."}
                </button>
              )}
            </section>

            <section className="panel support-note">
              <strong>{isZh ? "支持的协议" : "Supported protocols"}</strong>
              <span>HTTP · HTTPS · SOCKS4 · SOCKS5 · PAC</span>
              <p>
                {isZh
                  ? "这是 Chrome 原生代理开关，不运行 VMess、VLESS、Trojan 等 Clash 内核协议。"
                  : "This uses Chrome's native proxy settings and does not run VMess, VLESS, Trojan, or other native-core protocols."}
              </p>
            </section>
          </div>
        )}

        {section === "proxies" && (
          <section className="panel">
            <div className="section-heading">
              <div>
                <h2>
                  {state.profiles.length} {isZh ? "个代理" : "proxies"}
                </h2>
                <p>HTTP · HTTPS · SOCKS4 · SOCKS5 · PAC</p>
              </div>
              <button className="primary" onClick={() => setEditing(null)}>
                + {isZh ? "添加代理" : "Add proxy"}
              </button>
            </div>
            <ProxyList
              profiles={state.profiles}
              activeId={state.activeProfileId}
              busy={busy || conflict}
              isZh={isZh}
              pacScript={t.pacScript}
              onActivate={activate}
              onEdit={(profile) => setEditing(profile)}
              onDelete={deleteProfile}
            />
            {!state.profiles.length && (
              <div className="empty-block">
                <strong>{isZh ? "还没有代理" : "No proxies yet"}</strong>
                <button
                  className="text-button"
                  onClick={() => setEditing(null)}
                >
                  {isZh ? "添加第一个代理" : "Add your first proxy"}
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
                  <h2>{isZh ? "批量导入" : "Bulk import"}</h2>
                  <p>
                    {isZh
                      ? "粘贴 HTTP/SOCKS 地址、兼容的 Clash YAML 或 JSON 备份"
                      : "Paste HTTP/SOCKS addresses, compatible Clash YAML, or a JSON backup"}
                  </p>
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
                  if (file) {
                    void readTextFile(file)
                      .then(setImportText)
                      .catch((cause) =>
                        setError(
                          cause instanceof Error ? cause.message : t.error,
                        ),
                      );
                  }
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
                      ? "默认不会导出用户名和密码"
                      : "Usernames and passwords are excluded by default"}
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
                onClick={() =>
                  downloadTextFile(
                    `clashflow-backup-${new Date().toISOString().slice(0, 10)}.json`,
                    JSON.stringify(
                      createBackup(state, includeSecrets),
                      null,
                      2,
                    ),
                  )
                }
              >
                {t.export}
              </button>
            </section>
          </div>
        )}

        {section === "settings" && (
          <div className="settings-stack">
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
                <option value="en">English</option>
                <option value="zh">简体中文</option>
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

function ProxyList({
  profiles,
  activeId,
  busy,
  isZh,
  pacScript,
  onActivate,
  onEdit,
  onDelete,
}: {
  profiles: ProxyProfile[];
  activeId: string | null;
  busy: boolean;
  isZh: boolean;
  pacScript: string;
  onActivate: (profile: ProxyProfile) => Promise<void>;
  onEdit?: (profile: ProxyProfile) => void;
  onDelete?: (profile: ProxyProfile) => Promise<void>;
}) {
  return (
    <div className="proxy-list">
      {profiles.map((profile) => (
        <div
          className={`proxy-row ${activeId === profile.id ? "active" : ""}`}
          key={profile.id}
        >
          <span
            className="profile-color"
            style={{ background: profile.color }}
          />
          <div className="proxy-main">
            <strong>{profile.name}</strong>
            <span>{profileDescription(profile, pacScript)}</span>
          </div>
          <div className="row-actions">
            <button
              className={
                activeId === profile.id ? "active-button" : "secondary"
              }
              disabled={busy}
              onClick={() => void onActivate(profile)}
            >
              {activeId === profile.id
                ? isZh
                  ? "使用中"
                  : "Active"
                : isZh
                  ? "连接"
                  : "Connect"}
            </button>
            {onEdit && (
              <button className="text-button" onClick={() => onEdit(profile)}>
                {isZh ? "编辑" : "Edit"}
              </button>
            )}
            {onDelete && (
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
