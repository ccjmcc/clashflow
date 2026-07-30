import { useEffect, useMemo, useState } from "react";
import { DEFAULT_BYPASS_LIST, PROFILE_COLORS } from "../../src/constants";
import { getTranslations } from "../../src/i18n";
import type {
  Language,
  PacProfile,
  ProxyProfile,
  ProxyScheme,
} from "../../src/types";
import { createId, normalizeProfile } from "../../src/validation";

interface Props {
  language: Language;
  profile: ProxyProfile | null;
  onCancel: () => void;
  onSave: (profile: ProxyProfile) => Promise<void>;
}

interface Draft {
  id: string;
  kind: "fixed" | "smart" | "pac";
  name: string;
  color: string;
  scheme: ProxyScheme;
  host: string;
  port: string;
  username: string;
  password: string;
  bypassList: string;
  proxyDomains: string;
  directDomains: string;
  defaultRoute: "proxy" | "direct";
  pacSource: "script" | "url";
  pacScript: string;
  pacUrl: string;
  mandatory: boolean;
  createdAt: number;
}

const toDraft = (profile: ProxyProfile | null): Draft => {
  if (!profile) {
    return {
      id: createId(),
      kind: "fixed",
      name: "",
      color: PROFILE_COLORS[0]!,
      scheme: "socks5",
      host: "",
      port: "1080",
      username: "",
      password: "",
      bypassList: DEFAULT_BYPASS_LIST.join("\n"),
      proxyDomains: "",
      directDomains: "",
      defaultRoute: "proxy",
      pacSource: "script",
      pacScript: 'function FindProxyForURL(url, host) {\n  return "DIRECT";\n}',
      pacUrl: "",
      mandatory: true,
      createdAt: Date.now(),
    };
  }
  const base = {
    id: profile.id,
    kind: profile.kind,
    name: profile.name,
    color: profile.color,
    bypassList: profile.bypassList.join("\n"),
    createdAt: profile.createdAt,
  };
  if (profile.kind === "pac") {
    return {
      ...base,
      kind: "pac",
      scheme: "socks5",
      host: "",
      port: "1080",
      username: "",
      password: "",
      proxyDomains: "",
      directDomains: "",
      defaultRoute: "proxy",
      pacSource: profile.source,
      pacScript: profile.script ?? "",
      pacUrl: profile.url ?? "",
      mandatory: profile.mandatory,
    };
  }
  return {
    ...base,
    kind: profile.kind,
    scheme: profile.endpoint.scheme,
    host: profile.endpoint.host,
    port: String(profile.endpoint.port),
    username: profile.endpoint.username ?? "",
    password: profile.endpoint.password ?? "",
    proxyDomains:
      profile.kind === "smart" ? profile.proxyDomains.join("\n") : "",
    directDomains:
      profile.kind === "smart" ? profile.directDomains.join("\n") : "",
    defaultRoute: profile.kind === "smart" ? profile.defaultRoute : "proxy",
    pacSource: "script",
    pacScript: "",
    pacUrl: "",
    mandatory: true,
  };
};

const splitLines = (value: string): string[] =>
  value
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);

