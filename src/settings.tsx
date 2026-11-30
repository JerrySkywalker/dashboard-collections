import { useId, useMemo, useState, type CSSProperties } from 'react'
import { localeBundle, localeDetails, numberFormatter, type Locale } from './i18n.js'
import { useLocaleMessages } from './i18n-react.js'
import {
  appearanceModes, defaultAppearance, exportAppearancePreset, exportThemePack, meetsContrast,
  paletteIds, parseAppearancePreset, parseThemePack, resolveTheme, starterPacks, themeImportLimit, typographyIds,
  type AppearancePreset, type ThemeMode, type ThemePack, type TranslatedName,
} from './theme.js'
import { useResolvedTheme } from './theme-react.js'

const english = {
  studio: 'Theme Studio', scheme: 'Color scheme', mode: 'Mode', accent: 'Custom accent', accentReset: 'Use scheme accent',
  palette: 'Chart palette', typography: 'Typography', density: 'Density', motion: 'Motion', contrast: 'Contrast',
  scope: 'Apply to', global: 'All dashboards', dashboard: 'Current dashboard', window: 'This window',
  system: 'System', light: 'Light', dark: 'Dark', oled: 'OLED', editorial: 'Editorial', mono: 'Monospace',
  comfortable: 'Comfortable', compact: 'Compact', dense: 'Dense', reduced: 'Reduced', full: 'Full', standard: 'Standard', high: 'High',
  scientific: 'Scientific', pastel: 'Pastel', vivid: 'Vivid', monochrome: 'Monochrome',
  apply: 'Apply theme', choosePreset: 'Saved preset', duplicate: 'Duplicate theme pack', cancel: 'Cancel changes', restore: 'Restore default',
  editName: 'Pack name', editCanvas: 'Canvas', editSurface: 'Card background', editMode: 'Variant to edit',
  presetName: 'Preset name', savePreset: 'Save as preset', download: 'Export preset', downloadPack: 'Export theme pack',
  readFile: 'Import JSON', invalid: 'This theme file or preset is invalid.', conflict: 'This theme ID and version already exist.',
  contrastFail: 'Some text, controls or chart labels do not meet the required contrast.',
  contrastPass: 'Required contrast checks passed.', preview: 'Live preview', requests: 'Requests', fallback: 'This mode uses the Graphite fallback.',
  saved: 'Theme saved.', localeFail: 'Could not load the selected language.',
}
const chinese: Record<keyof typeof english, string> = {
  studio: '主题工作室', scheme: '配色方案', mode: '模式', accent: '自定义强调色', accentReset: '使用方案强调色',
  palette: '图表配色', typography: '字体', density: '密度', motion: '动态效果', contrast: '对比度',
  scope: '应用范围', global: '所有看板', dashboard: '当前看板', window: '此窗口',
  system: '跟随系统', light: '浅色', dark: '深色', oled: 'OLED', editorial: '衬线字体', mono: '等宽字体',
  comfortable: '舒适', compact: '紧凑', dense: '高密度', reduced: '减少', full: '完整', standard: '标准', high: '高',
  scientific: '科学配色', pastel: '柔和', vivid: '鲜明', monochrome: '单色',
  apply: '应用主题', choosePreset: '已保存的预设', duplicate: '复制主题包', cancel: '取消更改', restore: '恢复默认',
  editName: '主题包名称', editCanvas: '画布颜色', editSurface: '卡片背景', editMode: '要编辑的样式',
  presetName: '预设名称', savePreset: '另存为预设', download: '导出预设', downloadPack: '导出主题包',
  readFile: '导入 JSON', invalid: '主题文件或预设无效。', conflict: '相同标识和版本的主题已存在。',
  contrastFail: '部分文字、控件或图表标签未达到对比度要求。',
  contrastPass: '已通过必要的对比度检查。', preview: '实时预览', requests: '请求量', fallback: '此模式使用石墨灰方案。',
  saved: '已保存主题。', localeFail: '无法加载所选语言。',
}
const studioMessages = localeBundle('dc.studio', english, { 'zh-CN': chinese }, {
  'zh-TW': () => import('./locales/studio-zh-TW.js').then(module => module.messages),
  'ja-JP': () => import('./locales/studio-ja-JP.js').then(module => module.messages),
})

