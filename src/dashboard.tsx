import { Copy, Eye, Grip, LayoutGrid, Lock, Maximize2, Pencil, Plus, Redo2, Settings2, Trash2, Undo2, Unlock, X } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import ReactGridLayout, { noCompactor, useContainerWidth, type LayoutItem } from 'react-grid-layout'
import { layoutProfiles, type DashboardDocument, type Density, type GridPlacement, type LayoutProfile, type Locale, type Observation, type Observations, type Theme, type WidgetInstance } from './contracts.js'
import { bindingAvailability, bindingKey, type BindingSource, type DataBinding } from './bindings.js'
import { VisualBindingEditor, type BindingEditorLabels, type BindingPreview } from './binding-editor.js'
import { instanceLimit, parseDashboard, type DashboardPolicy } from './core.js'
import { createFixtureObservations } from './fixtures.js'
import { layoutColumns, layoutEngine, profileFor, type WidgetBounds } from './layout.js'
import { getWidgetDefinition, validateWidgetSettings, WidgetView, widgetRegistry } from './widgets.js'
import { migrateAppearance, type AppearancePreset, type ThemePack } from './theme.js'
import { ThemeContext, useResolvedTheme } from './theme-react.js'
import { localeBundle, localeDetails } from './i18n.js'
import { useLocaleMessages } from './i18n-react.js'
import { catalogMessages, getWidgetText } from './widget-catalog.js'

const words = {
  en: {
    edit: 'Edit dashboard', observe: 'View dashboard', gallery: 'Widget gallery', galleryHint: 'Search for a widget to add to this page.',
    search: 'Search widgets', add: 'Add widget', undo: 'Undo', redo: 'Redo', profile: 'Layout profile', auto: 'Automatic',
    ultrawide: 'Ultrawide', landscape: 'Landscape', portrait: 'Portrait', compact: 'Compact', close: 'Close',
    lock: 'Lock position', unlock: 'Unlock position', duplicate: 'Duplicate widget', remove: 'Remove widget',
    configure: 'Configure widget', title: 'Title', source: 'Source', group: 'Group', settings: 'Widget settings (JSON)', save: 'Apply',
    settingsHint: 'Choose a data source and adjust the widget settings.', expand: 'Expand widget', hidden: 'Hidden on this profile',
    hide: 'Hide on this profile', show: 'Show on this profile', noWidgets: 'This dashboard has no visible widgets.', noSource: 'Unbound',
    movement: 'Use arrow keys to move. Hold Shift and use arrow keys to resize.',
    preview: 'Preview', category: 'Widget category', all: 'All categories', metrics: 'Metrics', operations: 'Operations', records: 'Records', charts: 'Charts', synthetic: 'Synthetic preview',
    layout: 'Card grid', use: 'Add', noneFound: 'No matching widgets.', issues: 'Check the widget settings.',
  },
  'zh-CN': {
    edit: '编辑看板', observe: '查看看板', gallery: '控件库', galleryHint: '查找并添加控件。',
    search: '搜索控件', add: '添加控件', undo: '撤销', redo: '重做', profile: '布局方案', auto: '自动',
    ultrawide: '超宽屏', landscape: '横屏', portrait: '竖屏', compact: '紧凑窗口', close: '关闭',
    lock: '锁定位置', unlock: '解锁位置', duplicate: '复制控件', remove: '删除控件',
    configure: '配置控件', title: '标题', source: '数据源', group: '分组', settings: '控件设置 (JSON)', save: '应用',
    settingsHint: '选择数据源并调整控件设置。', expand: '放大控件', hidden: '本布局已隐藏',
    hide: '在本布局隐藏', show: '在本布局显示', noWidgets: '此看板没有可见控件。', noSource: '未绑定',
    movement: '方向键移动。按住 Shift 并按方向键调整大小。',
    preview: '预览', category: '控件类别', all: '全部类别', metrics: '指标', operations: '运行', records: '记录', charts: '图表', synthetic: '模拟数据预览',
    layout: '卡片网格', use: '添加', noneFound: '没有匹配的控件。', issues: '请检查控件设置。',
  },
} as const
type Words = Readonly<Record<keyof typeof words.en, string>>
const editorMessages = localeBundle('dc.editor', words.en, { 'zh-CN': words['zh-CN'] }, {
  'zh-TW': () => import('./locales/zh-TW.js').then(module => module.editor),
  'ja-JP': () => import('./locales/ja-JP.js').then(module => module.editor),
})

