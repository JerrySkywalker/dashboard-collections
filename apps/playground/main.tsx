import { Copy, Download, LayoutGrid, Monitor, Pencil, Pin, Plus, Trash2, Upload } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import React from 'react'
import { cloneDashboard, createDashboard, createFixtureDashboard, createFixtureObservations, DashboardSurface, desktopRuntime, fixtureTemplates, layoutProfiles, parseDashboard,
  type DashboardDocument, type Density, type DesktopRuntime, type FixtureTemplate, type LayoutProfile, type Locale, type Theme } from '../../src/index.js'
import 'react-grid-layout/css/styles.css'
import '../../src/styles.css'
import '../../src/widgets.css'
import './playground.css'

const parameters = new URLSearchParams(location.search)
const themes = ['graphite', 'light', 'amoled', 'system'] as const
const densities = ['comfortable', 'compact', 'dense'] as const
const storageKey = 'dashboard-collections.demo.v1'
const allowed = <T extends string,>(value: string | null, values: readonly T[]): T | undefined => values.find((item) => item === value)
const labels = {
  en: { title: 'Dashboard Collections', fixture: 'Synthetic data', local: 'Local workspace', theme: 'Theme', density: 'Density', language: 'Language',
    dashboards: 'Dashboard', pages: 'Manage dashboards', new: 'New dashboard', duplicate: 'Duplicate dashboard', rename: 'Rename dashboard',
    remove: 'Delete dashboard', export: 'Export JSON', import: 'Import JSON', titleField: 'Dashboard title', apply: 'Apply', cancel: 'Cancel',
    invalid: 'Could not import that dashboard.', writeFailed: 'Local storage is unavailable.', native: 'Desktop session', pin: 'Always on top',
    unpin: 'Turn off always on top', nativeFailed: 'Desktop preference could not be changed.', none: 'No dashboards',
  },
  'zh-CN': { title: 'Dashboard Collections', fixture: '模拟数据', local: '本地工作区', theme: '主题', density: '密度', language: '语言',
    dashboards: '看板', pages: '管理看板', new: '新建看板', duplicate: '复制看板', rename: '重命名看板', remove: '删除看板',
    export: '导出 JSON', import: '导入 JSON', titleField: '看板标题', apply: '应用', cancel: '取消', invalid: '无法导入此看板。',
    writeFailed: '本地存储不可用。', native: '桌面会话', pin: '窗口置顶', unpin: '取消窗口置顶', nativeFailed: '无法更改桌面偏好。', none: '没有看板',
  },
} as const
const themeNames = { graphite: 'Graphite', light: 'Light', amoled: 'AMOLED', system: 'System' }
const themeNamesZh = { graphite: '石墨', light: '浅色', amoled: '纯黑', system: '系统' }
const densityNames = { comfortable: 'Comfortable', compact: 'Compact', dense: 'Dense' }
const densityNamesZh = { comfortable: '舒适', compact: '紧凑', dense: '高密度' }

interface Deck { pages: DashboardDocument[]; selected: string }
function fresh(locale: Locale): Deck {
  return { selected: allowed(parameters.get('template'), fixtureTemplates) ?? 'operations', pages: fixtureTemplates.map((id) => createFixtureDashboard(id, locale)) }
}

function restore(locale: Locale): Deck {
  if (parameters.has('template') || parameters.has('state')) return fresh(locale)
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) {
      const stored = JSON.parse(raw) as Deck
      if (Array.isArray(stored.pages) && stored.pages.length >= 1 && stored.pages.length <= 40) {
        const pages = stored.pages.map(parseDashboard)
        if (pages.some(({ id }) => id === stored.selected) && new Set(pages.map(({ id }) => id)).size === pages.length) return { ...stored, pages }
      }
    }
  } catch { /* corrupt or disabled demo storage uses the fixture deck */ }
  return fresh(locale)
}

