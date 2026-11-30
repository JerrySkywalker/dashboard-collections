import type { Density, Theme } from './contracts.js'
import {
  colorRoles, componentRoles, defaultTokenSets, fontStacks, palettes, starterPacks,
  type ChartColors, type PaletteId, type ThemeMode, type ThemePack, type ThemeToken,
  type ThemeTokens, type TokenName, type TranslatedName, type Typography,
} from './theme-tokens.js'

export { starterPacks }
export type { ChartColors, PaletteId, ThemeMode, ThemePack, ThemeTokens, TokenName, TranslatedName, Typography }
export const appearanceModes = ['light', 'dark', 'oled', 'system'] as const
export const paletteIds = ['scientific', 'pastel', 'vivid', 'monochrome'] as const
export const typographyIds = ['system', 'editorial', 'mono'] as const
export const themeImportLimit = 64 * 1024

export type AppearanceMode = typeof appearanceModes[number]
export interface AppearancePreset {
  schemaVersion: 1
  id: string
  name: string
  theme: { id: string; version: number }
  mode: AppearanceMode
  accent?: string
  chartPalette: { id: PaletteId; version: 1 }
  typography: Typography
  density: Density
  motion: 'system' | 'reduced' | 'full'
  contrast: 'standard' | 'high'
}
export type AppearanceOverride = Partial<Omit<AppearancePreset, 'schemaVersion' | 'id' | 'name' | 'accent'>> & { accent?: string | null }
export const defaultAppearance: Readonly<AppearancePreset> = Object.freeze({
  schemaVersion: 1, id: 'default', name: 'Default',
  theme: Object.freeze({ id: 'graphite', version: 1 }),
  mode: 'dark', chartPalette: Object.freeze({ id: 'scientific', version: 1 }),
  typography: 'system', density: 'comfortable', motion: 'system', contrast: 'standard',
})

const own = Object.hasOwn
const forbiddenKeys = new Set(['__proto__', 'constructor', 'prototype'])
const hex = /^#[0-9a-f]{6}$/i
const tokenNames: readonly TokenName[] = [
  'primitive.canvas', 'primitive.panel', 'primitive.accent', ...colorRoles, ...componentRoles,
  'font', 'radius', 'spacing', 'shadowOpacity',
]
const allowedTokens = new Set<string>(tokenNames)
const variantNames = ['light', 'dark', 'oled'] as const
const densityIds = ['comfortable', 'compact', 'dense'] as const
const idPattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

function reject(code: string): never { throw new TypeError('Invalid theme: ' + code) }

