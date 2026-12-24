import assert from 'node:assert/strict'
import test from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { AuthLoginCard, AuthSecurityPanel } from '../src/auth.js'

test('AuthLoginCard renders password tab when configured, remember-me toggle, and reserved OIDC slot', () => {
  const html = renderToStaticMarkup(
    <AuthLoginCard
      passwordConfigured={true}
      localCodeEnabled={true}
      oidc={{
        enabled: false,
        configured: false,
        providerName: 'Casdoor',
        status: 'reserved_not_configured',
        callbackUrl: '/api/v1/auth/oidc/callback',
        breakGlassGuaranteed: true,
      }}
      labels={{
        title: 'Sign in',
        subtitle: 'Use local credentials or one-time break-glass code.',
        passwordTab: 'Username & Password',
        codeTab: 'One-Time Code',
        usernameLabel: 'Username',
        passwordLabel: 'Password',
        codeLabel: 'One-time code',
        rememberMeLabel: 'Stay signed in (14 days)',
        submitLabel: 'Sign in',
        submittingLabel: 'Signing in...',
        oidcHeading: 'SSO / Casdoor (OIDC)',
        oidcReservedBadge: 'Reserved',
        oidcActionLabel: 'Sign in with Casdoor',
        oidcReservedHint: 'OIDC interface reserved for Casdoor SSO.',
        oidcCallbackLabel: 'Callback',
        oidcBreakGlassHint: 'Local break-glass login always stays available.',
      }}
      onSubmitPassword={() => undefined}
      onSubmitCode={() => undefined}
    />,
  )

  assert.match(html, /data-testid="auth-tab-password"/)
  assert.match(html, /data-testid="login-username-input"/)
  assert.match(html, /data-testid="login-password-input"/)
  assert.match(html, /data-testid="login-remember-checkbox"/)
  assert.match(html, /\/api\/v1\/auth\/oidc\/callback/)
})

test('AuthLoginCard renders active OIDC login button, trusted origin badge, and callback error banner when enabled', () => {
  const html = renderToStaticMarkup(
    <AuthLoginCard
      passwordConfigured={true}
      localCodeEnabled={true}
      trustedOriginBadge="HTTPS Proxy"
      oidcError="oidc_access_denied: account is not in allowlist"
      oidc={{
        enabled: true,
        configured: true,
        providerName: 'Casdoor',
        status: 'enabled',
        loginUrl: '/api/v1/auth/oidc/login',
        callbackUrl: '/api/v1/auth/oidc/callback',
      }}
      labels={{
        title: 'Sign in',
        subtitle: 'Use Casdoor SSO or local break-glass.',
        passwordTab: 'Username & Password',
        codeTab: 'One-Time Code',
        usernameLabel: 'Username',
        passwordLabel: 'Password',
        codeLabel: 'One-time code',
        rememberMeLabel: 'Stay signed in (14 days)',
        submitLabel: 'Sign in',
        submittingLabel: 'Signing in...',
        oidcHeading: 'Casdoor SSO',
        oidcReservedBadge: 'Reserved',
        oidcEnabledBadge: 'Casdoor Ready',
        oidcActionLabel: 'Continue with Casdoor',
        oidcReservedHint: 'Reserved.',
      }}
      onSubmitPassword={() => undefined}
      onSubmitCode={() => undefined}
    />,
  )

  assert.match(html, /data-testid="auth-oidc-active-panel"/)
  assert.match(html, /data-testid="auth-oidc-login-btn"/)
  assert.match(html, /href="\/api\/v1\/auth\/oidc\/login"/)
  assert.match(html, /data-testid="oidc-login-error"/)
  assert.match(html, /data-testid="auth-trusted-origin-badge"/)
})

test('AuthLoginCard defaults to one-time code mode when password is not yet configured', () => {
  const html = renderToStaticMarkup(
    <AuthLoginCard
      passwordConfigured={false}
      localCodeEnabled={true}
      labels={{
        title: 'Sign in',
        subtitle: 'Bootstrap with one-time code.',
        passwordTab: 'Username & Password',
        codeTab: 'One-Time Code',
        usernameLabel: 'Username',
        passwordLabel: 'Password',
        codeLabel: 'One-time code',
        rememberMeLabel: 'Stay signed in (14 days)',
        submitLabel: 'Sign in',
        submittingLabel: 'Signing in...',
        noPasswordConfiguredHint: 'Set a local password in Settings after sign-in.',
        oidcHeading: 'SSO / Casdoor (OIDC)',
        oidcReservedBadge: 'Reserved',
        oidcActionLabel: 'Sign in with Casdoor',
        oidcReservedHint: 'Reserved.',
      }}
      onSubmitPassword={() => undefined}
      onSubmitCode={() => undefined}
    />,
  )

  assert.match(html, /data-testid="login-code-input"/)
  assert.match(html, /data-testid="auth-bootstrap-note"/)
})

test('AuthSecurityPanel renders interactive OIDC editor with masked client secret when onSaveOidcConfig is provided', () => {
  const html = renderToStaticMarkup(
    <AuthSecurityPanel
      canManage={true}
      currentAuthMethod="login_code"
      users={[{ username: 'jerry', role: 'admin', updated_at: '2026-12-24T00:00:00Z' }]}
      oidc={{
        enabled: true,
        configured: true,
        providerName: 'Casdoor',
        issuer: 'https://door.example.com',
        clientId: 'ftl-console',
        hasClientSecret: true,
        allowedUsers: ['jerry'],
        allowedRoles: ['admin'],
        status: 'enabled',
        protocol: 'oidc_authorization_code_pkce',
        callbackUrl: '/api/v1/auth/oidc/callback',
        trustedPublicOrigin: 'https://console.example.com',
        breakGlassGuaranteed: true,
      }}
      configPathHint="~/.local/state/ftlnav-console/auth.json"
      labels={{
        passwordCardTitle: 'Local Username & Password',
        passwordCardDesc: 'PBKDF2-HMAC-SHA256 stored locally.',
        configuredUsersLabel: 'Configured users',
        noUsersText: 'None',
        usernameLabel: 'Username',
        currentPasswordLabel: 'Current password',
        newPasswordLabel: 'New password',
        confirmPasswordLabel: 'Confirm password',
        savePasswordBtn: 'Save credentials',
        savingLabel: 'Saving...',
        passwordMismatchError: 'Mismatch',
        passwordMinLenError: 'Min 8 chars',
        passwordSavedSuccess: 'Saved',
        oidcCardTitle: 'Casdoor / OIDC SSO',
        oidcStatusLabel: 'Status',
        oidcReservedBadge: 'Reserved',
        oidcEnabledBadge: 'Enabled',
        oidcProtocolLabel: 'Protocol',
        oidcCallbackLabel: 'Callback URI',
        oidcConfigPathLabel: 'Config file',
        oidcBreakGlassLabel: 'Break-glass',
        oidcBreakGlassValue: 'Guaranteed',
        oidcNotes: 'Standard OIDC with PKCE & JWKS.',
        oidcClientSecretSavedPlaceholder: 'SECRET_MASKED_PLACEHOLDER',
        revokeOthersBtn: 'Revoke other sessions',
        revokeOthersSuccess: 'Revoked',
      }}
      onSavePassword={async () => undefined}
      onSaveOidcConfig={async () => undefined}
    />,
  )

  assert.match(html, /data-testid="auth-security-panel"/)
  assert.match(html, /data-testid="settings-oidc-form"/)
  assert.match(html, /SECRET_MASKED_PLACEHOLDER/)
  assert.match(html, /https:\/\/console\.example\.com/)
})
