import { useEffect, useState, useSyncExternalStore } from 'react'
import { resolveLocale, type Locale, type LocaleBundle, type LocalePreference } from './i18n.js'

export function useLocaleMessages<Key extends string>(bundle: LocaleBundle<Key>, locale: Locale) {
  const [failed, setFailed] = useState<Locale>()
  const ready = useSyncExternalStore(bundle.subscribe, () => bundle.has(locale), () => bundle.has(locale))
  useEffect(() => {
    if (ready) return
    let active = true
    bundle.load(locale).catch(() => { if (active) setFailed(locale) })
    return () => { active = false }
  }, [bundle, locale, ready])
  return { messages: bundle.messages(locale), ready, failed: !ready && failed === locale }
}

function watchLanguages(update: () => void) {
  globalThis.addEventListener?.('languagechange', update)
  return () => globalThis.removeEventListener?.('languagechange', update)
}
export function usePreferredLocale(preference: LocalePreference | 'en-XA' | 'ar-XB'): Locale {
  return useSyncExternalStore(watchLanguages, () => preference === 'en-XA' || preference === 'ar-XB' ? preference
    : resolveLocale(preference, globalThis.navigator?.languages), () =>
    preference === 'en-XA' || preference === 'ar-XB' ? preference : resolveLocale(preference))
}