function record(value: unknown, permitted?: readonly string[]): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return reject('expected object')
  const proto = Object.getPrototypeOf(value)
  if (proto !== Object.prototype && proto !== null) return reject('unexpected object prototype')
  const fields = Reflect.ownKeys(value)
  if (fields.length > tokenNames.length || fields.some(key => typeof key !== 'string' || forbiddenKeys.has(key) ||
    (permitted && !permitted.includes(key)) || !('value' in Object.getOwnPropertyDescriptor(value, key)!))) {
    return reject('unexpected object field')
  }
  return value as Record<string, unknown>
}
function read(input: unknown): unknown {
  if (typeof input !== 'string') return input
  if (input.length > themeImportLimit || new TextEncoder().encode(input).byteLength > themeImportLimit) return reject('byte limit')
  try { return JSON.parse(input) } catch { return reject('malformed JSON') }
}
function oneOf<T extends string>(value: unknown, choices: readonly T[]): T {
  if (!choices.some(choice => choice === value)) return reject('unknown option')
  return value as T
}
function identifier(value: unknown): string {
  if (typeof value !== 'string' || value.length > 48 || !idPattern.test(value) || forbiddenKeys.has(value)) return reject('identifier')
  return value
}
function version(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 9999) return reject('version')
  return value
}
function readable(value: unknown, length: number): string {
  if (typeof value !== 'string' || value.length > length || !value.trim() ||
    /[<>\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value) ||
    /https?:\/\/|url\s*\(|@import|-----BEGIN |(?:gh[psor]_|github_pat_|sk-)[A-Za-z0-9_-]{12,}/i.test(value)) return reject('display text')
  return value
}
function translated(value: unknown, length: number): TranslatedName {
  const text = record(value, ['en', 'zh-CN', 'zh-TW', 'ja-JP'])
  return { ...Object.fromEntries(Object.entries(text).map(([key, value]) => [key, readable(value, length)])),
    en: readable(text.en, length) }
}
function color(value: unknown): string {
  if (typeof value !== 'string' || !hex.test(value)) return reject('expected six-digit sRGB color')
  return value.toLowerCase()
}
function tokenType(name: TokenName): ThemeToken['$type'] {
  if (name === 'font') return 'fontFamily'
  if (name === 'radius' || name === 'spacing') return 'dimension'
  return name === 'shadowOpacity' ? 'number' : 'color'
}
function reference(value: unknown): TokenName | undefined {
  if (typeof value !== 'string' || !/^\{[A-Za-z.]+\}$/.test(value)) return undefined
  const target = value.slice(1, -1)
  if (!allowedTokens.has(target)) return reject('dangling token reference')
  return target as TokenName
}
function readToken(name: TokenName, value: unknown): ThemeToken {
  const fields = record(value, ['$type', '$value'])
  const $type = tokenType(name)
  if (fields.$type !== $type) return reject('token type')
  const target = reference(fields.$value)
  if (target) {
    if (tokenType(target) !== $type) return reject('token reference type')
    return { $type, $value: '{' + target + '}' }
  }
  if ($type === 'color') return { $type, $value: color(fields.$value) }
  if ($type === 'fontFamily') return { $type, $value: oneOf(fields.$value, typographyIds) }
  if ($type === 'dimension' && typeof fields.$value === 'string' && /^(?:[0-9]|[12][0-9]|3[0-2])px$/.test(fields.$value)) {
    return { $type, $value: fields.$value }
  }
  if ($type === 'number' && typeof fields.$value === 'number' && Number.isFinite(fields.$value) && fields.$value >= 0 && fields.$value <= .8) {
    return { $type, $value: fields.$value }
  }
  return reject('token bounds')
}

function resolveTokens(tokens: ThemeTokens): Record<TokenName, string> {
  const resolved = new Map<TokenName, string>()
  const visiting = new Set<TokenName>()
  function visit(name: TokenName): string {
    if (resolved.has(name)) return resolved.get(name)!
    if (visiting.has(name)) return reject('cyclic token reference')
    const token = tokens[name]
    if (!token) return reject('missing token: ' + name)
    visiting.add(name)
    const target = reference(token.$value)
    const result = target ? visit(target) : String(token.$value)
    visiting.delete(name)
    resolved.set(name, result)
    return result
  }
  return Object.fromEntries(tokenNames.map(name => [name, visit(name)])) as Record<TokenName, string>
}

export function parseThemePack(input: unknown): ThemePack {
  const fields = record(read(input), ['schemaVersion', 'id', 'version', 'name', 'description', 'inherits', 'defaultMode', 'variants'])
  if (fields.schemaVersion !== 1) return reject('theme pack schema version')
  if (fields.inherits !== undefined && fields.inherits !== 'base') return reject('inheritance')
  const defaultMode = oneOf(fields.defaultMode, variantNames)
  const variants: ThemePack['variants'] = {}
  const raw = record(fields.variants, variantNames)
  if (!own(raw, defaultMode)) return reject('missing default variant')
  for (const mode of variantNames) {
    if (!own(raw, mode)) continue
    const tokens = record(raw[mode], tokenNames)
    variants[mode] = Object.fromEntries(Object.entries(tokens).map(([key, value]) => [
      key, readToken(key as TokenName, value),
    ]))
    const resolved = resolveTokens({ ...(fields.inherits === 'base' ? defaultTokenSets[mode] : {}), ...variants[mode] })
    if (mode === 'oled' && resolved.canvas !== '#000000') return reject('OLED canvas must be pure black')
  }
  return {
    schemaVersion: 1, id: identifier(fields.id), version: version(fields.version), name: translated(fields.name, 80),
    ...(fields.description === undefined ? {} : { description: translated(fields.description, 320) }),
    ...(fields.inherits === 'base' ? { inherits: fields.inherits } : {}),
    defaultMode, variants,
  }
}

const overrideKeys = ['theme', 'mode', 'accent', 'chartPalette', 'typography', 'density', 'motion', 'contrast'] as const
export function parseAppearanceOverride(input: unknown): AppearanceOverride {
  const raw = record(input, overrideKeys)
  const result: AppearanceOverride = {}
  if (own(raw, 'theme')) {
    const theme = record(raw.theme, ['id', 'version'])
    result.theme = { id: identifier(theme.id), version: version(theme.version) }
  }
  if (own(raw, 'mode')) result.mode = oneOf(raw.mode, appearanceModes)
  if (own(raw, 'accent')) result.accent = raw.accent === null ? null : color(raw.accent)
  if (own(raw, 'chartPalette')) {
    const palette = record(raw.chartPalette, ['id', 'version'])
    if (palette.version !== 1) return reject('chart palette version')
    result.chartPalette = { id: oneOf(palette.id, paletteIds), version: 1 }
  }
  if (own(raw, 'typography')) result.typography = oneOf(raw.typography, typographyIds)
  if (own(raw, 'density')) result.density = oneOf(raw.density, densityIds)
  if (own(raw, 'motion')) result.motion = oneOf(raw.motion, ['system', 'reduced', 'full'] as const)
  if (own(raw, 'contrast')) result.contrast = oneOf(raw.contrast, ['standard', 'high'] as const)
  return result
}

export function parseAppearancePreset(input: unknown): AppearancePreset {
  const fields = record(read(input), ['schemaVersion', 'id', 'name', ...overrideKeys])
  if (fields.schemaVersion !== 1) return reject('appearance preset schema version')
  const { schemaVersion: _schema, id, name, ...overrides } = fields
  const patch = parseAppearanceOverride(overrides)
  if (overrideKeys.some(key => key !== 'accent' && !own(patch, key))) return reject('incomplete appearance preset')
  const { accent, ...safePatch } = patch
  if (accent === null) return reject('preset accent')
  return { ...defaultAppearance, ...safePatch, ...(accent ? { accent } : {}), id: identifier(id), name: readable(name, 80) }
}

export function migrateAppearance(theme: Theme, density: Density = 'comfortable'): AppearancePreset {
  if (theme === 'light') return { ...defaultAppearance, mode: 'light', density }
  if (theme === 'amoled') return { ...defaultAppearance, mode: 'oled', theme: { id: 'oled-black', version: 1 }, density }
  return { ...defaultAppearance, mode: theme === 'system' ? 'system' : 'dark', density }
}

export function composeAppearance(global?: AppearancePreset, dashboard?: AppearanceOverride,
  local?: AppearanceOverride, preview?: AppearanceOverride): AppearancePreset {
  const { accent, ...result } = { ...defaultAppearance, ...global, ...dashboard, ...local, ...preview }
  return accent ? { ...result, accent } : result
}

function canonical(value: unknown): unknown {
  if (typeof value !== 'object' || value === null) return value
  if (Array.isArray(value)) return value.map(canonical)
  return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([key, value]) => [key, canonical(value)]))
}
export function exportThemePack(pack: ThemePack): string {
  return JSON.stringify(canonical(parseThemePack(pack)), null, 2) + '\n'
}
export function exportAppearancePreset(preset: AppearancePreset): string {
  return JSON.stringify(canonical(parseAppearancePreset(preset)), null, 2) + '\n'
}