export interface DashboardSurfaceProps {
  dashboard: DashboardDocument
  onChange: (next: DashboardDocument) => void
  dataBySource?: Observations
  locale?: Locale
  theme?: Theme
  appearance?: AppearancePreset
  themePacks?: readonly ThemePack[]
  timeZone?: string
  density?: Density
  profile?: LayoutProfile
  availableSources?: Array<{ id: string; label: string }>
  initialEditing?: boolean
  showToolbar?: boolean
  persistencePolicy?: DashboardPolicy
  onVisibleSourceRefsChange?: (sourceRefs: readonly string[]) => void
  bindingSources?: readonly BindingSource[]
  bindingLabels?: Partial<BindingEditorLabels>
  previewBinding?: BindingPreview
  dataByBinding?: Observations
  onVisibleBindingsChange?: (bindings: readonly DataBinding[]) => void
}

const defaultObservations: Observations = {}
const defaultSources: Array<{ id: string; label: string }> = []
const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const bounds: WidgetBounds = ({ type }) => {
  const manifest = getWidgetDefinition(type)
  const min = manifest?.min ?? { w: 2, h: 2 }
  const max = manifest?.max ?? { w: 24, h: 20 }
  return { minW: min.w, minH: min.h, maxW: max.w, maxH: max.h }
}

