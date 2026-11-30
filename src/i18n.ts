export const supportedLocales = ['en', 'zh-CN', 'zh-TW', 'ja-JP'] as const
export const testLocales = ['en-XA', 'ar-XB'] as const
export type SupportedLocale = typeof supportedLocales[number]
export type Locale = SupportedLocale | typeof testLocales[number]
export type LocalePreference = SupportedLocale | 'system'
export type MessageMap = Readonly<Record<string, string>>
export type MessageValues = Readonly<Record<string, string | number>>

export const localeDetails: Record<Locale, { name: string; direction: 'ltr' | 'rtl'; formatLocale: string; review: 'supported' | 'candidate' | 'pseudo' }> = {
  en: { name: 'English', direction: 'ltr', formatLocale: 'en', review: 'supported' },
  'zh-CN': { name: '简体中文', direction: 'ltr', formatLocale: 'zh-CN', review: 'supported' },
  'zh-TW': { name: '繁體中文', direction: 'ltr', formatLocale: 'zh-TW', review: 'candidate' },
  'ja-JP': { name: '日本語', direction: 'ltr', formatLocale: 'ja-JP', review: 'candidate' },
  'en-XA': { name: 'Expanded English', direction: 'ltr', formatLocale: 'en', review: 'pseudo' },
  'ar-XB': { name: 'RTL layout test', direction: 'rtl', formatLocale: 'ar', review: 'pseudo' },
}

export function resolveLocale(preference: LocalePreference, languages: readonly string[] = []): SupportedLocale {
  if (preference !== 'system' && supportedLocales.includes(preference)) return preference
  for (const language of languages) {
    try {
      const parts = new Intl.Locale(language)
      if (parts.language === 'en') return 'en'
      if (parts.language === 'ja') return 'ja-JP'
      if (parts.language === 'zh') {
        const traditional = parts.script ? parts.script === 'Hant' : ['TW', 'HK', 'MO'].includes(parts.region ?? '')
        return traditional ? 'zh-TW' : 'zh-CN'
      }
    } catch { /* browsers can report nonstandard language labels */ }
  }
  return 'en'
}

type Piece = string | { arg: string } | { plural: string; branches: Record<string, readonly Piece[]> }
const argument = /^[A-Za-z][A-Za-z0-9_]{0,63}$/
const categories = /^(?:zero|one|two|few|many|other|=0|=[1-9][0-9]{0,6})$/
const messageError = () => new TypeError('Unsupported ICU message')

function parseMessage(message: string): Piece[] {
  if (message.length > 1200) throw messageError()
  let index = 0
  const whitespace = () => { while (index < message.length && /[ \t\n]/.test(message[index]!)) index++ }
  const name = (tokens: string) => {
    const start = index
    while (index < message.length && !tokens.includes(message[index]!)) index++
    return message.slice(start, index).trim()
  }
  function pieces(inBranch = false): Piece[] {
    const result: Piece[] = []
    let text = ''
    while (index < message.length) {
      const next = message[index]!
      if (next === '}' && inBranch) break
      if (next === '}') throw messageError()
      if (next !== '{') { text += next; index++; continue }
      if (text) result.push(text)
      text = ''
      index++
      const key = name(',}')
      if (!argument.test(key)) throw messageError()
      if (message[index] === '}') { index++; result.push({ arg: key }); continue }
      if (inBranch || message[index++] !== ',' || name(',}') !== 'plural' || message[index++] !== ',') throw messageError()
      const branches: Record<string, Piece[]> = Object.create(null)
      whitespace()
      while (index < message.length && message[index] !== '}') {
        const category = name('{}')
        if (!categories.test(category) || Object.hasOwn(branches, category) ||
          Object.keys(branches).length >= 10 || message[index++] !== '{') throw messageError()
        branches[category] = pieces(true)
        if (message[index++] !== '}') throw messageError()
        whitespace()
      }
      if (!Object.hasOwn(branches, 'other') || message[index++] !== '}') throw messageError()
      result.push({ plural: key, branches })
    }
    if (text) result.push(text)
    return result
  }
  return pieces()
}

function placeholders(pieces: readonly Piece[]): string {
  const result = new Set<string>()
  for (const part of pieces) {
    if (typeof part === 'string') continue
    if ('arg' in part) result.add(part.arg + ':argument')
    else {
      result.add(part.plural + ':plural')
      for (const branch of Object.values(part.branches)) {
        for (const value of placeholders(branch).split(',')) if (value) result.add(value)
      }
      for (const key of Object.keys(part.branches)) {
        if (key.startsWith('=')) result.add(part.plural + ':plural:' + key)
      }
    }
  }
  return [...result].sort().join(',')
}

function bounded<K, V>(limit: number, create: (key: K) => V) {
  const cache = new Map<K, V>()
  return (key: K) => {
    const stored = cache.get(key)
    if (stored !== undefined) return stored
    if (cache.size >= limit) cache.delete(cache.keys().next().value!)
    const value = create(key)
    cache.set(key, value)
    return value
  }
}
const compiled = bounded(1024, parseMessage)
const numberFormat = bounded(128, (key: string) => {
  const [locale, options] = JSON.parse(key) as [string, Intl.NumberFormatOptions]
  return new Intl.NumberFormat(locale, options)
})
const dateFormat = bounded(128, (key: string) => {
  const [locale, options] = JSON.parse(key) as [string, Intl.DateTimeFormatOptions]
  return new Intl.DateTimeFormat(locale, options)
})
const pluralRules = bounded(12, (locale: string) => new Intl.PluralRules(locale))