function luminance(color: string): number {
  const channels = [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16) / 255)
    .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
  return .2126 * channels[0]! + .7152 * channels[1]! + .0722 * channels[2]!
}
export function contrastRatio(first: string, second: string): number {
  const [a, b] = [luminance(color(first)), luminance(color(second))]
  return (Math.max(a!, b!) + .05) / (Math.min(a!, b!) + .05)
}
export interface ContrastPair { foreground: TokenName; background: TokenName; minimum: number; ratio: number }
const contrastPairs: readonly [TokenName, TokenName, number][] = [
  ['text', 'canvas', 4.5], ['text', 'surface', 4.5], ['text', 'elevated', 4.5],
  ['secondary', 'surface', 4.5], ['muted', 'surface', 4.5], ['muted', 'elevated', 4.5],
  ['accent', 'surface', 4.5], ['accentInk', 'accent', 4.5], ['focus', 'surface', 3],
  ['controlBorder', 'button', 3], ['chartAxis', 'card', 4.5], ['text', 'chartTooltip', 4.5],
  ['success', 'surface', 4.5], ['warning', 'surface', 4.5], ['critical', 'surface', 4.5],
  ['stale', 'surface', 4.5], ['unknown', 'surface', 4.5],
]

export interface ResolvedTheme {
  pack: ThemePack
  mode: ThemeMode
  fallback: boolean
  density: Density
  motion: 'full' | 'reduced'
  css: Record<string, string>
  chart: ChartColors & { axis: string; grid: string; tooltip: string; text: string; surface: string }
  contrast: readonly ContrastPair[]
}
export interface ThemeEnvironment { systemMode?: 'light' | 'dark'; reducedMotion?: boolean }

