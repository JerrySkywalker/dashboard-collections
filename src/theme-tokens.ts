export const colorRoles = [
  'canvas', 'surface', 'elevated', 'overlay', 'text', 'secondary', 'muted', 'disabled',
  'accent', 'accentInk', 'focus', 'hover', 'pressed', 'border', 'controlBorder',
  'success', 'warning', 'critical', 'stale', 'unknown', 'info', 'violet',
] as const
export type ColorRole = typeof colorRoles[number]
export const componentRoles = [
  'button', 'dialog', 'card', 'chartAxis', 'chartGrid', 'chartTooltip', 'quota',
  'heatmap', 'dag', 'scrollbar', 'nativeShell',
] as const
export type ComponentRole = typeof componentRoles[number]
export type ThemeMode = 'light' | 'dark' | 'oled'
export type Typography = 'system' | 'editorial' | 'mono'
export type PaletteId = 'scientific' | 'pastel' | 'vivid' | 'monochrome'
export type TokenName = 'font' | 'radius' | 'spacing' | 'shadowOpacity' |
  'primitive.canvas' | 'primitive.panel' | 'primitive.accent' | ColorRole | ComponentRole
export type ThemeToken = { $type: 'color' | 'dimension' | 'fontFamily' | 'number'; $value: string | number }
export type ThemeTokens = Partial<Record<TokenName, ThemeToken>>
export type TranslatedName = { en: string; 'zh-CN'?: string; 'zh-TW'?: string; 'ja-JP'?: string }

export interface ThemePack {
  schemaVersion: 1
  id: string
  version: number
  name: TranslatedName
  description?: TranslatedName
  inherits?: 'base'
  defaultMode: ThemeMode
  variants: Partial<Record<ThemeMode, ThemeTokens>>
}

export const fontStacks: Record<Typography, string> = {
  system: 'Inter, "Noto Sans", "Segoe UI", system-ui, sans-serif',
  editorial: 'Georgia, "Yu Mincho", "Songti SC", serif',
  mono: '"Cascadia Mono", "Noto Sans Mono", Consolas, monospace',
}

const alias = (target: TokenName): ThemeToken => ({ $type: 'color', $value: '{' + target + '}' })
const color = (value: string): ThemeToken => ({ $type: 'color', $value: value })
const shared = {
  canvas: alias('primitive.canvas'), surface: alias('primitive.panel'), accent: alias('primitive.accent'),
  button: alias('elevated'), dialog: alias('surface'), card: alias('surface'),
  chartAxis: alias('secondary'), chartGrid: alias('border'), chartTooltip: alias('elevated'),
  quota: alias('accent'), heatmap: alias('info'), dag: alias('secondary'),
  scrollbar: alias('controlBorder'), nativeShell: alias('canvas'),
  focus: alias('accent'), stale: alias('warning'), unknown: alias('muted'),
  radius: { $type: 'dimension', $value: '8px' },
  spacing: { $type: 'dimension', $value: '12px' },
  shadowOpacity: { $type: 'number', $value: .45 },
  font: { $type: 'fontFamily', $value: 'system' },
} satisfies ThemeTokens

const dark = {
  ...shared,
  'primitive.canvas': color('#101114'), 'primitive.panel': color('#181a1f'), 'primitive.accent': color('#8c9eff'),
  elevated: color('#22252c'), overlay: color('#05060a'), text: color('#e4e7ec'), secondary: color('#bdc3cf'),
  muted: color('#a3a9b6'), disabled: color('#9297a4'), accentInk: color('#101735'),
  hover: color('#2a303a'), pressed: color('#353e4e'), border: color('#373d47'), controlBorder: color('#737e90'),
  success: color('#65d3b4'), warning: color('#edc575'), critical: color('#ff9198'), info: color('#85d0f4'), violet: color('#c2acef'),
} satisfies ThemeTokens
const light = {
  ...shared,
  'primitive.canvas': color('#eef1f5'), 'primitive.panel': color('#ffffff'), 'primitive.accent': color('#3a51ba'),
  elevated: color('#e7edf6'), overlay: color('#172131'), text: color('#172131'), secondary: color('#38465a'),
  muted: color('#4b586e'), disabled: color('#546277'), accentInk: color('#ffffff'),
  hover: color('#dce5f1'), pressed: color('#cedaeb'), border: color('#c7d1e0'), controlBorder: color('#68758b'),
  success: color('#14604b'), warning: color('#714d06'), critical: color('#a1263c'), info: color('#165780'), violet: color('#63409b'),
} satisfies ThemeTokens
const oled = {
  ...dark, 'primitive.canvas': color('#000000'), 'primitive.panel': color('#090909'), 'primitive.accent': color('#b1a3f5'),
  elevated: color('#151619'), overlay: color('#000000'), hover: color('#202125'), pressed: color('#292b31'),
  border: color('#303339'), text: color('#dde0e6'),
} satisfies ThemeTokens
export const defaultTokenSets: Readonly<Record<ThemeMode, ThemeTokens>> = { dark, light, oled }

