import { useEffect, useMemo, useState } from "react";
import { openDashboard, sendRequest } from "../../src/api";
import { ensureProxyAuthPermission } from "../../src/auth-permission";
import { getTranslations } from "../../src/i18n";
import type { AppState, ProxyStatus } from "../../src/types";

export function PopupApp() {
  const [state, setState] = useState<AppState | null>(null);
  const [status, setStatus] = useState<ProxyStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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
  };

  useEffect(() => {
    void refresh().catch((cause) =>
      setError(
        cause instanceof Error ? cause.message : "Failed to load ClashFlow.",
      ),
    );
  }, []);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await action();
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.error);
    } finally {
      setBusy(false);
    }
  };

  const activateProfile = async (profileId: string) => {
    const profile = state?.profiles.find(
      (candidate) => candidate.id === profileId,
    );
    if (profile && state) {
      await ensureProxyAuthPermission([profile], state.settings.language);
    }
    return sendRequest({ type: "ACTIVATE_PROFILE", profileId });
  };

  const toggleProxy = async (enabled: boolean) => {
    if (enabled && state?.lastProfileId) {
      const profile = state.profiles.find(
        (candidate) => candidate.id === state.lastProfileId,
      );
      if (profile) {
        await ensureProxyAuthPermission([profile], state.settings.language);
      }
    }
    return sendRequest({ type: "TOGGLE_PROXY", enabled });
  };

  if (!state || !status) {
    return <main className="popup loading">ClashFlow</main>;
  }

  if (!state.privacyAccepted) {
    return (
      <main className="popup">
        <header className="brand">
          <img src="/icons/icon-48.png" alt="" />
          <div>
            <strong>{t.appName}</strong>
            <span>{t.tagline}</span>
          </div>
        </header>
        <section className="popup-consent">
          <span className="consent-icon">◆</span>
          <h1>{t.privacyTitle}</h1>
          <p>{t.privacyBody}</p>
          <button className="primary wide" onClick={() => void openDashboard()}>
            {t.agreeContinue}
          </button>
        </section>
      </main>
    );
  }

  const conflict =
    status.levelOfControl === "not_controllable" ||
    status.levelOfControl === "controlled_by_other_extensions";

  return (
    <main className="popup">
      <header className="brand popup-header">
        <img src="/icons/icon-48.png" alt="" />
        <div>
          <strong>{t.appName}</strong>
          <span>{t.tagline}</span>
        </div>
        <button
          className="icon-button"
          aria-label={t.openDashboard}
          title={t.openDashboard}
          onClick={() => void openDashboard()}
        >
          ⚙
        </button>
      </header>

      <section
        className={`status-hero ${state.connectionMode === "profile" ? "online" : ""}`}
      >
        <div className="status-dot" />
        <div>
          <span>{t.connection}</span>
          <strong>
            {conflict
              ? t.controlledElsewhere
              : state.connectionMode === "profile"
                ? t.connected
                : state.connectionMode === "direct"
                  ? t.direct
                  : t.disconnected}
          </strong>
        </div>
        {state.connectionMode === "profile" && (
          <span className="active-chip">{status.activeProfileName}</span>
        )}
        <label className="popup-switch">
          <input
            type="checkbox"
            aria-label={
              state.settings.language === "zh" ? "代理开关" : "Proxy switch"
            }
            checked={state.connectionMode === "profile"}
            disabled={busy || conflict}
            onChange={(event) =>
              void run(() => toggleProxy(event.target.checked))
            }
          />
          <span />
        </label>
      </section>

      {conflict && <p className="error-banner">{t.managedByOther}</p>}
      {error && <p className="error-banner">{error}</p>}

      <section className="popup-profiles">
        <div className="section-heading">
          <h2>{t.profiles}</h2>
          <span>
            {state.subscriptions.length}{" "}
            {state.settings.language === "zh" ? "个订阅" : "sources"} ·{" "}
            {state.profiles.length} {t.profileCount}
          </span>
        </div>
        {state.profiles.length ? (
          <div className="profile-quick-list">
            {state.profiles.slice(0, 6).map((profile) => (
              <button
                key={profile.id}
                disabled={busy || conflict}
                className={state.activeProfileId === profile.id ? "active" : ""}
                onClick={() => void run(() => activateProfile(profile.id))}
              >
                <span
                  className="profile-color"
                  style={{ background: profile.color }}
                />
                <span className="profile-name">
                  <strong>{profile.name}</strong>
                  <small>
                    {profile.kind === "pac"
                      ? "PAC"
                      : `${profile.endpoint.scheme.toUpperCase()} · ${profile.endpoint.host}:${profile.endpoint.port}`}
                  </small>
                </span>
                <span>{state.activeProfileId === profile.id ? "✓" : "›"}</span>
              </button>
            ))}
          </div>
        ) : (
          <button className="empty-state" onClick={() => void openDashboard()}>
            <strong>{t.noProfiles}</strong>
            <span>{t.addFirstProfile} →</span>
          </button>
        )}
      </section>

      <footer className="popup-footer">
        <span>{t.localOnly}</span>
        <button onClick={() => void openDashboard()}>{t.openDashboard}</button>
      </footer>
    </main>
  );
}