export function resolveTheme(preset: AppearancePreset = defaultAppearance, environment: ThemeEnvironment = {},
  custom: readonly ThemePack[] = []): ResolvedTheme {
  const valid = parseAppearancePreset(preset)
  const mode = valid.mode === 'system' ? environment.systemMode ?? 'dark' : valid.mode
  const builtin = starterPacks.find(pack => pack.id === valid.theme.id && pack.version === valid.theme.version)
  const supplied = builtin ?? custom.find(pack => pack.id === valid.theme.id && pack.version === valid.theme.version)
  const pack = parseThemePack(supplied?.variants[mode] ? supplied : starterPacks[0])
  const tokens: ThemeTokens = { ...(pack.inherits === 'base' ? defaultTokenSets[mode] : {}), ...pack.variants[mode] }
  if (valid.accent) {
    tokens.accent = { $type: 'color', $value: valid.accent }
    tokens.accentInk = { $type: 'color', $value: contrastRatio(valid.accent, '#000000') >= 4.5 ? '#000000' : '#ffffff' }
  }
  if (valid.contrast === 'high') tokens.controlBorder = { $type: 'color', $value: '{text}' }
  const resolved = resolveTokens(tokens)
  const motion = mode === 'oled' || valid.motion === 'reduced' || environment.reducedMotion ? 'reduced' : 'full'
  const css: Record<string, string> = {
    'colorScheme': mode === 'light' ? 'light' : 'dark',
    '--dc-panel': resolved.surface, '--dc-blue': resolved.info, '--dc-font': fontStacks[valid.typography],
    '--dc-radius': resolved.radius, '--dc-spacing': valid.density === 'comfortable' ? resolved.spacing : valid.density === 'compact' ? '10px' : '8px',
    '--dc-shadow-opacity': resolved.shadowOpacity, '--dc-motion-duration': motion === 'reduced' ? '0ms' : '120ms',
  }
  for (const key of [...colorRoles, ...componentRoles]) {
    css['--dc-' + key.replace(/[A-Z]/g, character => '-' + character.toLowerCase())] = resolved[key]
  }
  const palette = palettes[valid.chartPalette.id][mode === 'light' ? 'light' : 'dark']
  palette.series.forEach((entry, index) => { css['--dc-series-' + index] = entry })
  palette.sequence.forEach((entry, index) => { css['--dc-sequence-' + index] = entry })
  return {
    pack, mode, css, motion, density: valid.density, fallback: !supplied?.variants[mode],
    chart: { ...palette, axis: resolved.chartAxis, grid: resolved.chartGrid, tooltip: resolved.chartTooltip,
      text: resolved.text, surface: resolved.card },
    contrast: contrastPairs.map(([foreground, background, minimum]) => ({
      foreground, background, minimum, ratio: contrastRatio(resolved[foreground], resolved[background]),
    })),
  }
}

export function meetsContrast(theme: ResolvedTheme): boolean {
  return theme.contrast.every(pair => pair.ratio >= pair.minimum)
}
