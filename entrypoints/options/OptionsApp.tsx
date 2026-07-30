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

type Section = "dashboard" | "profiles" | "import" | "settings";

const initialSection = (): Section => {
  const hash = location.hash.slice(1);
  return hash === "profiles" || hash === "import" || hash === "settings"
    ? hash
    : "dashboard";
};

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
  const t = useMemo(
    () => getTranslations(state?.settings.language ?? "en"),
    [state?.settings.language],
  );

  const refresh = async () => {
    const [nextState, nextStatus] = await Promise.all([
      sendRequest<AppState>({ type: "GET_STATE" }),
      sendRequest<ProxyStatus>({ type: "GET_STATUS" }),
    ]);
    setState(nextState);
    setStatus(nextStatus);
    const theme = nextState.settings.theme;
    document.documentElement.dataset.theme = theme;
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
    successMessage?: string,
  ): Promise<T | undefined> => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await action();
      await refresh();
      if (successMessage) setNotice(successMessage);
      return result;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.error);
      return undefined;
    } finally {
      setBusy(false);
    }
  };

  const updateSettings = async (settings: Partial<AppSettings>) => {
    await run(
      () => sendRequest({ type: "UPDATE_SETTINGS", settings }),
      t.saved,
    );
  };

  if (!state || !status) {
    return <main className="options-loading">ClashFlow</main>;
  }

  const conflict =
    status.levelOfControl === "not_controllable" ||
    status.levelOfControl === "controlled_by_other_extensions";

  const navItems: Array<[Section, string, string]> = [
    ["dashboard", "◈", t.dashboard],
    ["profiles", "▦", t.profiles],
    ["import", "⇄", t.importExport],
    ["settings", "⚙", t.settings],
  ];

  const activate = async (profileId: string) => {
    await run(
      () => sendRequest({ type: "ACTIVATE_PROFILE", profileId }),
      t.switched,
    );
  };

  const saveProfile = async (profile: ProxyProfile) => {
    const result = await run(async () => {
      await ensureProxyAuthPermission([profile], state.settings.language);
      return sendRequest({ type: "UPSERT_PROFILE", profile });
    }, t.saved);
    if (result) setEditing(undefined);
  };

  const deleteProfile = async (profile: ProxyProfile) => {
    if (!window.confirm(t.confirmDelete)) return;
    await run(
      () =>
        sendRequest({
          type: "DELETE_PROFILE",
          profileId: profile.id,
        }),
      t.deleted,
    );
  };

  const importProfiles = async (text: string) => {
    const profiles = detectAndParseImport(text);
    const result = await run(async () => {
      await ensureProxyAuthPermission(profiles, state.settings.language);
      return sendRequest({ type: "IMPORT_PROFILES", profiles });
    }, `${profiles.length} ${t.imported}`);
    if (result) {
      setImportText("");
      setSection("profiles");
    }
  };

  const exportBackup = () => {
    const backup = createBackup(state, includeSecrets);
    downloadTextFile(
      `clashflow-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(backup, null, 2),
    );
  };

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
        <nav>
          {navItems.map(([id, icon, label]) => (
            <button
              key={id}
              className={section === id ? "active" : ""}
              onClick={() => {
                history.replaceState(null, "", `#${id}`);
                setSection(id);
              }}
            >
              <span>{icon}</span>
              {label}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="privacy-pill">● {t.localOnly}</span>
          <a href="https://www.easytool.me/clashflow/" target="_blank">
            {t.support}
          </a>
          <a href="https://www.easytool.me/clashflow/privacy/" target="_blank">
            {t.privacyPolicy}
          </a>
          <small>v{chrome.runtime.getManifest().version}</small>
        </div>
      </aside>

      <main className="options-main">
        <header className="topbar">
          <div>
            <span className="eyebrow">CLASHFLOW</span>
            <h1>
              {section === "dashboard"
                ? t.dashboard
                : section === "profiles"
                  ? t.profiles
                  : section === "import"
                    ? t.importExport
                    : t.settings}
            </h1>
          </div>
          <div
            className={`connection-pill ${state.connectionMode === "profile" ? "online" : ""}`}
          >
            <span />
            {state.connectionMode === "profile"
              ? `${t.connected} · ${status.activeProfileName}`
              : state.connectionMode === "direct"
                ? t.direct
                : t.disconnected}
          </div>
        </header>

        {error && <p className="error-banner global-message">{error}</p>}
        {notice && <p className="success-banner global-message">{notice}</p>}
        {conflict && <p className="error-banner">{t.managedByOther}</p>}

        {section === "dashboard" && (
          <div className="dashboard-grid">
            <section className="hero-card">
              <div>
                <span className="eyebrow">{t.connection}</span>
                <h2>
                  {state.connectionMode === "profile"
                    ? t.connected
                    : state.connectionMode === "direct"
                      ? t.direct
                      : t.system}
                </h2>
                <p>
                  {state.connectionMode === "profile"
                    ? status.activeProfileName
                    : state.connectionMode === "direct"
                      ? t.directDescription
                      : t.systemDescription}
                </p>
              </div>
              <div className="orb">
                <span>{state.connectionMode === "profile" ? "ON" : "OFF"}</span>
              </div>
            </section>

            <section className="panel mode-panel">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">{t.chromeControl}</span>
                  <h2>{t.switchTo}</h2>
                </div>
              </div>
              <div className="mode-grid">
                <button
                  className={
                    state.connectionMode === "system" ? "selected" : ""
                  }
                  disabled={busy || conflict}
                  onClick={() =>
                    void run(
                      () => sendRequest({ type: "SET_SYSTEM" }),
                      t.switched,
                    )
                  }
                >
                  <span className="mode-icon">◌</span>
                  <strong>{t.system}</strong>
                  <small>{t.systemDescription}</small>
                </button>
                <button
                  className={
                    state.connectionMode === "direct" ? "selected" : ""
                  }
                  disabled={busy || conflict}
                  onClick={() =>
                    void run(
                      () => sendRequest({ type: "SET_DIRECT" }),
                      t.switched,
                    )
                  }
                >
                  <span className="mode-icon">→</span>
                  <strong>{t.direct}</strong>
                  <small>{t.directDescription}</small>
                </button>
              </div>
            </section>

            <section className="panel dashboard-profiles">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">{t.profiles}</span>
                  <h2>{t.activeProfile}</h2>
                </div>
                <button
                  className="primary"
                  onClick={() => {
                    setSection("profiles");
                    setEditing(null);
                  }}
                >
                  + {t.newProfile}
                </button>
              </div>
              {state.profiles.length ? (
                <div className="profile-grid">
                  {state.profiles.slice(0, 4).map((profile) => (
                    <ProfileCard
                      key={profile.id}
                      profile={profile}
                      active={state.activeProfileId === profile.id}
                      disabled={busy || conflict}
                      language={state.settings.language}
                      onActivate={() => void activate(profile.id)}
                      onEdit={() => {
                        setSection("profiles");
                        setEditing(profile);
                      }}
                    />
                  ))}
                </div>
              ) : (
                <button
                  className="large-empty"
                  onClick={() => {
                    setSection("profiles");
                    setEditing(null);
                  }}
                >
                  <span>＋</span>
                  <strong>{t.addFirstProfile}</strong>
                  <small>HTTP · HTTPS · SOCKS4 · SOCKS5 · PAC</small>
                </button>
              )}
            </section>

            <section className="panel info-panel">
              <div>
                <span className="info-icon">◇</span>
                <div>
                  <h3>{t.limitationTitle}</h3>
                  <p>{t.limitationBody}</p>
                </div>
              </div>
            </section>
          </div>
        )}

        {section === "profiles" && (
          <section className="panel">
            <div className="section-heading">
              <div>
                <span className="eyebrow">{t.profiles}</span>
                <h2>
                  {state.profiles.length} {t.profileCount}
                </h2>
              </div>
              <button className="primary" onClick={() => setEditing(null)}>
                + {t.newProfile}
              </button>
            </div>
            {state.profiles.length ? (
              <div className="profile-table">
                {state.profiles.map((profile) => (
                  <div className="profile-row" key={profile.id}>
                    <span
                      className="profile-color large"
                      style={{ background: profile.color }}
                    />
                    <div className="profile-details">
                      <strong>{profile.name}</strong>
                      <span>
                        {profile.kind === "pac"
                          ? `PAC · ${profile.source === "url" ? profile.url : t.pacScript}`
                          : `${profile.endpoint.scheme.toUpperCase()} · ${profile.endpoint.host}:${profile.endpoint.port}`}
                      </span>
                    </div>
                    <span className="kind-badge">
                      {profile.kind === "fixed"
                        ? t.fixedProxy
                        : profile.kind === "smart"
                          ? t.smartRouting
                          : t.pacProfile}
                    </span>
                    <div className="row-actions">
                      <button
                        className={
                          state.activeProfileId === profile.id
                            ? "secondary active"
                            : "secondary"
                        }
                        disabled={busy || conflict}
                        onClick={() => void activate(profile.id)}
                      >
                        {state.activeProfileId === profile.id
                          ? `✓ ${t.current}`
                          : t.activate}
                      </button>
                      <button
                        className="ghost"
                        onClick={() => setEditing(profile)}
                      >
                        {t.edit}
                      </button>
                      <button
                        className="ghost danger"
                        onClick={() => void deleteProfile(profile)}
                      >
                        {t.delete}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <button className="large-empty" onClick={() => setEditing(null)}>
                <span>＋</span>
                <strong>{t.addFirstProfile}</strong>
              </button>
            )}
          </section>
        )}

        {section === "import" && (
          <div className="two-column">
            <section className="panel">
              <span className="eyebrow">{t.importTitle}</span>
              <h2>{t.importHelp}</h2>
              <textarea
                className="import-area"
                value={importText}
                onChange={(event) => setImportText(event.target.value)}
                placeholder={t.importPlaceholder}
                rows={16}
              />
              <input
                hidden
                ref={fileRef}
                type="file"
                accept=".json,.yaml,.yml,.txt,application/json,text/yaml,text/plain"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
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
                  {state.settings.language === "zh"
                    ? "选择文件"
                    : "Choose file"}
                </button>
                <button
                  className="primary"
                  disabled={!importText.trim() || busy}
                  onClick={() => void importProfiles(importText)}
                >
                  {t.import}
                </button>
              </div>
            </section>
            <section className="panel">
              <span className="eyebrow">{t.exportTitle}</span>
              <h2>
                {state.settings.language === "zh"
                  ? "保存可恢复的本地备份"
                  : "Save a restorable local backup"}
              </h2>
              <p className="muted">
                {state.settings.language === "zh"
                  ? "默认导出会删除用户名和密码。只有在你明确勾选时才会包含凭证。"
                  : "The default export removes usernames and passwords. Credentials are included only when you explicitly opt in."}
              </p>
              <label className="check-row export-check">
                <input
                  type="checkbox"
                  checked={includeSecrets}
                  onChange={(event) => setIncludeSecrets(event.target.checked)}
                />
                <span>{t.includeSecrets}</span>
              </label>
              <button className="primary" onClick={exportBackup}>
                {t.export}
              </button>
              <div className="privacy-note">
                <strong>{t.localOnly}</strong>
                <p>{t.authNotice}</p>
              </div>
            </section>
          </div>
        )}

        {section === "settings" && (
          <div className="settings-stack">
            <section className="panel settings-panel">
              <div>
                <span className="eyebrow">{t.language}</span>
                <h2>{t.language}</h2>
              </div>
              <select
                value={state.settings.language}
                onChange={(event) =>
                  void updateSettings({
                    language: event.target.value === "zh" ? "zh" : "en",
                  })
                }
              >
                <option value="en">{t.english}</option>
                <option value="zh">{t.chinese}</option>
              </select>
            </section>
            <section className="panel settings-panel">
              <div>
                <span className="eyebrow">{t.theme}</span>
                <h2>{t.theme}</h2>
              </div>
              <select
                value={state.settings.theme}
                onChange={(event) =>
                  void updateSettings({
                    theme: event.target.value as AppSettings["theme"],
                  })
                }
              >
                <option value="system">{t.followSystem}</option>
                <option value="light">{t.light}</option>
                <option value="dark">{t.dark}</option>
              </select>
            </section>
            <section className="panel disclosure-panel">
              <span className="eyebrow">{t.privacyPolicy}</span>
              <h2>{t.privacyTitle}</h2>
              <p>{t.privacyBody}</p>
              <p>{t.authNotice}</p>
              <div className="button-row">
                <a
                  className="secondary button-link"
                  href="https://www.easytool.me/clashflow/privacy/"
                  target="_blank"
                >
                  {t.privacyPolicy}
                </a>
                <a
                  className="secondary button-link"
                  href="https://www.easytool.me/clashflow/"
                  target="_blank"
                >
                  {t.support}
                </a>
              </div>
            </section>
            <section className="panel danger-panel">
              <div>
                <span className="eyebrow">{t.dangerZone}</span>
                <h2>{t.clearAll}</h2>
                <p>{t.clearConfirm}</p>
              </div>
              <button
                className="danger-button"
                onClick={() => {
                  if (!window.confirm(t.confirmClear)) return;
                  void run(
                    () => sendRequest({ type: "CLEAR_ALL_DATA" }),
                    t.cleared,
                  );
                }}
              >
                {t.clearAll}
              </button>
            </section>
          </div>
        )}
      </main>

      {!state.privacyAccepted && (
        <div className="consent-overlay">
          <section className="consent-card">
            <img src="/icons/icon-128.png" alt="" />
            <span className="eyebrow">LOCAL-FIRST PROXY CONTROL</span>
            <h1>{t.privacyTitle}</h1>
            <p>{t.privacyBody}</p>
            <div className="consent-details">
              <div>
                <span>01</span>
                <strong>{t.localOnly}</strong>
              </div>
              <div>
                <span>02</span>
                <strong>{t.authNotice}</strong>
              </div>
              <div>
                <span>03</span>
                <strong>{t.limitationBody}</strong>
              </div>
            </div>
            <button
              className="primary wide"
              disabled={busy}
              onClick={() =>
                void run(() => sendRequest({ type: "ACCEPT_PRIVACY" }), t.saved)
              }
            >
              {t.agreeContinue}
            </button>
            <small>{t.privacyConfirm}</small>
          </section>
        </div>
      )}

      {editing !== undefined && (
        <ProfileEditor
          language={state.settings.language}
          profile={editing}
          onCancel={() => setEditing(undefined)}
          onSave={saveProfile}
        />
      )}
    </div>
  );
}

function ProfileCard({
  profile,
  active,
  disabled,
  language,
  onActivate,
  onEdit,
}: {
  profile: ProxyProfile;
  active: boolean;
  disabled: boolean;
  language: "en" | "zh";
  onActivate: () => void;
  onEdit: () => void;
}) {
  const t = getTranslations(language);
  return (
    <article className={`profile-card ${active ? "active" : ""}`}>
      <div className="profile-card-top">
        <span
          className="profile-color large"
          style={{ background: profile.color }}
        />
        <span className="kind-badge">
          {profile.kind === "pac"
            ? "PAC"
            : profile.endpoint.scheme.toUpperCase()}
        </span>
      </div>
      <h3>{profile.name}</h3>
      <p>
        {profile.kind === "pac"
          ? profile.source === "url"
            ? profile.url
            : t.pacScript
          : `${profile.endpoint.host}:${profile.endpoint.port}`}
      </p>
      <div className="profile-card-actions">
        <button
          className={active ? "secondary active" : "primary"}
          disabled={disabled}
          onClick={onActivate}
        >
          {active ? `✓ ${t.current}` : t.activate}
        </button>
        <button className="ghost" onClick={onEdit}>
          {t.edit}
        </button>
      </div>
    </article>
  );
}
