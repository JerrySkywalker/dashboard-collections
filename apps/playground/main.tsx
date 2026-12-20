import { Copy, Download, LayoutGrid, Monitor, Pencil, Pin, Plus, Trash2, Upload } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { bindingAvailability, bindingKey, type BindingSource, type DataBinding } from '../../src/bindings.js'
import { SourceCenter, type BindingEditorLabels, type BindingPreview } from '../../src/binding-editor.js'
import React from 'react'
import { cloneDashboard, createDashboard, createFixtureDashboard, createFixtureObservations, DashboardSurface, desktopRuntime, fixtureTemplates, layoutProfiles, parseDashboard,
  type DashboardDocument, type DesktopRuntime, type LayoutProfile, type Locale } from '../../src/index.js'
import 'react-grid-layout/css/styles.css'
import '../../src/styles.css'
import '../../src/widgets.css'
import '../../src/ux-modules.css'
import './playground.css'
import { FixturesShowcase } from './fixtures-showcase.js'
import { localeBundle, localeDetails, supportedLocales, testLocales, type LocalePreference } from '../../src/i18n.js'
import { useLocaleMessages, usePreferredLocale } from '../../src/i18n-react.js'
import { appearanceFor, appearanceOverride, defaultAppearanceSettings, parseAppearanceSettings } from '../../src/preferences.js'
import type { AppearanceOverride } from '../../src/theme.js'
import { useResolvedTheme } from '../../src/theme-react.js'
import type { StudioSelection } from '../../src/settings.js'

const ThemeStudio = lazy(() => import('../../src/settings.js').then(module => ({ default: module.ThemeStudio })))

const parameters = new URLSearchParams(location.search)
const themes = ['graphite', 'light', 'amoled', 'system'] as const
const densities = ['comfortable', 'compact', 'dense'] as const
const storageKey = 'dashboard-collections.demo.v1'
const appearanceKey = 'dashboard-collections.appearance.v2'
const localeKey = 'dashboard-collections.locale.v2'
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
const playgroundMessages = localeBundle('dc.playground', { ...labels.en, system: 'System', settings: 'Settings' }, {
  'zh-CN': { ...labels['zh-CN'], system: '跟随系统', settings: '设置' },
}, {
  'zh-TW': () => import('../../src/locales/zh-TW.js').then(module => module.playground),
  'ja-JP': () => import('../../src/locales/ja-JP.js').then(module => module.playground),
})

const bindingCopy: Partial<Record<Locale, Partial<BindingEditorLabels>>> = {
  'zh-CN': { source: '绑定数据源', entity: '实体', metric: '指标', select: '请选择', noBinding: '清除绑定',
    range: '时间范围', aggregation: '聚合', refresh: '刷新', limit: '最多点数', default: '数据源默认',
    manual: '手动', preview: '预览', pending: '读取中…', unavailable: '无法预览', available: '可用',
    denied: '无访问权限', unknown: '未知指标', unsupported: '不支持', 'invalid-query': '不支持的查询',
    fixture: '模拟数据', live: '实时数据源', observed: '已有观测', unobserved: '暂无观测' },
  'zh-TW': { source: '繫結資料來源', entity: '實體', metric: '指標', select: '請選擇', noBinding: '清除繫結',
    range: '時間範圍', aggregation: '彙總', refresh: '重新整理', limit: '最多點數', default: '來源預設',
    manual: '手動', preview: '預覽', pending: '讀取中…', unavailable: '無法預覽', available: '可用',
    denied: '無存取權限', unknown: '未知指標', unsupported: '不支援', 'invalid-query': '不支援的查詢',
    fixture: '模擬資料', live: '即時資料來源', observed: '已有觀測', unobserved: '尚無觀測' },
  'ja-JP': { source: 'データソース', entity: 'エンティティ', metric: '指標', select: '選択', noBinding: '割り当てを解除',
    range: '期間', aggregation: '集計', refresh: '更新', limit: '最大データ点数', default: 'ソースの既定値',
    manual: '手動', preview: 'プレビュー', pending: '読み込み中…', unavailable: 'プレビュー不可', available: '使用可能',
    denied: 'アクセス権限なし', unknown: '不明な指標', unsupported: '未対応', 'invalid-query': '未対応のクエリ',
    fixture: 'サンプルデータ', live: 'ライブデータ', observed: '観測済み', unobserved: '未観測' },
}