export function ProfileEditor({ language, profile, onCancel, onSave }: Props) {
  const [draft, setDraft] = useState(() => toDraft(profile));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const t = useMemo(() => getTranslations(language), [language]);

  useEffect(() => setDraft(toDraft(profile)), [profile]);

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      const common = {
        id: draft.id,
        name: draft.name,
        color: draft.color,
        bypassList: splitLines(draft.bypassList),
        createdAt: draft.createdAt,
        updatedAt: Date.now(),
      };
      let candidate: ProxyProfile;
      if (draft.kind === "pac") {
        const pac: PacProfile = {
          ...common,
          kind: "pac",
          source: draft.pacSource,
          mandatory: draft.mandatory,
          ...(draft.pacSource === "url"
            ? { url: draft.pacUrl }
            : { script: draft.pacScript }),
        };
        candidate = pac;
      } else {
        const endpoint = {
          scheme: draft.scheme,
          host: draft.host,
          port: Number(draft.port),
          ...(draft.username ? { username: draft.username } : {}),
          ...(draft.password ? { password: draft.password } : {}),
        };
        candidate =
          draft.kind === "smart"
            ? {
                ...common,
                kind: "smart",
                endpoint,
                proxyDomains: splitLines(draft.proxyDomains),
                directDomains: splitLines(draft.directDomains),
                defaultRoute: draft.defaultRoute,
              }
            : { ...common, kind: "fixed", endpoint };
      }
      await onSave(normalizeProfile(candidate));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal-card" role="dialog" aria-modal="true">
        <header>
          <div>
            <span className="eyebrow">{t.profiles}</span>
            <h2>{profile ? t.editProfile : t.newProfile}</h2>
          </div>
          <button
            className="icon-button"
            aria-label={t.cancel}
            onClick={onCancel}
          >
            ×
          </button>
        </header>

        <div className="form-grid">
          <label className="field field-wide">
            <span>{t.profileName}</span>
            <input
              autoFocus
              value={draft.name}
              maxLength={80}
              onChange={(event) => update("name", event.target.value)}
              placeholder={
                language === "zh" ? "例如：办公代理" : "e.g. Office proxy"
              }
            />
          </label>

          <label className="field field-wide">
            <span>{t.profileType}</span>
            <div className="segmented">
              {(
                [
                  ["fixed", t.fixedProxy],
                  ["smart", t.smartRouting],
                  ["pac", t.pacProfile],
                ] as const
              ).map(([kind, label]) => (
                <button
                  type="button"
                  key={kind}
                  className={draft.kind === kind ? "selected" : ""}
                  onClick={() => update("kind", kind)}
                >
                  {label}
                </button>
              ))}
            </div>
          </label>

          {draft.kind !== "pac" ? (
            <>
              <label className="field">
                <span>{t.protocol}</span>
                <select
                  value={draft.scheme}
                  onChange={(event) =>
                    update("scheme", event.target.value as ProxyScheme)
                  }
                >
                  <option value="http">HTTP</option>
                  <option value="https">HTTPS</option>
                  <option value="socks4">SOCKS4</option>
                  <option value="socks5">SOCKS5</option>
                </select>
              </label>
              <label className="field field-span-2">
                <span>{t.host}</span>
                <input
                  value={draft.host}
                  onChange={(event) => update("host", event.target.value)}
                  placeholder="127.0.0.1"
                />
              </label>
              <label className="field">
                <span>{t.port}</span>
                <input
                  inputMode="numeric"
                  value={draft.port}
                  onChange={(event) => update("port", event.target.value)}
                  placeholder="1080"
                />
              </label>
              <label className="field field-span-2">
                <span>{t.username}</span>
                <input
                  autoComplete="off"
                  value={draft.username}
                  onChange={(event) => update("username", event.target.value)}
                />
              </label>
              <label className="field field-span-2">
                <span>{t.password}</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={draft.password}
                  onChange={(event) => update("password", event.target.value)}
                />
              </label>
            </>
          ) : (
            <>
              <label className="field field-wide">
                <span>{t.pacSource}</span>
                <div className="segmented">
                  <button
                    type="button"
                    className={draft.pacSource === "script" ? "selected" : ""}
                    onClick={() => update("pacSource", "script")}
                  >
                    {t.pacScript}
                  </button>
                  <button
                    type="button"
                    className={draft.pacSource === "url" ? "selected" : ""}
                    onClick={() => update("pacSource", "url")}
                  >
                    {t.pacUrl}
                  </button>
                </div>
              </label>
              {draft.pacSource === "url" ? (
                <label className="field field-wide">
                  <span>{t.pacUrl}</span>
                  <input
                    value={draft.pacUrl}
                    onChange={(event) => update("pacUrl", event.target.value)}
                    placeholder="https://example.com/proxy.pac"
                  />
                </label>
              ) : (
                <label className="field field-wide">
                  <span>{t.pacScript}</span>
                  <textarea
                    className="code-input"
                    value={draft.pacScript}
                    onChange={(event) =>
                      update("pacScript", event.target.value)
                    }
                    rows={10}
                  />
                </label>
              )}
              <label className="check-row field-wide">
                <input
                  type="checkbox"
                  checked={draft.mandatory}
                  onChange={(event) =>
                    update("mandatory", event.target.checked)
                  }
                />
                <span>{t.mandatoryPac}</span>
              </label>
            </>
          )}

          {draft.kind === "smart" && (
            <>
              <label className="field field-span-2">
                <span>{t.proxyDomains}</span>
                <textarea
                  value={draft.proxyDomains}
                  onChange={(event) =>
                    update("proxyDomains", event.target.value)
                  }
                  rows={6}
                  placeholder={"example.com\n*.example.net"}
                />
              </label>
              <label className="field field-span-2">
                <span>{t.directDomains}</span>
                <textarea
                  value={draft.directDomains}
                  onChange={(event) =>
                    update("directDomains", event.target.value)
                  }
                  rows={6}
                  placeholder={"localhost\ncompany.internal"}
                />
              </label>
              <label className="field field-wide">
                <span>{t.defaultRoute}</span>
                <select
                  value={draft.defaultRoute}
                  onChange={(event) =>
                    update(
                      "defaultRoute",
                      event.target.value as "proxy" | "direct",
                    )
                  }
                >
                  <option value="proxy">{t.useProxy}</option>
                  <option value="direct">{t.useDirect}</option>
                </select>
              </label>
            </>
          )}

          {draft.kind !== "pac" && (
            <label className="field field-wide">
              <span>{t.bypassList}</span>
              <textarea
                value={draft.bypassList}
                onChange={(event) => update("bypassList", event.target.value)}
                rows={4}
              />
              <small>{t.bypassHelp}</small>
            </label>
          )}
        </div>

        {error && <p className="error-banner">{error}</p>}
        <footer className="modal-actions">
          <button className="secondary" onClick={onCancel}>
            {t.cancel}
          </button>
          <button
            className="primary"
            disabled={busy}
            onClick={() => void submit()}
          >
            {t.save}
          </button>
        </footer>
      </section>
    </div>
  );
}
