import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import {
  Check,
  Copy,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
  Zap,
} from 'lucide-react'
import type { ShellNavItem } from './shell.js'

export interface WindowCaptionHandlers {
  maximized?: boolean
  alwaysOnTop?: boolean
  onStartDrag?: () => void
  onMinimize?: () => void
  onToggleMaximize?: () => void
  onClose?: () => void
  onToggleAlwaysOnTop?: () => void
}

export interface DesktopWindowFrameProps {
  layout?: 'sidebar' | 'topbar' | 'minimal'
  skinId?: string
  themeMode?: 'system' | 'light' | 'dark' | 'oled'
  brand?: ReactNode
  title?: string
  titlebarActions?: ReactNode
  windowCaption?: WindowCaptionHandlers
  navItems: readonly ShellNavItem[]
  activeNavId: string
  onSelectNav: (id: string) => void
  navGroupLabels?: Record<string, string>
  sidebarCollapsed?: boolean
  onSidebarCollapsedChange?: (collapsed: boolean) => void
  collapseSidebarLabel?: string
  expandSidebarLabel?: string
  statusBar?: ReactNode
  children?: ReactNode
}

/** Observes OS dark/light theme preference without mutating saved preferences. */
export function observeSystemColor(listener: (dark: boolean) => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    listener(true)
    return () => {}
  }
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  const update = () => listener(mq.matches)
  mq.addEventListener('change', update)
  update()
  return () => mq.removeEventListener('change', update)
}