const installPage = /\/install\/(?:index\.html)?$/.test(location.pathname)
if (installPage && location.protocol.startsWith('http') && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).catch(() => undefined)
}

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

function App() {
  const [language, setLanguage] = useState<LocalePreference | Locale>(() => {
    try { return allowed(parameters.get('lang'), [...supportedLocales, ...testLocales]) ??
      allowed(localStorage.getItem(localeKey), ['system', ...supportedLocales]) ?? 'en' }
    catch { return 'en' }
  })
  const locale = usePreferredLocale(language)
  const theme = allowed(parameters.get('theme'), themes) ?? 'graphite'
  const density = allowed(parameters.get('density'), densities) ?? 'comfortable'
  const [appearance, setAppearance] = useState(() => {
    if (!parameters.has('theme') && !parameters.has('density')) {
      try {
        const stored = localStorage.getItem(appearanceKey)
        if (stored) return parseAppearanceSettings(stored)
      } catch { /* defaults remain available */ }
    }
    return defaultAppearanceSettings({ theme, density })
  })
  const [studio, setStudio] = useState(false)
  const [showcase, setShowcase] = useState(() => parameters.get('showcase') === '1')
  const [sourceCenter, showSourceCenter] = useState(false)
  const [preview, setPreview] = useState<StudioSelection>()
  const [windowAppearance, setWindowAppearance] = useState<AppearanceOverride>()
  const [deck, setDeck] = useState(() => restore(locale))
  const [action, setAction] = useState<'new' | 'duplicate' | 'rename' | 'remove' | null>(null)
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [native, setNative] = useState<DesktopRuntime>()
  const [pinned, setPinned] = useState(false)
  const upload = useRef<HTMLInputElement>(null)
  const { messages: text } = useLocaleMessages(playgroundMessages, locale)
  const active = deck.pages.find(({ id }) => id === deck.selected) ?? deck.pages[0]
  const prefer = useMemo(() => appearanceFor(appearance, active.id, windowAppearance, preview ? appearanceOverride(preview.preset) : undefined),
    [appearance, active.id, windowAppearance, preview])
  const packs = useMemo(() => preview?.pack ? [...appearance.packs, preview.pack] : appearance.packs, [appearance.packs, preview])
  const resolved = useResolvedTheme(prefer, packs)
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
  const availableBindings: BindingSource[] = useMemo(() => [{
    id: 'playground', label: text.title, version: '1.0', provenance: 'fixture',
    entities: [{ id: 'workspace', label: text.local, metrics: Object.entries(data).flatMap(([id, item]) =>
      item?.model ? [{ id, label: item.model.kind === "metric" ? item.model.label ?? id : id,
        capability: item.model.kind, supported: true, authorized: true, observed: true }] : []) }],
  }], [data, text.title, text.local])
  function fixtureObservation(binding: DataBinding) {
    if (bindingAvailability(binding, availableBindings) !== 'available') return undefined
    const item = data[binding.metric]
    if (!item?.model) return undefined
    return { ...item, sourceId: binding.sourceRef, quality: 'estimated' as const,
      receivedAt: item.receivedAt ?? item.observedAt ?? '2024-01-01T00:00:00.000Z' }
  }
  const boundData = Object.fromEntries(active.instances.flatMap(({ binding }) =>
    binding ? [[bindingKey(binding), fixtureObservation(binding)]] : []))
  const previewBinding: BindingPreview = async (binding, signal) => {
    signal.throwIfAborted()
    const observation = fixtureObservation(binding)
    if (!observation) throw new Error('Fixture read unavailable')
    return { schemaVersion: 1, binding, provenance: 'fixture', sourceVersion: '1.0', observation }
  }

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(deck)) }
    catch { setMessage(text.writeFailed) }
  }, [deck, text.writeFailed])

  useEffect(() => {
    document.documentElement.lang = locale
    document.documentElement.dir = localeDetails[locale].direction
    document.documentElement.dataset.theme = theme
  }, [locale, theme])

  function changeAppearance(selection: StudioSelection, savePreset = false) {
    const next = structuredClone(appearance)
    const pack = selection.pack
    if (pack && !next.packs.some(item => item.id === pack.id && item.version === pack.version)) next.packs.push(pack)
    if (savePreset) next.presets.push(selection.preset)
    else if (selection.scope === 'global') next.global = selection.preset
    else if (selection.scope === 'dashboard') next.dashboards[active.id] = appearanceOverride(selection.preset)
    const valid = parseAppearanceSettings(next)
    localStorage.setItem(appearanceKey, JSON.stringify(valid))
    setAppearance(valid)
    if (!savePreset && selection.scope === 'window') setWindowAppearance(appearanceOverride(selection.preset))
    setPreview(undefined)
  }

  useEffect(() => {
    let live = true
    desktopRuntime().then((adapter) => { if (live) setNative(adapter) }).catch(() => undefined)
    return () => { live = false }
  }, [])

  useEffect(() => {
    if (native && locale !== 'en-XA' && locale !== 'ar-XB') {
      void native.setLocale(locale).catch(() => setMessage(text.nativeFailed))
    }
  }, [native, locale, text.nativeFailed])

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

  if (showcase) {
    return <FixturesShowcase onBack={() => setShowcase(false)} />
  }

  return <main className="dc-app" style={resolved.css as CSSProperties} data-theme={theme}
    data-appearance-mode={resolved.mode} data-testid="playground" data-fixture="synthetic">
    <div className="dc-app-frame">
      <header className="dc-app-header">
        <div className="dc-app-brand"><div className="dc-app-mark"><LayoutGrid size={18} strokeWidth={2.3} aria-hidden="true"/></div><strong>{text.title}</strong></div>
        <div className="dc-app-control-group">
          <label><span className="dc-visually-hidden">{text.language}</span><select aria-label={text.language} value={language} onChange={(event) => {
            const next = event.target.value as LocalePreference
            setLanguage(next)
            try { localStorage.setItem(localeKey, next) } catch { setMessage(text.writeFailed) }
          }}><option value="system">{text.system}</option>{supportedLocales.map(item =>
            <option value={item} key={item}>{localeDetails[item].name}</option>)}
            {testLocales.map(item => language === item && <option value={item} key={item}>{localeDetails[item].name}</option>)}</select></label>
          {!native && !installPage && <a href="install/">{locale === "zh-CN" ? "安装应用" :
            locale === "zh-TW" ? "安裝應用程式" : locale === "ja-JP" ? "アプリをインストール" : "Install app"}</a>}
          <button type="button" onClick={() => setShowcase(true)}>
            {locale === "zh-CN" ? "0.4 通用组件示例" : "0.4 Fixtures"}
          </button>
          <button type="button" aria-expanded={sourceCenter} onClick={() => showSourceCenter(!sourceCenter)}>
            {locale === "zh-CN" ? "数据源中心" : locale === "zh-TW" ? "資料來源中心" :
              locale === "ja-JP" ? "データソース一覧" : "Source Center"}
          </button>
          <button type="button" aria-expanded={studio} onClick={() => { setStudio(!studio); setPreview(undefined) }}>{text.settings}</button>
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
      {studio && <Suspense fallback={null}><ThemeStudio preset={appearanceFor(appearance, active.id, windowAppearance)} locale={locale}
        packs={appearance.packs} presets={appearance.presets} onApply={changeAppearance}
        onSavePreset={selection => changeAppearance(selection, true)} onPreview={setPreview}/></Suspense>}
      {sourceCenter && <SourceCenter sources={availableBindings} labels={bindingCopy[locale]}/>}
      <DashboardSurface bindingSources={availableBindings} bindingLabels={bindingCopy[locale]}
        dataByBinding={boundData} previewBinding={previewBinding} dashboard={active} onChange={update} dataBySource={data} locale={locale} theme={theme} appearance={prefer} themePacks={packs}
        profile={forcedProfile} availableSources={sources}/>
      <footer className="dc-app-footer"><Monitor size={14} aria-hidden="true"/>{native ? text.native : text.local}</footer>
    </div>
  </main>
}

createRoot(document.getElementById('root')!).render(<App/>)
