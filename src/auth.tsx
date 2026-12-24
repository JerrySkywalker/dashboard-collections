import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'

export type AuthLoginMode = 'password' | 'code'

export interface OidcProviderDescriptor {
  enabled: boolean
  configured: boolean
  providerName: string
  issuer?: string | null
  clientId?: string | null
  hasClientSecret?: boolean
  redirectUri?: string | null
  scopes?: string[]
  allowedSubjects?: string[]
  allowedUsers?: string[]
  allowedRoles?: string[]
  readonlyRoles?: string[]
  status: 'enabled' | 'disabled_configured' | 'reserved_not_configured' | 'reserved_not_implemented' | string
  protocol?: string
  loginUrl?: string
  callbackUrl?: string
  breakGlassGuaranteed?: boolean
  trustedPublicOrigin?: string | null
}

export interface OidcConfigSavePayload {
  enabled: boolean
  providerName: string
  issuer: string
  clientId: string
  clientSecret?: string
  clearClientSecret?: boolean
  redirectUri?: string
  scopes: string[]
  allowedSubjects: string[]
  allowedUsers: string[]
  allowedRoles: string[]
  readonlyRoles: string[]
}

export interface AuthLoginLabels {
  title: string
  subtitle: string
  passwordTab: string
  codeTab: string
  usernameLabel: string
  usernamePlaceholder?: string
  passwordLabel: string
  codeLabel: string
  codePlaceholder?: string
  rememberMeLabel: string
  rememberMeHint?: string
  submitLabel: string
  submittingLabel: string
  noPasswordConfiguredHint?: string
  oidcHeading: string
  oidcReservedBadge: string
  oidcEnabledBadge?: string
  oidcActionLabel: string
  oidcReservedHint: string
  oidcEnabledHint?: string
  oidcCallbackLabel?: string
  oidcBreakGlassHint?: string
}

export interface AuthLoginCardProps {
  brand?: ReactNode
  themeStyle?: CSSProperties
  appearanceMode?: string
  passwordConfigured: boolean
  localCodeEnabled?: boolean
  defaultPersistentDays?: number
  oidc?: OidcProviderDescriptor | null
  oidcError?: string
  trustedOriginBadge?: string
  loading?: boolean
  error?: string
  labels: AuthLoginLabels
  onSubmitPassword: (payload: { username: string; password: string; rememberMe: boolean }) => Promise<void> | void
  onSubmitCode: (payload: { code: string; rememberMe: boolean }) => Promise<void> | void
  onStartOidc?: () => void
}

function splitListInput(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map(v => v.trim())
    .filter(Boolean)
}

