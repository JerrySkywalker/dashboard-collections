import { useEffect, useState } from 'react'

export type MotionPreference = 'system' | 'off' | 'standard'

export interface MotionState {
  preference: MotionPreference
  systemReduced: boolean
  effective: 'off' | 'standard'
  reduced: boolean
}

export const motionTokens = {
  durationFastMs: 120,
  durationStandardMs: 180,
  durationEmphasizedMs: 240,
  easingStandard: 'cubic-bezier(0.2, 0, 0, 1)',
  easingEmphasized: 'cubic-bezier(0.16, 1, 0.3, 1)',
} as const

export function resolveMotionPreference(
  preference: MotionPreference,
  systemReduced: boolean,
): 'off' | 'standard' {
  if (preference === 'off') return 'off'
  if (preference === 'standard') return 'standard'
  return systemReduced ? 'off' : 'standard'
}

export function useReducedMotion(preference: MotionPreference = 'system'): MotionState {
  const [systemReduced, setSystemReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setSystemReduced(mq.matches)
    const onChange = (event: MediaQueryListEvent) => setSystemReduced(event.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const effective = resolveMotionPreference(preference, systemReduced)
  return {
    preference,
    systemReduced,
    effective,
    reduced: effective === 'off',
  }
}

export type SkinShellKind = 'topbar' | 'sidebar' | 'hud' | 'minimal'
export type SkinDensity = 'comfortable' | 'compact' | 'dense'

export interface SkinLayoutSpec {
  id: string
  version: 1
  localizedName: { en: string; 'zh-CN': string }
  shell: SkinShellKind
  navStyle: 'tabs' | 'rail-grouped' | 'hud-rail' | 'list-vertical'
  overviewLayout: 'collection-grid' | 'telemetry-split' | 'hud-cockpit' | 'linear-stack'
  cardStyle: 'bordered' | 'framed-compact' | 'hud-segmented' | 'flat'
  density: SkinDensity
  defaultThemeId: string
  defaultMode: 'light' | 'dark' | 'oled'
}

const UNSAFE_SKIN_PATTERNS = [
  '<', '>', 'javascript:', 'data:', 'http://', 'https://', 'url(', 'expression(', '@import', '..',
]

function isSafeLabel(value: unknown, maxLen = 64): value is string {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > maxLen) return false
  const lower = trimmed.toLowerCase()
  if (UNSAFE_SKIN_PATTERNS.some((p) => lower.includes(p))) return false
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed.charCodeAt(i) < 32) return false
  }
  return true
}

const ALLOWED_SHELLS = new Set<string>(['topbar', 'sidebar', 'hud', 'minimal'])
const ALLOWED_NAV = new Set<string>(['tabs', 'rail-grouped', 'hud-rail', 'list-vertical'])
const ALLOWED_OVERVIEW = new Set<string>(['collection-grid', 'telemetry-split', 'hud-cockpit', 'linear-stack'])
const ALLOWED_CARD = new Set<string>(['bordered', 'framed-compact', 'hud-segmented', 'flat'])
const ALLOWED_DENSITY = new Set<string>(['comfortable', 'compact', 'dense'])
const ALLOWED_MODE = new Set<string>(['light', 'dark', 'oled'])
const ALLOWED_KEYS = new Set<string>([
  'id', 'version', 'localizedName', 'shell', 'navStyle', 'overviewLayout',
  'cardStyle', 'density', 'defaultThemeId', 'defaultMode',
])

export function validateSkinLayoutSpec(raw: unknown): { ok: true; value: SkinLayoutSpec } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Skin layout specification must be an object' }
  }
  const obj = raw as Record<string, unknown>
  for (const key of Object.keys(obj)) {
    if (!ALLOWED_KEYS.has(key)) {
      return { ok: false, error: `Unknown skin layout property: ${key}` }
    }
  }
  if (typeof obj.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(obj.id)) {
    return { ok: false, error: 'Invalid skin id' }
  }
  if (obj.version !== 1) return { ok: false, error: 'Unsupported skin layout version' }
  const loc = obj.localizedName as Record<string, unknown> | undefined
  if (!loc || typeof loc !== 'object' || !isSafeLabel(loc.en) || !isSafeLabel(loc['zh-CN'])) {
    return { ok: false, error: 'Invalid localizedName' }
  }
  if (typeof obj.shell !== 'string' || !ALLOWED_SHELLS.has(obj.shell)) {
    return { ok: false, error: 'Unsupported shell kind' }
  }
  if (typeof obj.navStyle !== 'string' || !ALLOWED_NAV.has(obj.navStyle)) {
    return { ok: false, error: 'Unsupported navStyle' }
  }
  if (typeof obj.overviewLayout !== 'string' || !ALLOWED_OVERVIEW.has(obj.overviewLayout)) {
    return { ok: false, error: 'Unsupported overviewLayout' }
  }
  if (typeof obj.cardStyle !== 'string' || !ALLOWED_CARD.has(obj.cardStyle)) {
    return { ok: false, error: 'Unsupported cardStyle' }
  }
  if (typeof obj.density !== 'string' || !ALLOWED_DENSITY.has(obj.density)) {
    return { ok: false, error: 'Unsupported density' }
  }
  if (typeof obj.defaultThemeId !== 'string' || !/^[a-z0-9-]{1,40}$/.test(obj.defaultThemeId)) {
    return { ok: false, error: 'Invalid defaultThemeId' }
  }
  if (typeof obj.defaultMode !== 'string' || !ALLOWED_MODE.has(obj.defaultMode)) {
    return { ok: false, error: 'Unsupported defaultMode' }
  }
  return {
    ok: true,
    value: {
      id: obj.id,
      version: 1,
      localizedName: { en: loc.en, 'zh-CN': loc['zh-CN'] },
      shell: obj.shell as SkinShellKind,
      navStyle: obj.navStyle as SkinLayoutSpec['navStyle'],
      overviewLayout: obj.overviewLayout as SkinLayoutSpec['overviewLayout'],
      cardStyle: obj.cardStyle as SkinLayoutSpec['cardStyle'],
      density: obj.density as SkinDensity,
      defaultThemeId: obj.defaultThemeId,
      defaultMode: obj.defaultMode as SkinLayoutSpec['defaultMode'],
    },
  }
}

export class SkinRegistry {
  private readonly items = new Map<string, SkinLayoutSpec>()

  constructor(initial: readonly SkinLayoutSpec[] = []) {
    for (const spec of initial) {
      const checked = validateSkinLayoutSpec(spec)
      if (!checked.ok) throw new Error(checked.error)
      this.items.set(checked.value.id, checked.value)
    }
  }

  register(raw: unknown): SkinLayoutSpec {
    const checked = validateSkinLayoutSpec(raw)
    if (!checked.ok) throw new Error(checked.error)
    this.items.set(checked.value.id, checked.value)
    return checked.value
  }

  get(id: string): SkinLayoutSpec | undefined {
    return this.items.get(id)
  }

  list(): readonly SkinLayoutSpec[] {
    return Array.from(this.items.values())
  }
}