function Control({ label, children, onClick, disabled }: { label: string; children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return <button type="button" className="dc-icon-button" aria-label={label} title={label} onClick={onClick} disabled={disabled}>{children}</button>
}

function CardDialog({ title, description, closeLabel, content, dismiss }: {
  title: string; description?: string; closeLabel: string; content: ReactNode; dismiss: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  useEffect(() => {
    const element = dialog.current
    if (!element) return
    element.showModal()
    return () => element.close()
  }, [])
  return <dialog className="dc-dialog" ref={dialog} aria-labelledby={titleId} aria-describedby={description ? descriptionId : undefined}
    onCancel={event => { event.preventDefault(); dismiss() }} onClick={event => {
      if (event.target !== event.currentTarget) return
      const rect = event.currentTarget.getBoundingClientRect()
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dismiss()
    }}>
    <div className="dc-dialog-heading">
      <h2 id={titleId}>{title}</h2>
      <button type="button" className="dc-icon-button" aria-label={closeLabel} onClick={dismiss}><X aria-hidden="true" size={17}/></button>
    </div>
    {description && <p id={descriptionId}>{description}</p>}
    {content}
  </dialog>
}

function previewObservation(type: string, locale: Locale): Observation {
  const sourceId = 'widget-preview'
  const partial: Observation = { sourceId, quality: 'estimated' }
  const zh = locale === 'zh-CN'
  if (type === 'countdown') return { ...partial, model: { kind: 'events', items: [{ id: 'check', title: zh ? '计划检查' : 'Planned review', at: '2050-01-01T00:00:00Z' }] } }
  if (type === 'table' || type === 'list') return { ...partial, model: { kind: 'table',
    columns: [{ key: 'name', label: zh ? '名称' : 'Name' }, { key: 'count', label: zh ? '计数' : 'Count' }],
    rows: [{ name: 'Orchid', count: 7 }, { name: 'Linden', count: null }],
  } }
  if (type === 'markdown') return { ...partial, model: { kind: 'markdown', text: zh ? '**运行记录**\n模拟环境的工作摘要。' : '**Operations note**\nSummary for the sample environment.' } }
  if (type === 'link') return { ...partial, model: { kind: 'links', items: [{ id: 'guide', label: zh ? '示例指南' : 'Sample guide', href: 'https://example.invalid/guide' }] } }
  const supported = getWidgetDefinition(type)?.models ?? []
  const matching = Object.values(createFixtureObservations(locale)).find((observation) => observation?.model && supported.includes(observation.model.kind))
  return { ...partial, model: matching?.model }
}

const categories = ['all', 'metrics', 'operations', 'records', 'charts'] as const

function Gallery({ locale, labels, onAdd }: { locale: Locale; labels: Words; onAdd: (type: string) => void }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<typeof categories[number]>('all')
  const [preview, setPreview] = useState<string>()
  const search = query.trim().toLocaleLowerCase(locale)
  const matches = Object.values(widgetRegistry).filter((item) => (category === 'all' || item.category === category)
    && [item.type, getWidgetText(item, locale, 'title'), getWidgetText(item, locale, 'description'), labels[item.category]]
      .some((candidate) => candidate.toLocaleLowerCase(locale).includes(search)))
  return <>
    <div className="dc-gallery-filters">
      <input className="dc-input" autoFocus type="search" aria-label={labels.search} placeholder={labels.search} value={query} onChange={(event) => setQuery(event.target.value)}/>
      <select className="dc-input" aria-label={labels.category} value={category} onChange={(event) => setCategory(event.target.value as typeof category)}>
        {categories.map((key) => <option key={key} value={key}>{labels[key]}</option>)}
      </select>
    </div>
    <ul className="dc-gallery" data-testid="widget-gallery">
      {matches.map((item) => {
        const name = getWidgetText(item, locale, 'title')
        const active = preview === item.type
        return <li key={item.type}>
          <div className="dc-gallery-row">
            <div className="dc-gallery-description"><strong>{name}</strong><span>{labels[item.category]}</span></div>
            <button className="dc-button" type="button" aria-expanded={active} aria-label={`${labels.preview} ${name}`} onClick={() => setPreview(active ? undefined : item.type)}>{labels.preview}</button>
            <button className="dc-button" type="button" onClick={() => onAdd(item.type)} aria-label={`${labels.use} ${name}`}><Plus size={15} aria-hidden="true"/>{labels.use}</button>
          </div>
          {active && <section className="dc-gallery-preview" aria-label={`${labels.preview} ${name}`}>
            <p>{labels.synthetic}</p>
            <WidgetView instance={{ id: 'preview', type: item.type, title: name, sourceRef: 'widget-preview' }} observation={previewObservation(item.type, locale)} locale={locale} variant="compact"/>
          </section>}
        </li>
      })}
    </ul>
    {!matches.length && <p className="dc-muted">{labels.noneFound}</p>}
  </>
}
function Settings({ widget, locale, labels, sources, bindingSources, bindingLabels, previewBinding, apply }: {
  widget: WidgetInstance; labels: Words; sources: Array<{ id: string; label: string }>; apply: (next: WidgetInstance) => void
  locale: Locale; bindingSources?: readonly BindingSource[]; bindingLabels?: Partial<BindingEditorLabels>; previewBinding?: BindingPreview
}) {
  const [title, setTitle] = useState(widget.title)
  const [source, setSource] = useState(widget.sourceRef ?? '')
  const [binding, setBinding] = useState(widget.binding)
  const capabilities = getWidgetDefinition(widget.type)?.models
  const [group, setGroup] = useState(widget.group ?? '')
  const [settings, setSettings] = useState(JSON.stringify(widget.settings ?? {}, null, 2))
  const [issue, setIssue] = useState('')
  return <form className="dc-settings" onSubmit={(event) => {
    event.preventDefault()
    try {
      const result = validateWidgetSettings(widget.type, JSON.parse(settings))
      if (!result.ok || !title.trim()) { setIssue(labels.issues); return }
      if (binding && binding !== widget.binding && bindingSources && bindingAvailability(binding, bindingSources) !== 'available') {
        setIssue(labels.issues); return
      }
      apply({ ...widget, title: title.trim(), binding, sourceRef: binding ? undefined : source || undefined,
        group: group.trim() || undefined, settings: result.value })
    } catch { setIssue(labels.issues) }
  }}>
    <label>{labels.title}<input className="dc-input" required maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)}/></label>
    {!binding && <label>{labels.source}<select className="dc-input" value={source} onChange={(event) => setSource(event.target.value)}>
      <option value="">{labels.noSource}</option>
      {source && !sources.some((item) => item.id === source) && <option value={source}>{source}</option>}
      {sources.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
    </select></label>}
    {bindingSources && <VisualBindingEditor sources={bindingSources} value={binding} capabilities={capabilities}
      labels={{ ...bindingLabels, source: bindingLabels?.source ?? 'Binding source' }}
      onChange={next => { if (next) setSource(''); setBinding(next) }} preview={previewBinding}
      renderReading={reading => <WidgetView instance={widget} observation={reading.observation} locale={locale} variant="compact"/>}/>
    }
    <label>{labels.group}<input className="dc-input" maxLength={64} value={group} onChange={(event) => setGroup(event.target.value)}/></label>
    <label>{labels.settings}<textarea className="dc-input" spellCheck={false} value={settings} rows={5} maxLength={56_000} onChange={(event) => setSettings(event.target.value)}/></label>
    {issue && <p className="dc-error" role="alert">{issue}</p>}
    <button className="dc-button dc-primary" type="submit">{labels.save}</button>
  </form>
}

function ScrollableCardContent({ children, title }: { children: ReactNode; title: string }) {
  const content = useRef<HTMLDivElement>(null)
  const [scrollable, setScrollable] = useState(false)
  useEffect(() => {
    if (!content.current) return
    const element = content.current
    const measure = () => setScrollable(element.scrollHeight > element.clientHeight + 1 || element.scrollWidth > element.clientWidth + 1)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    if (element.firstElementChild) observer.observe(element.firstElementChild)
    return () => observer.disconnect()
  }, [children])
  return <div ref={content} className="dc-card-content"
    tabIndex={scrollable ? 0 : undefined} role={scrollable ? 'region' : undefined} aria-label={scrollable ? title : undefined}>
    {children}
  </div>
}
function widgetVariant(placement: GridPlacement, profile: LayoutProfile) {
  const widthFraction = placement.w / layoutColumns(profile)
  if (placement.h <= 2 || (profile === 'compact' && widthFraction < 1)) return 'compact' as const
  if (placement.h >= 5 && widthFraction >= 0.45) return 'expanded' as const
  return 'normal' as const
}

export function DashboardSurface({
  dashboard, onChange, dataBySource = defaultObservations, locale = 'en', theme = 'graphite', density: legacyDensity = 'comfortable',
  appearance, themePacks, timeZone,
  profile, availableSources = defaultSources, initialEditing = false, showToolbar = true, persistencePolicy, onVisibleSourceRefsChange,
  bindingSources, bindingLabels, previewBinding, dataByBinding = defaultObservations, onVisibleBindingsChange,
}: DashboardSurfaceProps) {
  const { messages: labels } = useLocaleMessages(editorMessages, locale)
  useLocaleMessages(catalogMessages, locale)
  const preset = useMemo(() => appearance ?? migrateAppearance(theme, legacyDensity), [appearance, theme, legacyDensity])
  const resolvedTheme = useResolvedTheme(preset, themePacks)
  const density = resolvedTheme.density
  const [editEnabled, setEditing] = useState(initialEditing)
  const editing = showToolbar && editEnabled
  const [selected, setSelected] = useState<LayoutProfile | 'auto'>('auto')
  const [viewport, setViewport] = useState(() => ({ width: globalThis.window?.innerWidth ?? 1024, height: globalThis.window?.innerHeight ?? 768 }))
  const [dialog, setDialog] = useState<'gallery' | 'settings' | 'expand' | null>(null)
  const [widgetId, setWidgetId] = useState<string | null>(null)
  const [invalidEdit, setInvalidEdit] = useState(false)
  const [past, setPast] = useState<DashboardDocument[]>([])
  const [future, setFuture] = useState<DashboardDocument[]>([])
  const grid = useRef<HTMLDivElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const { width, containerRef, mounted } = useContainerWidth({ initialWidth: 1024 })
  const activeProfile = profile ?? (selected === 'auto' ? dashboard.defaultProfile ?? profileFor(width, viewport.height, viewport.width) : selected)
  const columns = layoutColumns(activeProfile)
  const atCardLimit = dashboard.instances.length >= instanceLimit(persistencePolicy)
  const gridBounds = useCallback<WidgetBounds>((widget) => {
    const base = bounds(widget)
    return activeProfile === 'compact' && widget.type === 'quota'
      ? { ...base, minH: Math.max(3, base.minH) }
      : base
  }, [activeProfile])

  useEffect(() => {
    const listener = () => setViewport({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener('resize', listener, { passive: true })
    return () => window.removeEventListener('resize', listener)
  }, [])

  useEffect(() => {
    setPast([])
    setFuture([])
    setDialog(null)
    setWidgetId(null)
    setInvalidEdit(false)
  }, [dashboard.id])

  const typedBindings = useMemo(() => new Map(dashboard.instances.flatMap(instance =>
    instance.binding ? [[instance.id, { binding: instance.binding, key: bindingKey(instance.binding) }] as const] : []
  )), [dashboard.instances])
  const placements = useMemo(() => layoutEngine.resolve(dashboard, activeProfile, gridBounds), [dashboard, activeProfile, gridBounds])
  const visible = dashboard.instances.filter(({ id }) => placements[id]?.visible !== false)
  const hidden = dashboard.instances.filter(({ id }) => placements[id]?.visible === false)
  const layout: LayoutItem[] = visible.map((widget) => {
    const capability = gridBounds(widget)
    return {
      ...placements[widget.id], i: widget.id, static: !editing || widget.locked, minW: Math.min(capability.minW, columns),
      maxW: Math.min(capability.maxW, columns), minH: capability.minH, maxH: capability.maxH,
    }
  })

  useEffect(() => {
    if ((!onVisibleSourceRefsChange && !onVisibleBindingsChange) || !mounted || !grid.current) return
    const ranges = { manual: 0, "5m": 1, "1m": 2, "15s": 3 } as const
    function publish(elements: Iterable<Element>) {
      const legacy = new Set<string>()
      const typed = new Map<string, DataBinding>()
      for (const element of elements) {
        const { sourceRef, bindingWidget } = (element as HTMLElement).dataset
        if (sourceRef) legacy.add(sourceRef)
        const candidate = bindingWidget ? typedBindings.get(bindingWidget) : undefined
        if (candidate) {
          const current = typed.get(candidate.key)
          if (!current || ranges[candidate.binding.refreshPolicy] > ranges[current.refreshPolicy])
            typed.set(candidate.key, candidate.binding)
        }
      }
      onVisibleSourceRefsChange?.([...legacy].sort())
      onVisibleBindingsChange?.([...typed.keys()].sort().map(key => typed.get(key)!))
    }
    const elements = [...grid.current.querySelectorAll<HTMLElement>('[data-source-ref],[data-binding-widget]')]
    if (typeof IntersectionObserver === 'undefined' || !elements.length) return publish(elements)
    const observed = new Set<Element>()
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) observed.add(entry.target)
        else observed.delete(entry.target)
      }
      publish(observed)
    })
    for (const element of elements) observer.observe(element)
    return () => observer.disconnect()
  }, [typedBindings, placements, mounted, onVisibleSourceRefsChange, onVisibleBindingsChange])

  const commit = useCallback((next: DashboardDocument) => {
    if (next === dashboard) return false
    let candidate: DashboardDocument
    try { candidate = parseDashboard(next, persistencePolicy) }
    catch { setInvalidEdit(true); return false }
    setInvalidEdit(false)
    setPast((history) => [...history.slice(-49), dashboard])
    setFuture([])
    onChange(candidate)
    return true
  }, [dashboard, onChange, persistencePolicy])

  function undo() {
    const previous = past.at(-1)
    if (!previous) return
    setPast(past.slice(0, -1))
    setFuture([dashboard, ...future])
    onChange({ ...previous, revision: dashboard.revision })
  }

  function redo() {
    const next = future[0]
    if (!next) return
    setPast([...past, dashboard])
    setFuture(future.slice(1))
    onChange({ ...next, revision: dashboard.revision })
  }

  function add(type: string, duplicate?: WidgetInstance) {
    if (atCardLimit) return
    const definition = getWidgetDefinition(type)
    const instance = {
      ...duplicate, id: `widget-${globalThis.crypto.randomUUID()}`, type,
      title: duplicate?.title ?? (definition ? getWidgetText(definition, locale, 'title') : type),
      locked: false,
    }
    if (commit({ ...dashboard, instances: [...dashboard.instances, instance] })) close()
  }

  function remove(id: string) {
    const layouts = Object.fromEntries(Object.entries(dashboard.layouts).map(([key, items]) =>
      [key, Object.fromEntries(Object.entries(items).filter(([item]) => item !== id))]))
    commit({ ...dashboard, instances: dashboard.instances.filter((item) => item.id !== id), layouts })
  }

  function change(widget: WidgetInstance) {
    return commit({ ...dashboard, instances: dashboard.instances.map((item) => item.id === widget.id ? widget : item) })
  }

  function setVisibility(id: string, visible: boolean) {
    const next = { ...placements, [id]: { ...placements[id], visible } }
    const updated = { ...dashboard, layouts: { ...dashboard.layouts, [activeProfile]: next } }
    commit({ ...updated, layouts: { ...updated.layouts, [activeProfile]: layoutEngine.resolve(updated, activeProfile, gridBounds) } })
  }

  function place(id: string, next: GridPlacement) {
    commit(layoutEngine.update(dashboard, activeProfile, id, next, gridBounds))
  }

  function move(event: KeyboardEvent, widget: WidgetInstance) {
    const direction = arrows[event.key]
    if (!direction || !editing || widget.locked) return
    event.preventDefault()
    const [dx, dy] = direction
    const current = placements[widget.id]
    if (event.shiftKey) place(widget.id, { ...current, w: current.w + dx, h: current.h + dy })
    else place(widget.id, { ...current, x: current.x + dx, y: current.y + dy })
  }

  function open(kind: typeof dialog, id?: string) {
    if (kind && document.activeElement instanceof HTMLElement) returnFocus.current = document.activeElement
    setWidgetId(id ?? null)
    setDialog(kind)
  }

  function close() {
    open(null)
    requestAnimationFrame(() => returnFocus.current?.focus())
  }
  const activeWidget = dashboard.instances.find(({ id }) => id === widgetId)
  const observationFor = (item: WidgetInstance): Observation | undefined => {
    const typed = typedBindings.get(item.id)
    return typed ? dataByBinding[typed.key] : item.sourceRef ? dataBySource[item.sourceRef] : undefined
  }
  function settleGrid(_layout: unknown, _before: LayoutItem | null, after: LayoutItem | null) {
    if (after && editing) place(after.i, { x: after.x, y: after.y, w: after.w, h: after.h, visible: true })
  }

  return <ThemeContext.Provider value={resolvedTheme}><section className="dc-surface" data-theme={theme} data-density={density}
    data-appearance-mode={resolvedTheme.mode} data-motion={resolvedTheme.motion} style={resolvedTheme.css as CSSProperties} data-testid="dashboard-surface"
    data-profile={activeProfile} data-editing={String(editing)} data-app-ready={String(mounted)} lang={locale}
    dir={localeDetails[locale].direction} aria-label={dashboard.title}>
    {showToolbar && <div className="dc-toolbar">
      <label className="dc-profile-label"><LayoutGrid size={15} aria-hidden="true"/><span>{labels.profile}</span>
        <select aria-label={labels.profile} value={profile ?? selected} disabled={Boolean(profile)} onChange={(event) => setSelected(event.target.value as LayoutProfile | 'auto')}>
          <option value="auto">{labels.auto}</option>
          {layoutProfiles.map((item) => <option key={item} value={item}>{labels[item]}</option>)}
        </select>
      </label>
      <div className="dc-toolbar-actions">
        {editing && <>
          <Control label={labels.undo} disabled={!past.length} onClick={undo}><Undo2 aria-hidden="true" size={16}/></Control>
          <Control label={labels.redo} disabled={!future.length} onClick={redo}><Redo2 aria-hidden="true" size={16}/></Control>
          <button type="button" className="dc-button dc-primary" aria-label={labels.add} disabled={atCardLimit} onClick={() => open('gallery')}><Plus aria-hidden="true" size={16}/>{labels.add}</button>
        </>}
        <button type="button" className="dc-button" aria-label={editing ? labels.observe : labels.edit} aria-pressed={editing}
          onClick={() => setEditing(!editing)}>{editing ? <Eye aria-hidden="true" size={16}/> : <Pencil aria-hidden="true" size={16}/>}
          {editing ? labels.observe : labels.edit}</button>
      </div>
    </div>}
    {invalidEdit && <p role="alert" className="dc-empty">{labels.issues}</p>}
    {editing && hidden.length > 0 && <div className="dc-hidden" aria-label={labels.hidden}>
      <span>{labels.hidden}</span>
      {hidden.map((widget) => <button type="button" className="dc-button" key={widget.id} aria-label={`${labels.show}: ${widget.title}`} onClick={() => setVisibility(widget.id, true)}>{widget.title}</button>)}
    </div>}
    <div ref={containerRef} className="dc-grid-measure" dir="ltr" aria-label={labels.layout}>
      <div ref={grid}>
        {mounted && <ReactGridLayout width={width} layout={layout} className="dc-grid"
          gridConfig={{ cols: columns, rowHeight: density === 'dense' ? 55 : density === 'compact' ? 57 : 63, margin: [10, 10], containerPadding: [0, 0] }}
          dragConfig={{ enabled: editing, handle: '.dc-drag-handle' }}
          resizeConfig={{ enabled: editing, handles: ['se'] }}
          compactor={noCompactor} onDragStop={settleGrid} onResizeStop={settleGrid}>
          {visible.map((widget) => {
            const observation = observationFor(widget)
            return <div key={widget.id} className="dc-card-cell" data-card-id={widget.id} data-widget-type={widget.type}>
              <article className="dc-card" dir={localeDetails[locale].direction} aria-label={widget.title} data-group={widget.group} data-source-ref={widget.sourceRef} data-binding-widget={widget.binding ? widget.id : undefined}
                data-observation={observation?.quality ?? 'unavailable'}>
                <header className={`dc-card-header${editing && !widget.locked ? ' dc-drag-handle' : ''}`}>
                  {editing && !widget.locked && <button type="button" className="dc-grip" onKeyDown={(event) => move(event, widget)} aria-label={labels.movement}><Grip aria-hidden="true" size={14}/></button>}
                  <h2>{widget.title}{widget.group && <small className="dc-card-group">{widget.group}</small>}</h2>
                  <Control label={labels.expand} onClick={() => open('expand', widget.id)}><Maximize2 aria-hidden="true" size={13}/></Control>
                </header>
                <ScrollableCardContent title={widget.title}>
                  <WidgetView instance={widget} observation={observation} locale={locale} timeZone={timeZone} variant={widgetVariant(placements[widget.id], activeProfile)}/>
                </ScrollableCardContent>
                {editing && <footer className="dc-card-actions">
                  <Control label={labels.configure} onClick={() => open('settings', widget.id)}><Settings2 aria-hidden="true" size={15}/></Control>
                  <Control label={widget.locked ? labels.unlock : labels.lock} onClick={() => change({ ...widget, locked: !widget.locked })}>{widget.locked ? <Lock aria-hidden="true" size={15}/> : <Unlock aria-hidden="true" size={15}/>}</Control>
                  <Control label={labels.duplicate} disabled={atCardLimit} onClick={() => add(widget.type, widget)}><Copy aria-hidden="true" size={15}/></Control>
                  <Control label={labels.hide} onClick={() => setVisibility(widget.id, false)}><Eye aria-hidden="true" size={15}/></Control>
                  <Control label={labels.remove} onClick={() => remove(widget.id)}><Trash2 aria-hidden="true" size={15}/></Control>
                </footer>}
              </article>
            </div>
          })}
        </ReactGridLayout>}
        {mounted && !visible.length && <p className="dc-empty">{labels.noWidgets}</p>}
      </div>
    </div>
    {dialog === 'gallery' && <CardDialog title={labels.gallery} description={labels.galleryHint} closeLabel={labels.close} dismiss={close}
      content={<Gallery locale={locale} labels={labels} onAdd={add}/>}/>}
    {dialog === 'settings' && activeWidget && <CardDialog title={labels.configure} description={labels.settingsHint} closeLabel={labels.close} dismiss={close}
      content={<Settings widget={activeWidget} locale={locale} labels={labels} sources={availableSources} bindingSources={bindingSources}
        bindingLabels={bindingLabels} previewBinding={previewBinding} apply={(updated) => { if (change(updated)) close() }}/>}/>}
    {dialog === 'expand' && activeWidget && <CardDialog title={activeWidget.title} closeLabel={labels.close} dismiss={close}
      content={<div className="dc-expanded"><WidgetView instance={activeWidget} observation={observationFor(activeWidget)} locale={locale} timeZone={timeZone} variant="expanded"/></div>}/>}
  </section></ThemeContext.Provider>
}