export function AuthLoginCard({
  brand,
  themeStyle,
  appearanceMode,
  passwordConfigured,
  localCodeEnabled = true,
  oidc,
  oidcError,
  trustedOriginBadge,
  loading = false,
  error,
  labels,
  onSubmitPassword,
  onSubmitCode,
  onStartOidc,
}: AuthLoginCardProps) {
  const [mode, setMode] = useState<AuthLoginMode>(passwordConfigured ? 'password' : 'code')
  const [userPickedMode, setUserPickedMode] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [rememberMe, setRememberMe] = useState(true)

  useEffect(() => {
    if (!userPickedMode) {
      setMode(passwordConfigured ? 'password' : 'code')
    }
  }, [passwordConfigured, userPickedMode])

  const switchMode = (next: AuthLoginMode) => {
    setUserPickedMode(true)
    setMode(next)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (loading) return
    if (mode === 'password') {
      if (!username.trim() || !password) return
      await onSubmitPassword({ username: username.trim(), password, rememberMe })
      setPassword('')
    } else {
      if (!code.trim()) return
      await onSubmitCode({ code: code.trim(), rememberMe })
      setCode('')
    }
  }

  const showModeTabs = passwordConfigured && localCodeEnabled
  const oidcCanStart = Boolean(oidc?.enabled && (onStartOidc || oidc?.loginUrl))

  return (
    <div className="dc-auth-screen" style={themeStyle} data-appearance-mode={appearanceMode}>
      <main className="dc-auth-card" data-testid="auth-login-card">
        {(brand || trustedOriginBadge) && (
          <div className="dc-auth-oidc-head">
            {brand && <div className="dc-auth-brand">{brand}</div>}
            {trustedOriginBadge && (
              <span className="dc-auth-badge is-enabled" data-testid="auth-trusted-origin-badge">
                {trustedOriginBadge}
              </span>
            )}
          </div>
        )}
        <h1 className="dc-auth-title">{labels.title}</h1>
        <p className="dc-auth-subtitle">{labels.subtitle}</p>

        {oidcError && (
          <div className="dc-auth-alert dc-auth-alert-danger" role="alert" data-testid="oidc-login-error">
            {oidcError}
          </div>
        )}

        {oidc && oidcCanStart && (
          <section className="dc-auth-oidc dc-auth-oidc-top" data-testid="auth-oidc-active-panel">
            <div className="dc-auth-oidc-head">
              <span className="dc-auth-oidc-title">{labels.oidcHeading}</span>
              <span className="dc-auth-badge is-enabled">
                {labels.oidcEnabledBadge ?? oidc.providerName}
              </span>
            </div>
            {onStartOidc ? (
              <button
                type="button"
                className="dc-auth-oidc-btn dc-auth-oidc-btn-active"
                onClick={onStartOidc}
                disabled={loading}
                data-testid="auth-oidc-login-btn"
              >
                {labels.oidcActionLabel}
              </button>
            ) : (
              <a
                href={oidc.loginUrl}
                className="dc-auth-oidc-btn dc-auth-oidc-btn-active"
                data-testid="auth-oidc-login-btn"
              >
                {labels.oidcActionLabel}
              </a>
            )}
            {labels.oidcEnabledHint && <p className="dc-auth-oidc-hint">{labels.oidcEnabledHint}</p>}
          </section>
        )}

        {showModeTabs && (
          <div className="dc-auth-tabs" role="tablist" aria-label={labels.title}>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'password'}
              className={`dc-auth-tab${mode === 'password' ? ' active' : ''}`}
              onClick={() => switchMode('password')}
              data-testid="auth-tab-password"
            >
              {labels.passwordTab}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'code'}
              className={`dc-auth-tab${mode === 'code' ? ' active' : ''}`}
              onClick={() => switchMode('code')}
              data-testid="auth-tab-code"
            >
              {labels.codeTab}
            </button>
          </div>
        )}

        {!passwordConfigured && labels.noPasswordConfiguredHint && (
          <div className="dc-auth-note" data-testid="auth-bootstrap-note">
            {labels.noPasswordConfiguredHint}
          </div>
        )}

        {error && (
          <div className="dc-auth-alert dc-auth-alert-danger" role="alert" data-testid="login-error">
            {error}
          </div>
        )}

        <form onSubmit={e => void handleSubmit(e)} className="dc-auth-form">
          {mode === 'password' ? (
            <>
              <label className="dc-auth-field">
                <span>{labels.usernameLabel}</span>
                <input
                  type="text"
                  autoComplete="username"
                  placeholder={labels.usernamePlaceholder}
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  data-testid="login-username-input"
                />
              </label>
              <label className="dc-auth-field">
                <span>{labels.passwordLabel}</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  data-testid="login-password-input"
                />
              </label>
            </>
          ) : (
            <label className="dc-auth-field">
              <span>{labels.codeLabel}</span>
              <input
                type="password"
                autoComplete="one-time-code"
                placeholder={labels.codePlaceholder}
                value={code}
                onChange={e => setCode(e.target.value)}
                data-testid="login-code-input"
              />
            </label>
          )}

          <label className="dc-auth-remember">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={e => setRememberMe(e.target.checked)}
              data-testid="login-remember-checkbox"
            />
            <span>
              <strong>{labels.rememberMeLabel}</strong>
              {labels.rememberMeHint && <small>{labels.rememberMeHint}</small>}
            </span>
          </label>

          <button
            type="submit"
            className="dc-auth-submit"
            disabled={loading}
            data-testid="login-submit-btn"
          >
            {loading ? labels.submittingLabel : labels.submitLabel}
          </button>
        </form>

        {oidc && !oidcCanStart && (
          <section className="dc-auth-oidc" data-testid="auth-oidc-panel">
            <div className="dc-auth-oidc-head">
              <span className="dc-auth-oidc-title">{labels.oidcHeading}</span>
              <span className="dc-auth-badge is-reserved">{labels.oidcReservedBadge}</span>
            </div>
            <p className="dc-auth-oidc-hint">{labels.oidcReservedHint}</p>
            {oidc.callbackUrl && (
              <div className="dc-auth-oidc-meta">
                <span>{labels.oidcCallbackLabel ?? 'Callback'}:</span>{' '}
                <code>{oidc.callbackUrl}</code>
              </div>
            )}
            {oidc.breakGlassGuaranteed && labels.oidcBreakGlassHint && (
              <p className="dc-auth-oidc-meta">{labels.oidcBreakGlassHint}</p>
            )}
          </section>
        )}
      </main>
    </div>
  )
}