interface Coordinates {
  canvas: string
  panel: string
  accent: string
  ink?: string
}
function colors({ canvas, panel, accent, ink }: Coordinates): ThemeTokens {
  return {
    'primitive.canvas': color(canvas), 'primitive.panel': color(panel), 'primitive.accent': color(accent),
    ...(ink ? { accentInk: color(ink) } : {}),
  }
}
function builtin(id: string, name: TranslatedName, defaultMode: ThemeMode,
  darkColors: Coordinates, lightColors: Coordinates): ThemePack {
  return {
    schemaVersion: 1, id, version: 1, name, defaultMode, inherits: 'base',
    variants: {
      dark: colors(darkColors), light: colors(lightColors),
      oled: colors({ ...darkColors, canvas: '#000000', panel: '#090909' }),
    },
  }
}

export const starterPacks: readonly ThemePack[] = [
  builtin('graphite', { en: 'Graphite', 'zh-CN': '石墨灰', 'zh-TW': '石墨灰', 'ja-JP': 'グラファイト' }, 'dark',
    { canvas: '#101114', panel: '#181a1f', accent: '#8c9eff' }, { canvas: '#eef1f5', panel: '#ffffff', accent: '#3a51ba' }),
  builtin('slate-blue', { en: 'Slate Blue', 'zh-CN': '岩板蓝', 'zh-TW': '岩板藍', 'ja-JP': 'スレートブルー' }, 'dark',
    { canvas: '#0d1522', panel: '#172235', accent: '#80b9f8' }, { canvas: '#e8eff8', panel: '#f8fbff', accent: '#285692' }),
  builtin('porcelain', { en: 'Porcelain', 'zh-CN': '瓷白', 'zh-TW': '瓷白', 'ja-JP': 'ポーセリン' }, 'light',
    { canvas: '#17191f', panel: '#21252f', accent: '#aebdff' }, { canvas: '#edf0f5', panel: '#ffffff', accent: '#3a51ba' }),
  builtin('oled-black', { en: 'OLED Black', 'zh-CN': 'OLED 纯黑', 'zh-TW': 'OLED 純黑', 'ja-JP': 'OLED ブラック' }, 'oled',
    { canvas: '#101014', panel: '#17171f', accent: '#b1a3f5' }, { canvas: '#edeaf4', panel: '#ffffff', accent: '#66469d' }),
  builtin('jade', { en: 'Jade', 'zh-CN': '玉青', 'zh-TW': '玉青', 'ja-JP': 'ジェイド' }, 'dark',
    { canvas: '#091512', panel: '#13231f', accent: '#65d9b3' }, { canvas: '#e7f2ed', panel: '#f7fcfa', accent: '#176350' }),
  builtin('warm-paper', { en: 'Warm Paper', 'zh-CN': '暖纸', 'zh-TW': '暖紙', 'ja-JP': 'ウォームペーパー' }, 'light',
    { canvas: '#1c1717', panel: '#2a2221', accent: '#c9a7f4' }, { canvas: '#f1ede5', panel: '#fffcf6', accent: '#7556a2' }),
]

export interface ChartColors {
  series: readonly string[]
  sequence: readonly string[]
  diverging: readonly string[]
}
const scientific: Record<'light' | 'dark', ChartColors> = {
  dark: {
    series: ['#85c8ff', '#f3ae70', '#78d6b1', '#d1afff', '#ead273', '#f792a4'],
    sequence: ['#273546', '#365778', '#417db4', '#6aa5dd', '#b9e4ff'],
    diverging: ['#f19691', '#b86b78', '#a6aab8', '#5697b8', '#9cddfb'],
  },
  light: {
    series: ['#185b95', '#92511f', '#126852', '#6b3f9c', '#755300', '#a22f4d'],
    sequence: ['#e3eff8', '#bbd8f1', '#81afd6', '#447eaa', '#15517e'],
    diverging: ['#9c3547', '#c06071', '#e5e7ef', '#5196b8', '#246485'],
  },
}
const monochrome: Record<'light' | 'dark', ChartColors> = {
  dark: {
    series: ['#e1e7f0', '#aab5c6', '#8895a8', '#c9d2dd', '#9ca8b7', '#bac4d2'],
    sequence: ['#2b3440', '#4e5b6c', '#748193', '#aab5c6', '#e1e7f0'],
    diverging: ['#e1e7f0', '#9ca8b7', '#3b4654', '#8a97aa', '#c9d2dd'],
  },
  light: {
    series: ['#263242', '#516275', '#58687d', '#394d66', '#475461', '#536074'],
    sequence: ['#edf0f4', '#cad2df', '#a2aec0', '#69788c', '#263242'],
    diverging: ['#263242', '#667489', '#e6ecf1', '#79869a', '#364258'],
  },
}
export const palettes: Record<PaletteId, Record<'light' | 'dark', ChartColors>> = {
  scientific, monochrome,
  pastel: {
    dark: { ...scientific.dark, series: ['#aed7f6', '#f7c5a0', '#aae3d0', '#dfc4f7', '#f1dda2', '#f4b6bc'] },
    light: { ...scientific.light, series: ['#416b8d', '#8d583e', '#31735c', '#765189', '#766026', '#914d59'] },
  },
  vivid: {
    dark: { ...scientific.dark, series: ['#64c4ff', '#ffad52', '#5ee5a4', '#ce9aff', '#f8d84a', '#ff7c91'] },
    light: { ...scientific.light, series: ['#0059ac', '#a64a00', '#086741', '#7928a7', '#765300', '#b01c4b'] },
  },
}
