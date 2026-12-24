import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'

export type AuthLoginMode = 'password' | 'code'

export interface OidcProviderDescriptor {
  enabled: boolean
  configured: boolean
  providerName: string
  issuer?: string | null
  redirectUri?: string | null
  status: 'enabled' | 'reserved_not_configured' | 'reserved_not_implemented' | string
  protocol?: string
  loginUrl?: string
  callbackUrl?: string
  breakGlassGuaranteed?: boolean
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
  oidcActionLabel: string
  oidcReservedHint: string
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
  loading?: boolean
  error?: string
  labels: AuthLoginLabels
  onSubmitPassword: (payload: { username: string; password: string; rememberMe: boolean }) => Promise<void> | void
  onSubmitCode: (payload: { code: string; rememberMe: boolean }) => Promise<void> | void
  onStartOidc?: () => void
}

export function AuthLoginCard({
  brand,
  themeStyle,
  appearanceMode,
  passwordConfigured,
  localCodeEnabled = true,
  oidc,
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

  return (
    <div className="dc-auth-screen" style={themeStyle} data-appearance-mode={appearanceMode}>
      <main className="dc-auth-card" data-testid="auth-login-card">
        {brand && <div className="dc-auth-brand">{brand}</div>}
        <h1 className="dc-auth-title">{labels.title}</h1>
        <p className="dc-auth-subtitle">{labels.subtitle}</p>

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

        {oidc && (
          <section className="dc-auth-oidc" data-testid="auth-oidc-panel">
            <div className="dc-auth-oidc-head">
              <span className="dc-auth-oidc-title">{labels.oidcHeading}</span>
              <span className={`dc-auth-badge ${oidc.enabled ? 'is-enabled' : 'is-reserved'}`}>
                {oidc.enabled ? oidc.providerName : labels.oidcReservedBadge}
              </span>
            </div>
            {oidc.enabled && onStartOidc ? (
              <button
                type="button"
                className="dc-auth-oidc-btn"
                onClick={onStartOidc}
                data-testid="auth-oidc-login-btn"
              >
                {labels.oidcActionLabel}
              </button>
            ) : (
              <>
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
              </>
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
  oidcProtocolLabel: string
  oidcCallbackLabel: string
  oidcConfigPathLabel: string
  oidcBreakGlassLabel: string
  oidcBreakGlassValue: string
  oidcNotes: string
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
  onRevokeOtherSessions,
}: AuthSecurityPanelProps) {
  const [username, setUsername] = useState(currentUsername || users[0]?.username || 'admin')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [revoking, setRevoking] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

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
        <div className="dc-auth-sec-card">
          <div className="dc-auth-oidc-head">
            <h3>{labels.oidcCardTitle}</h3>
            <span className={`dc-auth-badge ${oidc.enabled ? 'is-enabled' : 'is-reserved'}`}>
              {oidc.enabled ? oidc.providerName : labels.oidcReservedBadge}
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
        </div>
      )}
    </div>
  )
}