export interface AuthLocalUserSummary {
  username: string
  role: string
  updated_at: string
}

export interface AuthSecurityPanelLabels {
  passwordCardTitle: string
  passwordCardDesc: string
  configuredUsersLabel: string
  noUsersText: string
  usernameLabel: string
  currentPasswordLabel: string
  newPasswordLabel: string
  confirmPasswordLabel: string
  savePasswordBtn: string
  savingLabel: string
  passwordMismatchError: string
  passwordMinLenError: string
  passwordSavedSuccess: string
  oidcCardTitle: string
  oidcStatusLabel: string
  oidcReservedBadge: string
  oidcEnabledBadge?: string
  oidcProtocolLabel: string
  oidcCallbackLabel: string
  oidcConfigPathLabel: string
  oidcTrustedOriginLabel?: string
  oidcBreakGlassLabel: string
  oidcBreakGlassValue: string
  oidcNotes: string
  oidcEnableLabel?: string
  oidcProviderNameLabel?: string
  oidcIssuerLabel?: string
  oidcClientIdLabel?: string
  oidcClientSecretLabel?: string
  oidcClientSecretSavedPlaceholder?: string
  oidcRedirectUriLabel?: string
  oidcAllowedUsersLabel?: string
  oidcAllowedSubjectsLabel?: string
  oidcAllowedRolesLabel?: string
  oidcReadonlyRolesLabel?: string
  oidcSaveBtn?: string
  oidcSavedSuccess?: string
  oidcAllowlistRequiredError?: string
  oidcIssuerRequiredError?: string
  revokeOthersBtn: string
  revokeOthersSuccess: string
}

export interface AuthSecurityPanelProps {
  canManage: boolean
  currentAuthMethod?: string
  currentUsername?: string | null
  users: AuthLocalUserSummary[]
  oidc?: OidcProviderDescriptor | null
  configPathHint?: string
  labels: AuthSecurityPanelLabels
  onSavePassword: (payload: {
    username: string
    password: string
    currentPassword?: string
  }) => Promise<void>
  onSaveOidcConfig?: (payload: OidcConfigSavePayload) => Promise<void>
  onRevokeOtherSessions?: () => Promise<number>
}