export function numberFormatter(locale: Locale, options: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
  return numberFormat(JSON.stringify([localeDetails[locale].formatLocale, options]))
}
export function dateFormatter(locale: Locale, options: Intl.DateTimeFormatOptions = {}): Intl.DateTimeFormat {
  return dateFormat(JSON.stringify([localeDetails[locale].formatLocale, options]))
}
export function validTimeZone(zone: string): boolean {
  try { dateFormatter('en', { timeZone: zone }); return true } catch { return false }
}

export function formatMessage(message: string, locale: Locale, values: MessageValues = {}): string {
  const plural = pluralRules(localeDetails[locale].formatLocale)
  function render(pieces: readonly Piece[], quantity?: number): string {
    return pieces.map(part => {
      if (typeof part === 'string') return quantity === undefined ? part : part.replace(/#/g, numberFormatter(locale).format(quantity))
      const key = 'arg' in part ? part.arg : part.plural
      if (!Object.hasOwn(values, key)) throw new TypeError('Missing message argument: ' + key)
      const value = values[key]
      if ('arg' in part) {
        if (typeof value === 'number' && Number.isFinite(value)) return numberFormatter(locale).format(value)
        if (typeof value === 'string') return value
        throw new TypeError('Invalid message argument')
      }
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError('Invalid plural quantity')
      return render(part.branches['=' + value] ?? part.branches[plural.select(value)] ?? part.branches.other!, value)
    }).join('')
  }
  return render(compiled(message))
}

function pseudo(message: string, locale: 'en-XA' | 'ar-XB'): string {
  function transform(pieces: readonly Piece[]): string {
    return pieces.map(part => {
      if (typeof part === 'string') {
        if (locale === 'ar-XB') return '\u2067' + part + '\u2069'
        return part.replace(/[aeiou]/gi, letter => ({ a: 'áa', e: 'éé', i: 'ïi', o: 'óo', u: 'úu' }[letter.toLowerCase()] ?? letter))
      }
      if ('arg' in part) return '{' + part.arg + '}'
      return '{' + part.plural + ', plural, ' + Object.entries(part.branches)
        .map(([key, branch]) => key + ' {' + transform(branch) + '}').join(' ') + '}'
    }).join('')
  }
  return '［' + transform(compiled(message)) + '］'
}

type Loader<Key extends string> = () => Promise<Readonly<Record<Key, string>>>
export interface LocaleBundle<Key extends string> {
  id: string
  version: 1
  messages(locale: Locale): Readonly<Record<Key, string>>
  has(locale: Locale): boolean
  load(locale: Locale): Promise<void>
  subscribe(listener: () => void): () => void
}
export function localeBundle<Key extends string>(id: string, english: Readonly<Record<Key, string>>,
  eager: Partial<Record<SupportedLocale, Readonly<Record<Key, string>>>> = {},
  loaders: Partial<Record<SupportedLocale, Loader<Key>>> = {}): LocaleBundle<Key> {
  if (!/^[a-z][a-z0-9]+(?:\.[a-z][a-z0-9-]*)+$/.test(id)) throw new TypeError('Invalid locale namespace')
  const keys = Object.keys(english) as Key[]
  if (keys.length > 500 || keys.some(key => !/^[A-Za-z][A-Za-z0-9_.-]{0,89}$/.test(key) || key === 'constructor')) {
    throw new TypeError('Invalid locale message IDs')
  }
  const base = Object.freeze({ ...english })
  const signature = new Map(keys.map(key => [key, placeholders(compiled(base[key]))]))
  const loaded = new Map<Locale, Readonly<Record<Key, string>>>([['en', base]])
  const pending = new Map<Locale, Promise<void>>()
  const listeners = new Set<() => void>()
  function checked(messages: Readonly<Record<Key, string>>) {
    if (!messages || Object.keys(messages).length !== keys.length ||
      keys.some(key => !Object.hasOwn(messages, key) || typeof messages[key] !== 'string' ||
        /[<>\u0000-\u0008\u000b-\u001f\u007f]/u.test(messages[key]) || placeholders(compiled(messages[key])) !== signature.get(key))) {
      throw new TypeError('Locale message parity failed: ' + id)
    }
    return Object.freeze({ ...messages })
  }
  for (const locale of supportedLocales) {
    if (locale !== 'en' && eager[locale]) loaded.set(locale, checked(eager[locale]))
  }
  return {
    id, version: 1,
    messages: locale => {
      if (!loaded.has(locale) && (locale === 'en-XA' || locale === 'ar-XB')) {
        const messages = Object.fromEntries(keys.map(key => [key, pseudo(base[key], locale)])) as Record<Key, string>
        loaded.set(locale, Object.freeze(messages))
      }
      return loaded.get(locale) ?? base
    },
    has: locale => loaded.has(locale) || locale === 'en-XA' || locale === 'ar-XB',
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener) },
    load: locale => {
      if (loaded.has(locale) || locale === 'en-XA' || locale === 'ar-XB') return Promise.resolve()
      const existing = pending.get(locale)
      if (existing) return existing
      const load = loaders[locale]
      if (!load) return Promise.reject(new TypeError('Unavailable locale pack: ' + id + '/' + locale))
      const work = load().then(messages => {
        loaded.set(locale, checked(messages))
        for (const listener of listeners) listener()
      }).finally(() => pending.delete(locale))
      pending.set(locale, work)
      return work
    },
  }
}

export class LocaleRegistry {
  private readonly bundles = new Map<string, LocaleBundle<string>>()
  register<Key extends string>(bundle: LocaleBundle<Key>): LocaleBundle<Key> {
    if (bundle.version !== 1 || this.bundles.has(bundle.id)) throw new TypeError('Incompatible or duplicate locale namespace')
    this.bundles.set(bundle.id, bundle)
    return bundle
  }
  async load(locale: Locale): Promise<void> {
    await Promise.all([...this.bundles.values()].map(bundle => bundle.load(locale)))
  }
}
