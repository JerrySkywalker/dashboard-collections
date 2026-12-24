import { ChevronDown, ChevronLeft, ChevronRight, Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import type { SkinShellKind } from './motion.js'
import { StatusBadge, type SemanticStatus } from './overlays.js'

export interface ShellNavItem {
  id: string
  label: string
  icon?: ReactNode
  group?: string
  badge?: string | number
  disabled?: boolean
}

export interface BreadcrumbItem {
  id: string
  label: string
  onClick?: () => void
}

export interface BreadcrumbsProps {
  items: readonly BreadcrumbItem[]
  ariaLabel?: string
}

export function Breadcrumbs({ items, ariaLabel = 'Breadcrumb' }: BreadcrumbsProps) {
  if (items.length === 0) return null
  return (
    <nav className="dc-breadcrumbs" aria-label={ariaLabel}>
      <ol>
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1
          return (
            <li key={item.id}>
              {idx > 0 && <span className="dc-breadcrumb-sep" aria-hidden="true">/</span>}
              {item.onClick && !isLast ? (
                <button type="button" className="dc-breadcrumb-link" onClick={item.onClick}>
                  {item.label}
                </button>
              ) : (
                <span aria-current={isLast ? 'page' : undefined}>{item.label}</span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

export interface NavRailProps {
  items: readonly ShellNavItem[]
  activeId: string
  onSelect: (id: string) => void
  orientation?: 'horizontal' | 'vertical'
  collapsed?: boolean
  ariaLabel?: string
  groupLabels?: Readonly<Record<string, string>>
  className?: string
}

export function NavRail({
  items,
  activeId,
  onSelect,
  orientation = 'vertical',
  collapsed = false,
  ariaLabel = 'Primary navigation',
  groupLabels,
  className,
}: NavRailProps) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([])

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
      const enabledIndices = items
        .map((item, i) => (item.disabled ? -1 : i))
        .filter((i) => i >= 0)
      if (enabledIndices.length === 0) return
      const pos = enabledIndices.indexOf(index)
      const prevKey = orientation === 'horizontal' ? 'ArrowLeft' : 'ArrowUp'
      const nextKey = orientation === 'horizontal' ? 'ArrowRight' : 'ArrowDown'

      let targetIndex: number | undefined
      if (event.key === nextKey) {
        targetIndex = enabledIndices[(pos + 1) % enabledIndices.length]
      } else if (event.key === prevKey) {
        targetIndex = enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length]
      } else if (event.key === 'Home') {
        targetIndex = enabledIndices[0]
      } else if (event.key === 'End') {
        targetIndex = enabledIndices[enabledIndices.length - 1]
      }
      if (targetIndex !== undefined) {
        event.preventDefault()
        buttonRefs.current[targetIndex]?.focus()
      }
    },
    [items, orientation],
  )

  let lastGroup: string | undefined
  return (
    <nav
      className={['dc-nav-rail', `dc-nav-${orientation}`, collapsed ? 'dc-nav-collapsed' : '', className ?? ''].filter(Boolean).join(' ')}
      aria-label={ariaLabel}
    >
      {items.map((item, index) => {
        const showGroupHeader = !collapsed && orientation === 'vertical' && item.group && item.group !== lastGroup && groupLabels?.[item.group]
        if (item.group) lastGroup = item.group
        const active = item.id === activeId
        return (
          <div key={item.id} className="dc-nav-entry">
            {showGroupHeader && (
              <div className="dc-nav-group-label" role="presentation">
                {groupLabels?.[item.group!]}
              </div>
            )}
            <button
              ref={(el) => { buttonRefs.current[index] = el }}
              type="button"
              className={['dc-nav-item', active ? 'dc-nav-item-active' : ''].filter(Boolean).join(' ')}
              aria-current={active ? 'page' : undefined}
              aria-label={collapsed ? item.label : undefined}
              title={collapsed ? item.label : undefined}
              disabled={item.disabled}
              data-nav-id={item.id}
              onClick={() => onSelect(item.id)}
              onKeyDown={(e) => handleKeyDown(e, index)}
            >
              {item.icon && <span className="dc-nav-icon" aria-hidden="true">{item.icon}</span>}
              <span className="dc-nav-label">{item.label}</span>
              {item.badge !== undefined && !collapsed && (
                <span className="dc-nav-badge">{item.badge}</span>
              )}
              {collapsed && (
                <span className="dc-nav-tooltip" role="tooltip">{item.label}</span>
              )}
            </button>
          </div>
        )
      })}
    </nav>
  )
}

export interface CollapsibleSidebarProps {
  items: readonly ShellNavItem[]
  activeId: string
  onSelect: (id: string) => void
  collapsed: boolean
  onCollapsedChange: (collapsed: boolean) => void
  brand?: ReactNode
  footer?: ReactNode
  groupLabels?: Readonly<Record<string, string>>
  collapseLabel?: string
  expandLabel?: string
  ariaLabel?: string
  storageKey?: string
  /** Whether to render the top header collapse button inside the sidebar rail itself. Defaults to true when standalone; AppShell sets false and places a clean toggle in the topbar brand cluster. */
  showHeaderToggle?: boolean
}

export function CollapsibleSidebar({
  items,
  activeId,
  onSelect,
  collapsed,
  onCollapsedChange,
  brand,
  footer,
  groupLabels,
  collapseLabel = 'Collapse sidebar',
  expandLabel = 'Expand sidebar',
  ariaLabel = 'Sidebar navigation',
  storageKey,
  showHeaderToggle = true,
}: CollapsibleSidebarProps) {
  const toggle = useCallback(() => {
    const next = !collapsed
    onCollapsedChange(next)
    if (storageKey && typeof window !== 'undefined') {
      try { window.localStorage.setItem(storageKey, next ? '1' : '0') } catch { /* ignore */ }
    }
  }, [collapsed, onCollapsedChange, storageKey])

  return (
    <aside
      className={['dc-sidebar', collapsed ? 'dc-sidebar-collapsed' : 'dc-sidebar-expanded'].join(' ')}
      data-collapsed={collapsed ? 'true' : 'false'}
      aria-label={ariaLabel}
    >
      {(brand || showHeaderToggle) && (
        <div className="dc-sidebar-header">
          {brand && <div className="dc-sidebar-brand">{brand}</div>}
          {showHeaderToggle && (
            <button
              type="button"
              className="dc-icon-button dc-sidebar-toggle"
              onClick={toggle}
              aria-expanded={!collapsed}
              aria-label={collapsed ? expandLabel : collapseLabel}
              title={collapsed ? expandLabel : collapseLabel}
              data-testid="sidebar-collapse-toggle"
            >
              {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
            </button>
          )}
        </div>
      )}
      <div className="dc-sidebar-scroll">
        <NavRail
          items={items}
          activeId={activeId}
          onSelect={onSelect}
          orientation="vertical"
          collapsed={collapsed}
          groupLabels={groupLabels}
          ariaLabel={ariaLabel}
        />
      </div>
      {footer && <div className="dc-sidebar-footer">{footer}</div>}
    </aside>
  )
}

export interface WorkspaceSwitcherItem {
  id: string
  label: string
  roleBadge?: string
  status?: SemanticStatus
  statusLabel?: string
  meta?: string
  inlineAction?: ReactNode
}

export interface WorkspaceSwitcherProps {
  items: readonly WorkspaceSwitcherItem[]
  activeId: string
  onSelect: (id: string) => void
  summaryTitle?: string
  summaryMeta?: string
  ariaLabel?: string
  testId?: string
}

export function WorkspaceSwitcher({
  items,
  activeId,
  onSelect,
  summaryTitle,
  summaryMeta,
  ariaLabel = 'Switch workspace instance',
  testId = 'instance-switcher',
}: WorkspaceSwitcherProps) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const active = items.find((i) => i.id === activeId) ?? items[0]

  useEffect(() => {
    if (!open || typeof window === 'undefined') return
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (items.length === 0 || !active) return null

  return (
    <div className="dc-workspace-switcher" ref={wrapRef}>
      <button
        type="button"
        className={['dc-workspace-trigger', open ? 'dc-workspace-trigger-open' : ''].filter(Boolean).join(' ')}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid={testId}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={`dc-workspace-dot dc-dot-${active.status ?? 'unknown'}`} aria-hidden="true" />
        <strong className="dc-workspace-trigger-label">{active.label}</strong>
        {active.roleBadge && <span className="dc-workspace-role-pill">{active.roleBadge}</span>}
        <ChevronDown size={14} className="dc-workspace-chevron" aria-hidden="true" />
      </button>

      {open && (
        <div
          className="dc-workspace-popover"
          role="dialog"
          aria-label={summaryTitle ?? ariaLabel}
          data-testid={`${testId}-menu`}
        >
          {(summaryTitle || summaryMeta) && (
            <header className="dc-workspace-popover-head">
              {summaryTitle && <span>{summaryTitle}</span>}
              {summaryMeta && <span className="dc-workspace-popover-meta">{summaryMeta}</span>}
            </header>
          )}
          <div className="dc-workspace-list">
            {items.map((item) => {
              const isSelected = item.id === active.id
              return (
                <div
                  key={item.id}
                  className={['dc-workspace-row', isSelected ? 'dc-workspace-row-active' : ''].filter(Boolean).join(' ')}
                >
                  <button
                    type="button"
                    className="dc-workspace-option"
                    aria-current={isSelected ? 'true' : undefined}
                    data-testid={`workspace-option-${item.id}`}
                    onClick={() => {
                      onSelect(item.id)
                      setOpen(false)
                    }}
                  >
                    <span className="dc-workspace-option-main">
                      <span className={`dc-workspace-dot dc-dot-${item.status ?? 'unknown'}`} aria-hidden="true" />
                      <strong>{item.label}</strong>
                      {item.roleBadge && <span className="dc-workspace-role-pill">{item.roleBadge}</span>}
                    </span>
                    <span className="dc-workspace-option-sub">
                      {item.statusLabel && (
                        <StatusBadge status={item.status ?? 'unknown'} label={item.statusLabel} />
                      )}
                      {item.meta && <span className="dc-workspace-item-meta">{item.meta}</span>}
                    </span>
                  </button>
                  {item.inlineAction && (
                    <div
                      className="dc-workspace-inline-action"
                      onClick={() => setOpen(false)}
                    >
                      {item.inlineAction}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

export interface AppShellProps {
  layout: SkinShellKind
  motion?: 'off' | 'standard'
  density?: 'comfortable' | 'compact' | 'dense'
  themeMode?: 'light' | 'dark' | 'oled'
  skinId?: string
  style?: CSSProperties
  brand?: ReactNode
  headerActions?: ReactNode
  statusStrip?: ReactNode
  breadcrumbs?: readonly BreadcrumbItem[]
  navItems: readonly ShellNavItem[]
  activeNavId: string
  onSelectNav: (id: string) => void
  navGroupLabels?: Readonly<Record<string, string>>
  sidebarCollapsed?: boolean
  onSidebarCollapsedChange?: (collapsed: boolean) => void
  sidebarFooter?: ReactNode
  sidebarStorageKey?: string
  skipToContentLabel?: string
  menuLabel?: string
  closeMenuLabel?: string
  collapseSidebarLabel?: string
  expandSidebarLabel?: string
  children: ReactNode
}

export function AppShell({
  layout,
  motion = 'standard',
  density = 'comfortable',
  themeMode = 'dark',
  skinId,
  style,
  brand,
  headerActions,
  statusStrip,
  breadcrumbs,
  navItems,
  activeNavId,
  onSelectNav,
  navGroupLabels,
  sidebarCollapsed: controlledCollapsed,
  onSidebarCollapsedChange,
  sidebarFooter,
  sidebarStorageKey,
  skipToContentLabel = 'Skip to main content',
  menuLabel = 'Navigation menu',
  closeMenuLabel = 'Close menu',
  collapseSidebarLabel = 'Collapse sidebar',
  expandSidebarLabel = 'Expand sidebar',
  children,
}: AppShellProps) {
  const [internalCollapsed, setInternalCollapsed] = useState<boolean>(() => {
    if (!sidebarStorageKey || typeof window === 'undefined') return false
    try { return window.localStorage.getItem(sidebarStorageKey) === '1' } catch { return false }
  })
  const collapsed = controlledCollapsed ?? internalCollapsed
  const setCollapsed = useCallback(
    (next: boolean) => {
      if (controlledCollapsed === undefined) setInternalCollapsed(next)
      onSidebarCollapsedChange?.(next)
    },
    [controlledCollapsed, onSidebarCollapsedChange],
  )

  const [mobileOpen, setMobileOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const closeDrawer = useCallback(() => {
    setMobileOpen(false)
    menuButtonRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!mobileOpen) return
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') closeDrawer()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mobileOpen, closeDrawer])

  const handleNavSelect = useCallback(
    (id: string) => {
      onSelectNav(id)
      setMobileOpen(false)
    },
    [onSelectNav],
  )

  const usesSidebar = layout === 'sidebar' || layout === 'hud'

  return (
    <div
      className={['dc-surface', 'dc-app-shell', `dc-shell-layout-${layout}`].join(' ')}
      data-shell={layout}
      data-skin={skinId ?? layout}
      data-motion={motion}
      data-density={density}
      data-theme-mode={themeMode}
      style={style}
    >
      <a className="dc-skip-link" href="#dc-main-content">{skipToContentLabel}</a>

      <header className="dc-shell-topbar">
        <div className="dc-shell-topbar-left">
          <button
            ref={menuButtonRef}
            type="button"
            className="dc-icon-button dc-mobile-menu-trigger"
            onClick={() => setMobileOpen(true)}
            aria-label={menuLabel}
            aria-expanded={mobileOpen}
            data-testid="mobile-nav-trigger"
          >
            <Menu size={18} />
          </button>
          {usesSidebar && (
            <button
              type="button"
              className="dc-icon-button dc-topbar-sidebar-toggle"
              onClick={() => {
                const next = !collapsed
                setCollapsed(next)
                if (sidebarStorageKey && typeof window !== 'undefined') {
                  try { window.localStorage.setItem(sidebarStorageKey, next ? '1' : '0') } catch { /* ignore */ }
                }
              }}
              aria-expanded={!collapsed}
              aria-label={collapsed ? expandSidebarLabel : collapseSidebarLabel}
              title={collapsed ? expandSidebarLabel : collapseSidebarLabel}
              data-testid="sidebar-collapse-toggle"
            >
              {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
            </button>
          )}
          {brand && <div className="dc-shell-brand">{brand}</div>}
        </div>
        {layout === 'topbar' && (
          <div className="dc-shell-topbar-nav">
            <NavRail
              items={navItems}
              activeId={activeNavId}
              onSelect={handleNavSelect}
              orientation="horizontal"
            />
          </div>
        )}
        {headerActions && <div className="dc-shell-topbar-actions">{headerActions}</div>}
      </header>

      {statusStrip && <div className="dc-shell-status-strip">{statusStrip}</div>}

      <div className="dc-shell-body">
        {usesSidebar && (
          <div className="dc-shell-sidebar-desktop">
            <CollapsibleSidebar
              items={navItems}
              activeId={activeNavId}
              onSelect={handleNavSelect}
              collapsed={collapsed}
              onCollapsedChange={setCollapsed}
              footer={sidebarFooter}
              groupLabels={navGroupLabels}
              collapseLabel={collapseSidebarLabel}
              expandLabel={expandSidebarLabel}
              storageKey={sidebarStorageKey}
              showHeaderToggle={false}
            />
          </div>
        )}

        {layout === 'minimal' && (
          <div className="dc-shell-minimal-nav">
            <NavRail
              items={navItems}
              activeId={activeNavId}
              onSelect={handleNavSelect}
              orientation="horizontal"
            />
          </div>
        )}

        <main id="dc-main-content" className="dc-shell-main" tabIndex={-1}>
          {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}
          {children}
        </main>
      </div>

      {mobileOpen && (
        <div className="dc-drawer-backdrop" onClick={closeDrawer}>
          <div
            className="dc-drawer dc-drawer-left dc-mobile-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={menuLabel}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="dc-drawer-header">
              <div className="dc-shell-brand">{brand}</div>
              <button
                type="button"
                className="dc-icon-button"
                onClick={closeDrawer}
                aria-label={closeMenuLabel}
              >
                <X size={18} />
              </button>
            </div>
            <div className="dc-drawer-body">
              <NavRail
                items={navItems}
                activeId={activeNavId}
                onSelect={handleNavSelect}
                orientation="vertical"
                groupLabels={navGroupLabels}
              />
            </div>
            {sidebarFooter && <div className="dc-drawer-footer">{sidebarFooter}</div>}
          </div>
        </div>
      )}
    </div>
  )
}