export function AuthSecurityPanel({
  canManage,
  currentAuthMethod,
  currentUsername,
  users,
  oidc,
  configPathHint,
  labels,
  onSavePassword,
  onSaveOidcConfig,
  onRevokeOtherSessions,
}: AuthSecurityPanelProps) {
  const [username, setUsername] = useState(currentUsername || users[0]?.username || 'admin')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [revoking, setRevoking] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const [oidcEnabled, setOidcEnabled] = useState(Boolean(oidc?.enabled))
  const [oidcProviderName, setOidcProviderName] = useState(oidc?.providerName || 'Casdoor')
  const [oidcIssuer, setOidcIssuer] = useState(oidc?.issuer || '')
  const [oidcClientId, setOidcClientId] = useState(oidc?.clientId || '')
  const [oidcClientSecret, setOidcClientSecret] = useState('')
  const [oidcRedirectUri, setOidcRedirectUri] = useState(oidc?.redirectUri || '')
  const [oidcAllowedUsers, setOidcAllowedUsers] = useState((oidc?.allowedUsers ?? []).join(', '))
  const [oidcAllowedSubjects, setOidcAllowedSubjects] = useState((oidc?.allowedSubjects ?? []).join(', '))
  const [oidcAllowedRoles, setOidcAllowedRoles] = useState((oidc?.allowedRoles ?? []).join(', '))
  const [oidcReadonlyRoles, setOidcReadonlyRoles] = useState((oidc?.readonlyRoles ?? []).join(', '))
  const [oidcSaving, setOidcSaving] = useState(false)
  const [oidcFeedback, setOidcFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  useEffect(() => {
    if (!oidc) return
    setOidcEnabled(Boolean(oidc.enabled))
    setOidcProviderName(oidc.providerName || 'Casdoor')
    setOidcIssuer(oidc.issuer || '')
    setOidcClientId(oidc.clientId || '')
    setOidcRedirectUri(oidc.redirectUri || '')
    setOidcAllowedUsers((oidc.allowedUsers ?? []).join(', '))
    setOidcAllowedSubjects((oidc.allowedSubjects ?? []).join(', '))
    setOidcAllowedRoles((oidc.allowedRoles ?? []).join(', '))
    setOidcReadonlyRoles((oidc.readonlyRoles ?? []).join(', '))
  }, [oidc])

  const needsCurrentPassword =
    currentAuthMethod === 'password' &&
    users.some(u => u.username.toLowerCase() === username.trim().toLowerCase())

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    if (newPassword.length < 8) {
      setFeedback({ kind: 'err', text: labels.passwordMinLenError })
      return
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ kind: 'err', text: labels.passwordMismatchError })
      return
    }
    setSaving(true)
    try {
      await onSavePassword({
        username: username.trim(),
        password: newPassword,
        currentPassword: needsCurrentPassword ? currentPassword : undefined,
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setFeedback({ kind: 'ok', text: labels.passwordSavedSuccess })
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setSaving(false)
    }
  }

  const handleSaveOidc = async (e: FormEvent) => {
    e.preventDefault()
    if (!onSaveOidcConfig || oidcSaving) return
    setOidcFeedback(null)
    const usersAllow = splitListInput(oidcAllowedUsers)
    const subsAllow = splitListInput(oidcAllowedSubjects)
    const rolesAllow = splitListInput(oidcAllowedRoles)
    const roAllow = splitListInput(oidcReadonlyRoles)

    if (oidcEnabled) {
      if (!oidcIssuer.trim() || !oidcClientId.trim()) {
        setOidcFeedback({
          kind: 'err',
          text: labels.oidcIssuerRequiredError ?? 'Issuer URL and Client ID are required when OIDC is enabled.',
        })
        return
      }
      if (usersAllow.length + subsAllow.length + rolesAllow.length + roAllow.length === 0) {
        setOidcFeedback({
          kind: 'err',
          text:
            labels.oidcAllowlistRequiredError ??
            'At least one allowed user, subject, or role is required (deny-by-default).',
        })
        return
      }
    }

    setOidcSaving(true)
    try {
      await onSaveOidcConfig({
        enabled: oidcEnabled,
        providerName: oidcProviderName.trim() || 'Casdoor',
        issuer: oidcIssuer.trim(),
        clientId: oidcClientId.trim(),
        clientSecret: oidcClientSecret ? oidcClientSecret : undefined,
        redirectUri: oidcRedirectUri.trim() || undefined,
        scopes: oidc?.scopes && oidc.scopes.length > 0 ? oidc.scopes : ['openid', 'profile', 'email'],
        allowedUsers: usersAllow,
        allowedSubjects: subsAllow,
        allowedRoles: rolesAllow,
        readonlyRoles: roAllow,
      })
      setOidcClientSecret('')
      setOidcFeedback({
        kind: 'ok',
        text: labels.oidcSavedSuccess ?? 'OIDC configuration saved.',
      })
    } catch (err) {
      setOidcFeedback({ kind: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setOidcSaving(false)
    }
  }

  const handleRevokeOthers = async () => {
    if (!onRevokeOtherSessions || revoking) return
    setRevoking(true)
    setFeedback(null)
    try {
      const count = await onRevokeOtherSessions()
      setFeedback({ kind: 'ok', text: `${labels.revokeOthersSuccess} (${count})` })
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setRevoking(false)
    }
  }

  return (
    <div className="dc-auth-security-grid" data-testid="auth-security-panel">
      <div className="dc-auth-sec-card">
        <h3>{labels.passwordCardTitle}</h3>
        <p className="dc-auth-oidc-hint">{labels.passwordCardDesc}</p>

        <div className="dc-auth-user-list">
          <span className="dc-auth-oidc-meta">{labels.configuredUsersLabel}:</span>
          {users.length === 0 ? (
            <span className="dc-auth-badge is-reserved">{labels.noUsersText}</span>
          ) : (
            users.map(u => (
              <span key={u.username} className="dc-auth-badge is-enabled">
                <code>{u.username}</code> ({u.role})
              </span>
            ))
          )}
        </div>

        {feedback && (
          <div
            className={`dc-auth-alert ${feedback.kind === 'ok' ? 'dc-auth-alert-ok' : 'dc-auth-alert-danger'}`}
            role="status"
          >
            {feedback.text}
          </div>
        )}

        {canManage && (
          <form onSubmit={e => void handleSave(e)} className="dc-auth-form">
            <label className="dc-auth-field">
              <span>{labels.usernameLabel}</span>
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={e => setUsername(e.target.value)}
                data-testid="settings-auth-username"
              />
            </label>
            {needsCurrentPassword && (
              <label className="dc-auth-field">
                <span>{labels.currentPasswordLabel}</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                  data-testid="settings-auth-current-password"
                />
              </label>
            )}
            <label className="dc-auth-field">
              <span>{labels.newPasswordLabel}</span>
              <input
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                data-testid="settings-auth-new-password"
              />
            </label>
            <label className="dc-auth-field">
              <span>{labels.confirmPasswordLabel}</span>
              <input
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                data-testid="settings-auth-confirm-password"
              />
            </label>
            <div className="dc-auth-sec-actions">
              <button
                type="submit"
                className="dc-auth-submit"
                disabled={saving}
                data-testid="settings-auth-save-btn"
              >
                {saving ? labels.savingLabel : labels.savePasswordBtn}
              </button>
              {onRevokeOtherSessions && (
                <button
                  type="button"
                  className="dc-auth-oidc-btn"
                  disabled={revoking}
                  onClick={() => void handleRevokeOthers()}
                  data-testid="settings-revoke-sessions-btn"
                >
                  {labels.revokeOthersBtn}
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      {oidc && (
        <div className="dc-auth-sec-card" data-testid="settings-oidc-card">
          <div className="dc-auth-oidc-head">
            <h3>{labels.oidcCardTitle}</h3>
            <span className={`dc-auth-badge ${oidc.enabled ? 'is-enabled' : 'is-reserved'}`}>
              {oidc.enabled ? labels.oidcEnabledBadge ?? oidc.providerName : labels.oidcReservedBadge}
            </span>
          </div>
          <p className="dc-auth-oidc-hint">{labels.oidcNotes}</p>
          <dl className="dc-auth-kv">
            <div>
              <dt>{labels.oidcStatusLabel}</dt>
              <dd><code>{oidc.status}</code></dd>
            </div>
            <div>
              <dt>{labels.oidcProtocolLabel}</dt>
              <dd><code>{oidc.protocol ?? 'oidc_authorization_code_pkce'}</code></dd>
            </div>
            {oidc.callbackUrl && (
              <div>
                <dt>{labels.oidcCallbackLabel}</dt>
                <dd><code>{oidc.callbackUrl}</code></dd>
              </div>
            )}
            {oidc.trustedPublicOrigin && (
              <div>
                <dt>{labels.oidcTrustedOriginLabel ?? 'Trusted Public Origin'}</dt>
                <dd><code>{oidc.trustedPublicOrigin}</code></dd>
              </div>
            )}
            {configPathHint && (
              <div>
                <dt>{labels.oidcConfigPathLabel}</dt>
                <dd><code>{configPathHint}</code></dd>
              </div>
            )}
            <div>
              <dt>{labels.oidcBreakGlassLabel}</dt>
              <dd>{labels.oidcBreakGlassValue}</dd>
            </div>
          </dl>

          {oidcFeedback && (
            <div
              className={`dc-auth-alert ${oidcFeedback.kind === 'ok' ? 'dc-auth-alert-ok' : 'dc-auth-alert-danger'}`}
              role="status"
              data-testid="settings-oidc-feedback"
            >
              {oidcFeedback.text}
            </div>
          )}

          {canManage && onSaveOidcConfig && (
            <form onSubmit={e => void handleSaveOidc(e)} className="dc-auth-form" data-testid="settings-oidc-form">
              <label className="dc-auth-remember">
                <input
                  type="checkbox"
                  checked={oidcEnabled}
                  onChange={e => setOidcEnabled(e.target.checked)}
                  data-testid="settings-oidc-enabled"
                />
                <span>
                  <strong>{labels.oidcEnableLabel ?? 'Enable OIDC / Casdoor SSO'}</strong>
                </span>
              </label>
              <div className="dc-auth-two-col">
                <label className="dc-auth-field">
                  <span>{labels.oidcProviderNameLabel ?? 'Provider Name'}</span>
                  <input
                    type="text"
                    value={oidcProviderName}
                    onChange={e => setOidcProviderName(e.target.value)}
                    data-testid="settings-oidc-provider-name"
                  />
                </label>
                <label className="dc-auth-field">
                  <span>{labels.oidcClientIdLabel ?? 'Client ID'}</span>
                  <input
                    type="text"
                    value={oidcClientId}
                    onChange={e => setOidcClientId(e.target.value)}
                    data-testid="settings-oidc-client-id"
                  />
                </label>
              </div>
              <label className="dc-auth-field">
                <span>{labels.oidcIssuerLabel ?? 'Issuer URL'}</span>
                <input
                  type="text"
                  placeholder="https://door.example.com"
                  value={oidcIssuer}
                  onChange={e => setOidcIssuer(e.target.value)}
                  data-testid="settings-oidc-issuer"
                />
              </label>
              <label className="dc-auth-field">
                <span>{labels.oidcClientSecretLabel ?? 'Client Secret (optional with PKCE)'}</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  placeholder={
                    oidc.hasClientSecret
                      ? labels.oidcClientSecretSavedPlaceholder ?? '•••••••• (saved; leave blank to keep)'
                      : ''
                  }
                  value={oidcClientSecret}
                  onChange={e => setOidcClientSecret(e.target.value)}
                  data-testid="settings-oidc-client-secret"
                />
              </label>
              <label className="dc-auth-field">
                <span>{labels.oidcRedirectUriLabel ?? 'Explicit Redirect URI (optional)'}</span>
                <input
                  type="text"
                  placeholder="https://console.example.com/api/v1/auth/oidc/callback"
                  value={oidcRedirectUri}
                  onChange={e => setOidcRedirectUri(e.target.value)}
                  data-testid="settings-oidc-redirect-uri"
                />
              </label>
              <label className="dc-auth-field">
                <span>{labels.oidcAllowedUsersLabel ?? 'Allowed Usernames / Emails (comma-separated)'}</span>
                <input
                  type="text"
                  placeholder="jerry, admin@example.com"
                  value={oidcAllowedUsers}
                  onChange={e => setOidcAllowedUsers(e.target.value)}
                  data-testid="settings-oidc-allowed-users"
                />
              </label>
              <div className="dc-auth-two-col">
                <label className="dc-auth-field">
                  <span>{labels.oidcAllowedRolesLabel ?? 'Allowed Admin Roles'}</span>
                  <input
                    type="text"
                    placeholder="admin, ftlnav-admin"
                    value={oidcAllowedRoles}
                    onChange={e => setOidcAllowedRoles(e.target.value)}
                    data-testid="settings-oidc-allowed-roles"
                  />
                </label>
                <label className="dc-auth-field">
                  <span>{labels.oidcReadonlyRolesLabel ?? 'Read-Only Roles (optional)'}</span>
                  <input
                    type="text"
                    placeholder="viewer"
                    value={oidcReadonlyRoles}
                    onChange={e => setOidcReadonlyRoles(e.target.value)}
                    data-testid="settings-oidc-readonly-roles"
                  />
                </label>
              </div>
              <label className="dc-auth-field">
                <span>{labels.oidcAllowedSubjectsLabel ?? 'Allowed Subject IDs (`sub`, optional)'}</span>
                <input
                  type="text"
                  value={oidcAllowedSubjects}
                  onChange={e => setOidcAllowedSubjects(e.target.value)}
                  data-testid="settings-oidc-allowed-subjects"
                />
              </label>
              <div className="dc-auth-sec-actions">
                <button
                  type="submit"
                  className="dc-auth-submit"
                  disabled={oidcSaving}
                  data-testid="settings-oidc-save-btn"
                >
                  {oidcSaving ? labels.savingLabel : labels.oidcSaveBtn ?? 'Save OIDC Settings'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  )
}
