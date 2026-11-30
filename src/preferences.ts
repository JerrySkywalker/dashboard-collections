import type { Density, Theme } from './contracts.js'
import { isRecord } from './core.js'
import {
  composeAppearance, defaultAppearance, meetsContrast, migrateAppearance, parseAppearanceOverride,
  parseAppearancePreset, parseThemePack, resolveTheme, starterPacks,
  type AppearanceOverride, type AppearancePreset, type ThemePack,
} from './theme.js'

export interface AppearanceSettings {
  schemaVersion: 2
  global: AppearancePreset
  dashboards: Record<string, AppearanceOverride>
  packs: ThemePack[]
  presets: AppearancePreset[]
}
export const appearanceSettingsLimit = 112_000

export function defaultAppearanceSettings(legacy?: { theme: Theme; density: Density }): AppearanceSettings {
  return {
    schemaVersion: 2, global: legacy ? migrateAppearance(legacy.theme, legacy.density) : structuredClone(defaultAppearance),
    dashboards: {}, packs: [], presets: [],
  }
}

function requireKeys(value: unknown, keys: string[]): Record<string, unknown> {
  if (!isRecord(value) || Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) {
    throw new TypeError('Invalid appearance settings')
  }
  return value
}
function unique<T>(entries: T[], key: (entry: T) => string): T[] {
  if (new Set(entries.map(key)).size !== entries.length) throw new TypeError('Duplicate appearance identity')
  return entries
}
function checkPreset(preset: AppearancePreset, packs: ThemePack[]) {
  const found = [...starterPacks, ...packs].some(pack => pack.id === preset.theme.id && pack.version === preset.theme.version)
  const qualifies = (['light', 'dark'] as const).every(systemMode => meetsContrast(resolveTheme(preset, { systemMode }, packs)))
  if (!found || !qualifies) throw new TypeError('Unavailable appearance or insufficient contrast')
}

export function parseAppearanceSettings(input: unknown): AppearanceSettings {
  let value = input
  if (typeof input === 'string') {
    if (input.length > appearanceSettingsLimit || new TextEncoder().encode(input).byteLength > appearanceSettingsLimit) {
      throw new RangeError('Appearance settings exceed the size limit')
    }
    value = JSON.parse(input)
  }
  const settings = requireKeys(value, ['schemaVersion', 'global', 'dashboards', 'packs', 'presets'])
  if (settings.schemaVersion !== 2 || !Array.isArray(settings.packs) || settings.packs.length > 8 ||
    !Array.isArray(settings.presets) || settings.presets.length > 16 || !isRecord(settings.dashboards) ||
    Object.keys(settings.dashboards).length > 40) throw new TypeError('Appearance settings limits or version')
  const packs = unique(settings.packs.map(parseThemePack), pack => pack.id + ':' + pack.version)
  if (packs.some(pack => starterPacks.some(builtin => builtin.id === pack.id))) throw new TypeError('Reserved theme ID')
  const presets = unique(settings.presets.map(parseAppearancePreset), preset => preset.id)
  const global = parseAppearancePreset(settings.global)
  const dashboards = Object.fromEntries(Object.entries(settings.dashboards).map(([key, value]) => {
    if (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(key) || key === 'prototype' || Object.hasOwn(Object.prototype, key)) {
      throw new TypeError('Invalid dashboard scope')
    }
    return [key, parseAppearanceOverride(value)]
  }))
  checkPreset(global, packs)
  for (const preset of presets) checkPreset(preset, packs)
  for (const override of Object.values(dashboards)) checkPreset(composeAppearance(global, override), packs)
  const result: AppearanceSettings = { schemaVersion: 2, global, presets, packs, dashboards }
  if (new TextEncoder().encode(JSON.stringify(result)).byteLength > appearanceSettingsLimit) {
    throw new RangeError('Appearance settings exceed the size limit')
  }
  return result
}

export function appearanceFor(settings: AppearanceSettings, dashboard: string, local?: AppearanceOverride,
  preview?: AppearanceOverride): AppearancePreset {
  return composeAppearance(settings.global, Object.hasOwn(settings.dashboards, dashboard) ? settings.dashboards[dashboard] : undefined,
    local, preview)
}

export function appearanceOverride(preset: AppearancePreset): AppearanceOverride {
  const { schemaVersion: _schema, id: _id, name: _name, accent, ...fields } = preset
  return { ...fields, accent: accent ?? null }
}
