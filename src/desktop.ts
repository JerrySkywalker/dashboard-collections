import type { LayoutProfile } from './contracts.js'
import type { SupportedLocale } from './i18n.js'

export type NativeScreen = { name?: string; width: number; height: number; scale: number }

export interface DesktopRuntime {
  setAlwaysOnTop(active: boolean): Promise<void>
  screens(): Promise<NativeScreen[]>
  suggestedProfile(): Promise<LayoutProfile | undefined>
  setLocale(locale: SupportedLocale): Promise<void>
}

export async function desktopRuntime(): Promise<DesktopRuntime | undefined> {
  const { invoke, isTauri } = await import('@tauri-apps/api/core')
  if (!isTauri()) return undefined
  const { availableMonitors, currentMonitor, getCurrentWindow } = await import('@tauri-apps/api/window')
  return {
    setLocale: locale => invoke('set_native_locale', { locale }),
    setAlwaysOnTop: (active) => getCurrentWindow().setAlwaysOnTop(active),
    screens: async () => (await availableMonitors()).map((display) => ({
      name: display.name ?? undefined, width: display.size.width, height: display.size.height, scale: display.scaleFactor,
    })),
    suggestedProfile: async () => {
      const display = await currentMonitor()
      if (!display) return undefined
      const { profileFor } = await import('./layout.js')
      return profileFor(display.size.width / display.scaleFactor, display.size.height / display.scaleFactor)
    },
  }
}
