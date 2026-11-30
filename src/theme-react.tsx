import { createContext, useContext, useMemo, useSyncExternalStore } from 'react'
import { resolveTheme, type AppearancePreset, type ResolvedTheme, type ThemePack } from './theme.js'

const emptyPacks: readonly ThemePack[] = []
const darkQuery = '(prefers-color-scheme: dark)'
const lightQuery = '(prefers-color-scheme: light)'
const motionQuery = '(prefers-reduced-motion: reduce)'
const media = (query: string) => globalThis.matchMedia?.(query)

function subscribe(onChange: () => void) {
  const queries = [media(darkQuery), media(lightQuery), media(motionQuery)]
  for (const query of queries) query?.addEventListener('change', onChange)
  return () => {
    for (const query of queries) query?.removeEventListener('change', onChange)
  }
}
function readMedia() {
  return (media(lightQuery)?.matches ? 1 : 0) | (media(motionQuery)?.matches ? 2 : 0)
}
const readServerMedia = () => 0

export const ThemeContext = createContext<ResolvedTheme>(resolveTheme())
export function useDashboardTheme() { return useContext(ThemeContext) }

export function useResolvedTheme(preset: AppearancePreset, packs: readonly ThemePack[] = emptyPacks): ResolvedTheme {
  const flags = useSyncExternalStore(subscribe, readMedia, readServerMedia)
  return useMemo(() => resolveTheme(preset, {
    systemMode: flags & 1 ? 'light' : 'dark', reducedMotion: Boolean(flags & 2),
  }, packs), [preset, packs, flags])
}