export function DesktopWindowFrame({
  layout = 'sidebar',
  skinId = 'command-deck',
  themeMode = 'dark',
  brand,
  title,
  titlebarActions,
  windowCaption,
  navItems,
  activeNavId,
  onSelectNav,
  navGroupLabels = {},
  sidebarCollapsed = false,
  onSidebarCollapsedChange,
  collapseSidebarLabel = 'Collapse sidebar',
  expandSidebarLabel = 'Expand sidebar',
  statusBar,
  children,
}: DesktopWindowFrameProps) {
  const [sysDark, setSysDark] = useState(true)

  useEffect(() => {
    if (themeMode !== 'system') return
    return observeSystemColor(setSysDark)
  }, [themeMode])

  const resolvedTheme = themeMode === 'system' ? (sysDark ? 'dark' : 'light') : themeMode

  const handleTitlebarMouseDown = (e: MouseEvent<HTMLElement>) => {
    if (e.button !== 0) return
    const target = e.target as HTMLElement | null
    if (target?.closest('button, a, input, select, textarea, nav, [data-no-drag="true"]')) {
      return
    }
    if (e.detail === 2) {
      windowCaption?.onToggleMaximize?.()
    } else {
      windowCaption?.onStartDrag?.()
    }
  }

  // Group nav items cleanly by optional group key
  const groupedNav = navItems.reduce<Array<{ group: string; items: ShellNavItem[] }>>((acc, item) => {
    const g = item.group ?? ''
    const existing = acc.find(x => x.group === g)
    if (existing) existing.items.push(item)
    else acc.push({ group: g, items: [item] })
    return acc
  }, [])

  return (
    <div
      className="dc-surface dc-app-shell dc-desktop-frame"
      data-desktop-frame="true"
      data-shell={layout}
      data-skin={skinId}
      data-theme={resolvedTheme}
      data-theme-mode={resolvedTheme}
    >
      {/* 36px Integrated Frameless Native Titlebar */}
      <header
        className="dc-dt-titlebar"
        data-tauri-drag-region="true"
        data-testid="desktop-titlebar"
        onMouseDown={handleTitlebarMouseDown}
      >
        <div className="dc-dt-titlebar-left">
          {layout === 'sidebar' && onSidebarCollapsedChange && (
            <button
              type="button"
              className="dc-dt-icon-btn"
              data-no-drag="true"
              data-testid="desktop-sidebar-toggle"
              aria-label={sidebarCollapsed ? expandSidebarLabel : collapseSidebarLabel}
              title={sidebarCollapsed ? expandSidebarLabel : collapseSidebarLabel}
              onClick={() => onSidebarCollapsedChange(!sidebarCollapsed)}
            >
              <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <rect x="2.5" y="3.5" width="15" height="13" rx="2" />
                <line x1="7.5" y1="3.5" x2="7.5" y2="16.5" />
              </svg>
            </button>
          )}
          <div className="dc-dt-brand">{brand ?? <span>{title ?? 'Application'}</span>}</div>
        </div>

        {layout === 'topbar' && (
          <nav className="dc-dt-topbar-nav" aria-label="Primary navigation" data-no-drag="true">
            {navItems.map(item => (
              <button
                key={item.id}
                type="button"
                className="dc-dt-top-nav-item dc-nav-item"
                data-nav-id={item.id}
                data-active={activeNavId === item.id}
                onClick={() => onSelectNav(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        )}

        <div className="dc-dt-titlebar-right" data-no-drag="true">
          {titlebarActions && <div className="dc-dt-titlebar-actions">{titlebarActions}</div>}
          {windowCaption && (
            <div className="dc-dt-win-controls" data-testid="desktop-window-controls">
              {windowCaption.onToggleAlwaysOnTop && (
                <button
                  type="button"
                  className="dc-dt-win-btn"
                  data-win="pin"
                  data-active={Boolean(windowCaption.alwaysOnTop)}
                  aria-label="Toggle always on top"
                  title="Always on top"
                  onClick={windowCaption.onToggleAlwaysOnTop}
                >
                  {windowCaption.alwaysOnTop ? <PinOff size={13} /> : <Pin size={13} />}
                </button>
              )}
              {windowCaption.onMinimize && (
                <button
                  type="button"
                  className="dc-dt-win-btn"
                  data-win="min"
                  aria-label="Minimize"
                  title="Minimize"
                  onClick={windowCaption.onMinimize}
                >
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                    <path d="M3 8h10" />
                  </svg>
                </button>
              )}
              {windowCaption.onToggleMaximize && (
                <button
                  type="button"
                  className="dc-dt-win-btn"
                  data-win="max"
                  aria-label={windowCaption.maximized ? 'Restore' : 'Maximize'}
                  title={windowCaption.maximized ? 'Restore' : 'Maximize'}
                  onClick={windowCaption.onToggleMaximize}
                >
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                    {windowCaption.maximized ? (
                      <path d="M3 5.5h7.5V13H3z M5.5 5.5V3H13v7.5h-2.5" />
                    ) : (
                      <rect x="3" y="3" width="10" height="10" rx="1" />
                    )}
                  </svg>
                </button>
              )}
              {windowCaption.onClose && (
                <button
                  type="button"
                  className="dc-dt-win-btn dc-dt-win-close"
                  data-win="close"
                  aria-label="Close"
                  title="Close"
                  onClick={windowCaption.onClose}
                >
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                    <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
                  </svg>
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Main Desktop Body (Locked 100% height, no outer page scrollbar) */}
      <div className="dc-dt-body">
        {layout === 'sidebar' && (
          <aside
            className="dc-dt-sidebar"
            data-collapsed={sidebarCollapsed ? 'true' : 'false'}
            aria-label="Sidebar navigation"
          >
            <nav className="dc-dt-nav-scroll">
              {groupedNav.map(grp => (
                <div key={grp.group || 'default'} className="dc-dt-nav-group">
                  {!sidebarCollapsed && grp.group && navGroupLabels[grp.group] && (
                    <div className="dc-dt-nav-group-label">{navGroupLabels[grp.group]}</div>
                  )}
                  {grp.items.map(item => {
                    const active = activeNavId === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`dc-dt-nav-item dc-nav-item ${active ? 'dc-nav-item-active' : ''}`}
                        data-nav-id={item.id}
                        data-active={active}
                        title={sidebarCollapsed ? item.label : undefined}
                        onClick={() => onSelectNav(item.id)}
                      >
                        <span className="dc-dt-nav-icon">{item.icon}</span>
                        {!sidebarCollapsed && <span className="dc-dt-nav-label">{item.label}</span>}
                      </button>
                    )
                  })}
                </div>
              ))}
            </nav>
          </aside>
        )}

        {layout === 'minimal' && (
          <nav className="dc-dt-minimal-bar" aria-label="Minimal navigation">
            {navItems.map(item => (
              <button
                key={item.id}
                type="button"
                className="dc-dt-top-nav-item dc-nav-item"
                data-nav-id={item.id}
                data-active={activeNavId === item.id}
                onClick={() => onSelectNav(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        )}

        <main id="dc-main-content" className="dc-dt-main dc-shell-main">
          {children}
        </main>
      </div>

      {/* 26px Native Desktop Status Bar */}
      {statusBar && (
        <footer className="dc-dt-statusbar" data-testid="desktop-statusbar">
          {statusBar}
        </footer>
      )}
    </div>
  )
}

export interface DesktopStatusBarProps {
  left?: ReactNode
  center?: ReactNode
  right?: ReactNode
}

export function DesktopStatusBar({ left, center, right }: DesktopStatusBarProps) {
  return (
    <div className="dc-dt-status-inner">
      <div className="dc-dt-status-slot dc-dt-status-left">{left}</div>
      {center && <div className="dc-dt-status-slot dc-dt-status-center">{center}</div>}
      <div className="dc-dt-status-slot dc-dt-status-right">{right}</div>
    </div>
  )
}

export interface AboutDiagnosticsModalProps {
  open: boolean
  name: string
  version: string
  edition?: string
  facts: ReadonlyArray<readonly [string, string]>
  copyLabel?: string
  copiedLabel?: string
  closeLabel?: string
  onClose: () => void
}

export function AboutDiagnosticsModal({
  open,
  name,
  version,
  edition,
  facts,
  copyLabel = 'Copy Diagnostics',
  copiedLabel = 'Copied',
  closeLabel = 'Close',
  onClose,
}: AboutDiagnosticsModalProps) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const summaryText = [
    `${name} v${version}`,
    ...(edition ? [edition] : []),
    ...facts.map(([k, v]) => `${k}: ${v}`),
  ].join('\n')

  return (
    <div
      className="dc-dt-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={name}
      data-testid="about-diagnostics-modal"
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <section className="dc-dt-modal">
        <header className="dc-dt-modal-head">
          <div>
            {edition && <div className="dc-dt-modal-sub">{edition}</div>}
            <h2 className="dc-dt-modal-title">
              {name} <span className="dc-dt-modal-ver">v{version}</span>
            </h2>
          </div>
          <button type="button" className="dc-dt-icon-btn" aria-label={closeLabel} onClick={onClose}>
            <X size={15} />
          </button>
        </header>
        <dl className="dc-dt-facts">
          {facts.map(([k, v]) => (
            <div key={k} className="dc-dt-fact-row">
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <footer className="dc-dt-modal-foot">
          <button
            type="button"
            className="dc-dt-btn"
            onClick={() => {
              void navigator.clipboard?.writeText(summaryText).catch(() => {})
              setCopied(true)
              window.setTimeout(() => setCopied(false), 1800)
            }}
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
            <span>{copied ? copiedLabel : copyLabel}</span>
          </button>
          <button type="button" className="dc-dt-btn dc-dt-btn-primary" onClick={onClose}>
            {closeLabel}
          </button>
        </footer>
      </section>
    </div>
  )
}

export interface EditableServiceProbeTarget {
  id: string
  name: string
  url: string
  iconKey?: string
  pinned?: boolean
  enabled?: boolean
}

export interface ServiceProbeDrawerRow {
  id: string
  name: string
  url: string
  badgeText?: string
  status: 'ok' | 'slow' | 'fail' | 'pending' | 'idle'
  latencyMs?: number | null
  detailText?: string
  statusText?: string
  pinned?: boolean
  enabled?: boolean
}

export interface ServiceProbeDrawerProps {
  open: boolean
  title: string
  rows: readonly ServiceProbeDrawerRow[]
  targets: readonly EditableServiceProbeTarget[]
  testing?: boolean
  syncStatusText?: string
  testAllLabel?: string
  editLabel?: string
  doneLabel?: string
  addLabel?: string
  resetLabel?: string
  saveLabel?: string
  closeLabel?: string
  idleText?: string
  failText?: string
  onClose: () => void
  onTestAll: () => void
  onTestOne?: (id: string) => void
  onSaveTargets?: (next: EditableServiceProbeTarget[]) => Promise<void> | void
  onResetDefaults?: () => Promise<void> | void
}

export function ServiceProbeDrawer({
  open,
  title,
  rows,
  targets,
  testing = false,
  syncStatusText,
  testAllLabel = 'Test all',
  editLabel = 'Edit list',
  doneLabel = 'Done',
  addLabel = 'Add target',
  resetLabel = 'Reset defaults',
  saveLabel = 'Save & Sync',
  closeLabel = 'Close',
  idleText = 'Idle',
  failText = 'Failed',
  onClose,
  onTestAll,
  onTestOne,
  onSaveTargets,
  onResetDefaults,
}: ServiceProbeDrawerProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<EditableServiceProbeTarget[]>([])
  const [newName, setNewName] = useState('')
  const [newUrl, setNewUrl] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setDraft(targets.map(t => ({ ...t, enabled: t.enabled ?? true, pinned: t.pinned ?? false })))
    } else {
      setEditing(false)
    }
  }, [open, targets])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const handleAdd = () => {
    const cleanName = newName.trim()
    const cleanUrl = newUrl.trim()
    if (!cleanName || !cleanUrl) return
    const slug =
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `svc-${Date.now()}`
    const id = draft.some(d => d.id === slug) ? `${slug}-${Date.now().toString().slice(-4)}` : slug
    setDraft(prev => [...prev, { id, name: cleanName, url: cleanUrl, enabled: true, pinned: false }])
    setNewName('')
    setNewUrl('')
  }

  const handleSave = async () => {
    if (!onSaveTargets) return
    setSaving(true)
    try {
      await onSaveTargets(draft)
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="dc-dt-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="service-probe-drawer"
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <aside className="dc-dt-drawer">
        <header className="dc-dt-drawer-head">
          <div className="dc-dt-drawer-head-left">
            <button type="button" className="dc-dt-icon-btn" aria-label={closeLabel} onClick={onClose}>
              <X size={16} />
            </button>
            <h3 className="dc-dt-drawer-title">{title}</h3>
          </div>
          <div className="dc-dt-drawer-head-actions">
            <button
              type="button"
              className="dc-dt-icon-btn"
              title={testAllLabel}
              aria-label={testAllLabel}
              disabled={testing}
              data-testid="probe-drawer-test-all"
              onClick={onTestAll}
            >
              <Zap size={15} className={testing ? 'dc-ck-spin' : ''} />
            </button>
            {onSaveTargets && (
              <button
                type="button"
                className="dc-dt-icon-btn"
                data-active={editing}
                title={editing ? doneLabel : editLabel}
                aria-label={editing ? doneLabel : editLabel}
                data-testid="probe-drawer-edit-toggle"
                onClick={() => setEditing(prev => !prev)}
              >
                <SlidersHorizontal size={15} />
              </button>
            )}
          </div>
        </header>

        {syncStatusText && (
          <div className="dc-dt-drawer-sync" data-testid="probe-drawer-sync-status">
            {syncStatusText}
          </div>
        )}

        {!editing ? (
          <div className="dc-dt-drawer-list" data-testid="probe-drawer-list">
            {rows.map(row => (
              <button
                key={row.id}
                type="button"
                className="dc-dt-probe-item"
                data-status={row.status}
                onClick={() => onTestOne?.(row.id)}
              >
                <span className="dc-dt-probe-avatar">
                  {row.badgeText ?? row.name.slice(0, 2).toUpperCase()}
                  <span className="dc-dt-probe-dot" data-status={row.status} aria-hidden="true" />
                </span>
                <span className="dc-dt-probe-meta">
                  <span className="dc-dt-probe-title">
                    <span>{row.name}</span>
                    {row.pinned && <Pin size={10} className="dc-dt-pin-mark" />}
                  </span>
                  <span className="dc-dt-probe-detail" data-status={row.status}>
                    {row.detailText ?? '—'}
                  </span>
                </span>
                <span className="dc-dt-probe-latency" data-status={row.status}>
                  {row.status === 'pending'
                    ? '…'
                    : row.status === 'fail'
                      ? row.statusText ?? failText
                      : row.status === 'idle'
                        ? row.statusText ?? idleText
                        : typeof row.latencyMs === 'number'
                          ? `${row.latencyMs} ms`
                          : row.statusText ?? 'OK'}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="dc-dt-drawer-editor" data-testid="probe-drawer-editor">
            <div className="dc-dt-editor-add">
              <input
                type="text"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                placeholder="Service Name (e.g. Claude)"
                data-testid="probe-add-name"
              />
              <input
                type="url"
                value={newUrl}
                onChange={e => setNewUrl(e.target.value)}
                placeholder="https://example.com/"
                data-testid="probe-add-url"
              />
              <button
                type="button"
                className="dc-dt-btn dc-dt-btn-primary"
                disabled={!newName.trim() || !newUrl.trim()}
                data-testid="probe-add-btn"
                onClick={handleAdd}
              >
                <Plus size={13} /> {addLabel}
              </button>
            </div>

            <div className="dc-dt-editor-list">
              {draft.map((item, idx) => (
                <div key={item.id} className="dc-dt-editor-row">
                  <input
                    type="checkbox"
                    checked={item.enabled !== false}
                    title="Enabled"
                    onChange={e =>
                      setDraft(prev =>
                        prev.map((x, i) => (i === idx ? { ...x, enabled: e.target.checked } : x)),
                      )
                    }
                  />
                  <div className="dc-dt-editor-fields">
                    <input
                      type="text"
                      value={item.name}
                      onChange={e =>
                        setDraft(prev =>
                          prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                        )
                      }
                    />
                    <input
                      type="url"
                      value={item.url}
                      onChange={e =>
                        setDraft(prev =>
                          prev.map((x, i) => (i === idx ? { ...x, url: e.target.value } : x)),
                        )
                      }
                    />
                  </div>
                  <button
                    type="button"
                    className="dc-dt-icon-btn"
                    data-active={Boolean(item.pinned)}
                    title="Pin to Dashboard card"
                    onClick={() =>
                      setDraft(prev =>
                        prev.map((x, i) => (i === idx ? { ...x, pinned: !x.pinned } : x)),
                      )
                    }
                  >
                    <Pin size={13} />
                  </button>
                  <button
                    type="button"
                    className="dc-dt-icon-btn"
                    title="Delete"
                    onClick={() => setDraft(prev => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>

            <footer className="dc-dt-drawer-foot">
              {onResetDefaults && (
                <button
                  type="button"
                  className="dc-dt-btn"
                  disabled={saving}
                  onClick={() => void onResetDefaults()}
                >
                  <RotateCcw size={13} /> {resetLabel}
                </button>
              )}
              <button
                type="button"
                className="dc-dt-btn dc-dt-btn-primary"
                disabled={saving}
                data-testid="probe-save-btn"
                onClick={() => void handleSave()}
              >
                <Check size={13} /> {saveLabel}
              </button>
            </footer>
          </div>
        )}
      </aside>
    </div>
  )
}