export type AppearanceScope = 'global' | 'dashboard' | 'window'
export interface StudioSelection { preset: AppearancePreset; pack?: ThemePack; scope: AppearanceScope }
export interface ThemeStudioProps {
  preset: AppearancePreset
  locale?: Locale
  packs?: readonly ThemePack[]
  presets?: readonly AppearancePreset[]
  onApply: (selection: StudioSelection) => void
  onSavePreset?: (selection: StudioSelection) => void
  onPreview?: (selection?: StudioSelection) => void
}
const noPacks: readonly ThemePack[] = []
const noPresets: readonly AppearancePreset[] = []
const colorLabel = (name: TranslatedName, locale: Locale) => name[locale as keyof TranslatedName] ?? name.en

function download(contents: string, name: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name + '.json'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

export function ThemeStudio({ preset, locale = 'en', packs = noPacks, presets = noPresets, onApply, onSavePreset, onPreview }: ThemeStudioProps) {
  const { messages: t, failed } = useLocaleMessages(studioMessages, locale)
  const id = useId()
  const [draft, setDraft] = useState(preset)
  const [scope, setScope] = useState<AppearanceScope>('global')
  const [pack, setPack] = useState<ThemePack>()
  const [editable, setEditable] = useState(false)
  const [editMode, setEditMode] = useState<ThemeMode>('dark')
  const [presetName, setPresetName] = useState('')
  const [message, setMessage] = useState<'invalid' | 'conflict' | 'saved'>()
  const custom = useMemo(() => pack ? [...packs.filter(item => item.id !== pack.id || item.version !== pack.version), pack] : packs, [pack, packs])
  const resolved = useResolvedTheme(draft, custom)
  const known = [...starterPacks, ...custom]
  const currentPack = known.find(item => item.id === draft.theme.id && item.version === draft.theme.version)
  const allModes = currentPack ? (Object.keys(currentPack.variants) as ThemeMode[]) : []
  const qualifies = !!currentPack && meetsContrast(resolved) &&
    (draft.mode !== 'system' || (['light', 'dark'] as const).every(systemMode => meetsContrast(resolveTheme(draft, { systemMode }, custom))))

  function change(next: AppearancePreset, nextPack = pack, target = scope) {
    setDraft(next)
    setMessage(undefined)
    onPreview?.({ preset: next, pack: nextPack, scope: target })
  }
  function choose(theme: ThemePack) {
    setEditable(false)
    change({ ...draft, theme: { id: theme.id, version: theme.version }, mode: theme.defaultMode })
  }
  function duplicate() {
    if (!currentPack) return
    const copy = { ...structuredClone(currentPack), id: 'custom-' + crypto.randomUUID(), version: 1 }
    setPack(copy)
    setEditable(true)
    setEditMode(copy.defaultMode)
    change({ ...draft, theme: { id: copy.id, version: copy.version } }, copy)
  }
  function changePack(next: ThemePack) {
    try {
      const validated = parseThemePack(next)
      setPack(validated)
      change(draft, validated)
    } catch { setMessage('invalid') }
  }
  function reset() {
    setDraft(preset)
    setPack(undefined)
    setEditable(false)
    setMessage(undefined)
    onPreview?.()
  }
  function apply(saveAs: boolean) {
    if (!qualifies) return
    try {
      const valid = parseAppearancePreset(saveAs ? { ...draft, id: 'preset-' + crypto.randomUUID(), name: presetName.trim() } : draft)
      const selection = { preset: valid, pack: pack === currentPack ? pack : undefined, scope }
      if (saveAs) onSavePreset?.(selection)
      else {
        onApply(selection)
        onPreview?.()
      }
      setMessage('saved')
    } catch { setMessage('invalid') }
  }
  async function importFile(file: File | undefined) {
    if (!file) return
    try {
      if (file.size > themeImportLimit) throw new TypeError('Theme import exceeds its size limit')
      const input: unknown = JSON.parse(await file.text())
      if (input && typeof input === 'object' && Object.hasOwn(input, 'variants')) {
        const imported = parseThemePack(input)
        const existing = known.find(item => item.id === imported.id && item.version === imported.version)
        if (existing && exportThemePack(existing) !== exportThemePack(imported)) {
          setMessage('conflict')
          return
        }
        setEditable(false)
        setPack(existing ? undefined : imported)
        change({ ...draft, theme: { id: imported.id, version: imported.version }, mode: imported.defaultMode }, imported)
      } else {
        const next = parseAppearancePreset(input)
        if (!known.some(item => item.id === next.theme.id && item.version === next.theme.version)) throw new TypeError('Unknown theme')
        const existing = presets.find(item => item.id === next.id)
        if (existing && exportAppearancePreset(existing) !== exportAppearancePreset(next)) {
          setMessage('conflict')
          return
        }
        change(next)
      }
    } catch { setMessage('invalid') }
  }

  const labels = (items: readonly (keyof typeof t)[]) => items.map(item => <option value={item} key={item}>{t[item]}</option>)
  return <section className="dc-theme-studio dc-surface" lang={locale} dir={localeDetails[locale].direction} aria-labelledby={id}
    style={resolved.css as CSSProperties} data-appearance-mode={resolved.mode} data-motion={resolved.motion}>
    <h2 id={id}>{t.studio}</h2>
    {failed && <p role="alert">{t.localeFail}</p>}
    <fieldset className="dc-theme-packs"><legend>{t.scheme}</legend>
      {known.map(item => {
        const sample = resolveTheme({ ...defaultAppearance, mode: item.defaultMode, theme: { id: item.id, version: item.version } }, {}, custom)
        return <button key={item.id + ':' + item.version} aria-pressed={currentPack === item} type="button" className="dc-button"
          style={sample.css as CSSProperties} onClick={() => choose(item)}>
          <i aria-hidden="true"/>{colorLabel(item.name, locale)}
        </button>
      })}
    </fieldset>
    <div className="dc-theme-fields">
      <label>{t.mode}<select value={draft.mode} onChange={event => change({ ...draft, mode: event.target.value as AppearancePreset['mode'] })}>
        {labels(appearanceModes)}
      </select></label>
      <label>{t.accent}<input type="color" value={draft.accent ?? resolved.css['--dc-accent']}
        onChange={event => change({ ...draft, accent: event.target.value })}/></label>
      <label>{t.palette}<select value={draft.chartPalette.id} onChange={event => change({ ...draft,
        chartPalette: { id: event.target.value as AppearancePreset['chartPalette']['id'], version: 1 },
      })}>{labels(paletteIds)}</select></label>
      <label>{t.typography}<select value={draft.typography} onChange={event => change({ ...draft, typography: event.target.value as AppearancePreset['typography'] })}>
        {labels(typographyIds)}
      </select></label>
      <label>{t.density}<select value={draft.density} onChange={event => change({ ...draft, density: event.target.value as AppearancePreset['density'] })}>
        {labels(['comfortable', 'compact', 'dense'])}
      </select></label>
      <label>{t.motion}<select value={draft.motion} onChange={event => change({ ...draft, motion: event.target.value as AppearancePreset['motion'] })}>
        {labels(['system', 'reduced', 'full'])}
      </select></label>
      <label>{t.contrast}<select value={draft.contrast} onChange={event => change({ ...draft, contrast: event.target.value as AppearancePreset['contrast'] })}>
        {labels(['standard', 'high'])}
      </select></label>
      <label>{t.scope}<select value={scope} onChange={event => {
        const next = event.target.value as AppearanceScope
        setScope(next)
        change(draft, pack, next)
      }}>{labels(['global', 'dashboard', 'window'])}</select></label>
      {presets.length > 0 && <label>{t.choosePreset}<select value={presets.some(item => item.id === draft.id) ? draft.id : ''}
        onChange={event => {
          const selected = presets.find(item => item.id === event.target.value)
          if (selected) change(selected)
        }}><option value="" disabled>{t.choosePreset}</option>
        {presets.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>}
    </div>
    {editable && pack && currentPack === pack && <fieldset className="dc-theme-fields">
      <label>{t.editName}<input value={pack.name.en} maxLength={80} onChange={event => changePack({ ...pack, name: { ...pack.name, en: event.target.value } })}/></label>
      <label>{t.editMode}<select value={editMode} onChange={event => setEditMode(event.target.value as ThemeMode)}>{labels(allModes)}</select></label>
      {(['primitive.canvas', 'primitive.panel'] as const).map(key => {
        const preview = resolveTheme({ ...draft, mode: editMode }, {}, custom)
        return <label key={key}>{key === 'primitive.canvas' ? t.editCanvas : t.editSurface}
          <input type="color" disabled={editMode === 'oled' && key === 'primitive.canvas'}
            value={preview.css[key === 'primitive.canvas' ? '--dc-canvas' : '--dc-panel']} onChange={event => changePack({
              ...pack, variants: { ...pack.variants, [editMode]: { ...pack.variants[editMode], [key]: { $type: 'color', $value: event.target.value } } },
            })}/></label>
      })}
    </fieldset>}
    <figure className="dc-theme-preview">
      <figcaption>{t.preview} · {t.requests}</figcaption>
      <strong>{numberFormatter(locale).format(18436)}</strong>
      <svg width="132" height="38" viewBox="0 0 132 38" aria-hidden="true">
        <polyline points="1,32 22,18 44,22 65,7 87,15 110,9 131,1" stroke={resolved.chart.series[0]} strokeWidth="2" fill="none"/>
      </svg>
    </figure>
    {resolved.fallback && <p role="status">{t.fallback}</p>}
    <p role={qualifies ? 'status' : 'alert'}>{qualifies ? t.contrastPass : t.contrastFail}</p>
    {message && <p role={message === 'saved' ? 'status' : 'alert'}>{t[message]}</p>}
    <div className="dc-theme-actions">
      <button type="button" className="dc-button dc-primary" disabled={!qualifies} onClick={() => apply(false)}>{t.apply}</button>
      <button type="button" className="dc-button" onClick={reset}>{t.cancel}</button>
      <button type="button" className="dc-button" onClick={() => change(defaultAppearance)}>{t.restore}</button>
      <button type="button" className="dc-button" disabled={!currentPack} onClick={duplicate}>{t.duplicate}</button>
      <button type="button" className="dc-button" disabled={!draft.accent} onClick={() => {
        const { accent: _accent, ...next } = draft
        change(next)
      }}>{t.accentReset}</button>
      <button type="button" className="dc-button" onClick={() => download(exportAppearancePreset(draft), draft.id)}>{t.download}</button>
      <button type="button" className="dc-button" disabled={!currentPack} onClick={() => { if (currentPack) download(exportThemePack(currentPack), currentPack.id) }}>{t.downloadPack}</button>
      <label className="dc-theme-upload">{t.readFile}<input type="file" accept=".json,application/json" onChange={event => {
        void importFile(event.target.files?.[0])
        event.target.value = ''
      }}/></label>
    </div>
    {onSavePreset && <form className="dc-theme-fields" onSubmit={event => { event.preventDefault(); apply(true) }}>
      <label>{t.presetName}<input value={presetName} maxLength={80} required onChange={event => setPresetName(event.target.value)}/></label>
      <button className="dc-button" disabled={!qualifies || !presetName.trim()}>{t.savePreset}</button>
    </form>}
  </section>
}