function localizeDashboard(page: DashboardDocument, next: Locale): DashboardDocument {
  if (!fixtureTemplates.includes(page.id as FixtureTemplate)) return page
  const original = createFixtureDashboard(page.id as FixtureTemplate, next === 'en' ? 'zh-CN' : 'en')
  const translation = createFixtureDashboard(page.id as FixtureTemplate, next)
  return {
    ...page, title: page.title === original.title ? translation.title : page.title,
    instances: page.instances.map((widget) => {
      const originalTitle = original.instances.find(({ id }) => id === widget.id)?.title
      const translated = translation.instances.find(({ id }) => id === widget.id)?.title
      return originalTitle === widget.title && translated ? { ...widget, title: translated } : widget
    }),
  }
}

function App() {
  const [locale, setLocale] = useState<Locale>(allowed(parameters.get('lang'), ['en', 'zh-CN'] as const) ?? 'en')
  const [theme, setTheme] = useState<Theme>(allowed(parameters.get('theme'), themes) ?? 'graphite')
  const [density, setDensity] = useState<Density>(allowed(parameters.get('density'), densities) ?? 'comfortable')
  const [deck, setDeck] = useState(() => restore(locale))
  const [action, setAction] = useState<'new' | 'duplicate' | 'rename' | 'remove' | null>(null)
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [native, setNative] = useState<DesktopRuntime>()
  const [pinned, setPinned] = useState(false)
  const upload = useRef<HTMLInputElement>(null)
  const text = labels[locale]
  const isZh = locale === 'zh-CN'
  const active = deck.pages.find(({ id }) => id === deck.selected) ?? deck.pages[0]
  const forcedProfile: LayoutProfile | undefined = allowed(parameters.get('profile'), layoutProfiles)
  const data = useMemo(() => {
    const candidate = createFixtureObservations(locale)
    const state = parameters.get('state')
    if (state === 'error') candidate.trend = { sourceId: 'trend', quality: 'unavailable', issue: { code: 'fixture-error' } }
    if (state === 'empty') candidate.trend = { sourceId: 'trend', quality: 'measured', model: { kind: 'series', unit: 'requests', series: [] } }
    if (state === 'unsupported') candidate.trend = { sourceId: 'trend', quality: 'unsupported' }
    return candidate
  }, [locale])
  const sources = Object.keys(data).map((id) => ({ id, label: id }))

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(deck)) }
    catch { setMessage(labels[locale].writeFailed) }
  }, [deck, locale])

  useEffect(() => {
    document.documentElement.lang = locale
    document.documentElement.dataset.theme = theme
  }, [locale, theme])

  useEffect(() => {
    let live = true
    desktopRuntime().then((adapter) => { if (live) setNative(adapter) }).catch(() => undefined)
    return () => { live = false }
  }, [])

  function update(next: DashboardDocument) {
    setDeck((old) => ({ ...old, pages: old.pages.map((page) => page.id === next.id ? next : page) }))
  }

  function exportPage() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(active, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `${active.id}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function importPage(file: File) {
    try {
      const imported = parseDashboard(await file.text())
      const page = cloneDashboard(imported, `dashboard-${crypto.randomUUID()}`)
      setDeck((old) => ({ selected: page.id, pages: [...old.pages, page] }))
      setMessage('')
    } catch { setMessage(text.invalid) }
    finally { if (upload.current) upload.current.value = '' }
  }

  function selectAction(value: typeof action) {
    setAction(value)
    setTitle(value === 'rename' || value === 'duplicate' ? active.title : '')
  }

  function act(event: FormEvent) {
    event.preventDefault()
    const name = title.trim()
    if (action !== 'remove' && !name) return
    if (action === 'rename') update({ ...active, title: name })
    if (action === 'remove') setDeck((old) => {
      const pages = old.pages.filter(({ id }) => id !== active.id)
      return pages.length ? { selected: pages[0].id, pages } : old
    })
    if (action === 'new' || action === 'duplicate') {
      const id = `dashboard-${crypto.randomUUID()}`
      const page = action === 'new' ? createDashboard(id, name) : cloneDashboard(active, id, name)
      setDeck((old) => ({ selected: id, pages: [...old.pages, page] }))
    }
    selectAction(null)
  }

  return <main className="dc-app" data-theme={theme} data-testid="playground" data-fixture="synthetic">
    <div className="dc-app-frame">
      <header className="dc-app-header">
        <div className="dc-app-brand"><div className="dc-app-mark"><LayoutGrid size={18} strokeWidth={2.3} aria-hidden="true"/></div><strong>{text.title}</strong></div>
        <div className="dc-app-control-group">
          <label><span>{text.theme}</span><select aria-label={text.theme} value={theme} onChange={(event) => setTheme(event.target.value as Theme)}>
            {themes.map((item) => <option key={item} value={item}>{(isZh ? themeNamesZh : themeNames)[item]}</option>)}</select></label>
          <label><span>{text.density}</span><select aria-label={text.density} value={density} onChange={(event) => setDensity(event.target.value as Density)}>
            {densities.map((item) => <option key={item} value={item}>{(isZh ? densityNamesZh : densityNames)[item]}</option>)}</select></label>
          <label><span className="dc-visually-hidden">{text.language}</span><select aria-label={text.language} value={locale} onChange={(event) => {
            const next = event.target.value as Locale
            setLocale(next)
            setDeck((old) => ({ ...old, pages: old.pages.map((page) => localizeDashboard(page, next)) }))
          }}><option value="en">English</option><option value="zh-CN">简体中文</option></select></label>
          {native && <button aria-label={pinned ? text.unpin : text.pin} title={pinned ? text.unpin : text.pin} aria-pressed={pinned}
            onClick={() => native.setAlwaysOnTop(!pinned).then(() => setPinned(!pinned)).catch(() => setMessage(text.nativeFailed))}><Pin size={15} aria-hidden="true"/></button>}
        </div>
      </header>
      <section className="dc-page-heading">
        <div><p className="dc-fixture-marker"><span aria-hidden="true"/>{text.fixture}</p><h1>{active.title}</h1></div>
        <div className="dc-app-control-group dc-page-controls">
          <label><span className="dc-visually-hidden">{text.dashboards}</span><select aria-label={text.dashboards} value={active.id}
            onChange={(event) => { setDeck({ ...deck, selected: event.target.value }); setAction(null) }}>
            {deck.pages.map((page) => <option key={page.id} value={page.id}>{page.title}</option>)}
          </select></label>
          <details className="dc-actions-menu">
            <summary aria-label={text.pages} title={text.pages}>···</summary>
            <div>
              <button onClick={() => selectAction('new')} disabled={deck.pages.length >= 40}><Plus size={15} aria-hidden="true"/>{text.new}</button>
              <button onClick={() => selectAction('duplicate')} disabled={deck.pages.length >= 40}><Copy size={15} aria-hidden="true"/>{text.duplicate}</button>
              <button onClick={() => selectAction('rename')}><Pencil size={15} aria-hidden="true"/>{text.rename}</button>
              <button onClick={() => selectAction('remove')} disabled={deck.pages.length <= 1}><Trash2 size={15} aria-hidden="true"/>{text.remove}</button>
              <button onClick={exportPage}><Download size={15} aria-hidden="true"/>{text.export}</button>
              <button onClick={() => upload.current?.click()} disabled={deck.pages.length >= 40}><Upload size={15} aria-hidden="true"/>{text.import}</button>
            </div>
          </details>
          <input ref={upload} hidden type="file" accept=".json,application/json" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importPage(file) }}/>
        </div>
      </section>
      {action && <form className="dc-page-form" onSubmit={act}>
        {action === 'remove' ? <strong>{text.remove} · {active.title}</strong> : <label>{text.titleField}
          <input autoFocus required value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)}/>
        </label>}
        <button type="submit">{text.apply}</button><button type="button" onClick={() => selectAction(null)}>{text.cancel}</button>
      </form>}
      {message && <p className="dc-playground-error" role="alert">{message}</p>}
      <DashboardSurface dashboard={active} onChange={update} dataBySource={data} locale={locale} theme={theme} density={density}
        profile={forcedProfile} availableSources={sources}/>
      <footer className="dc-app-footer"><Monitor size={14} aria-hidden="true"/>{native ? text.native : text.local}</footer>
    </div>
  </main>
}

createRoot(document.getElementById('root')!).render(<App/>)
