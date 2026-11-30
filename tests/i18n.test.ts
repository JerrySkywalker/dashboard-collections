import assert from 'node:assert/strict'
import test from 'node:test'
import { dateFormatter, formatMessage, localeBundle, LocaleRegistry, numberFormatter, resolveLocale } from '../src/i18n.js'
import { catalogMessages } from '../src/widget-catalog.js'
import { widgetMessages, widgetStatus } from '../src/widget-format.js'

test('locale matching follows BCP 47 by preference and script', () => {
  assert.equal(resolveLocale('system', ['zz', 'zh-Hant-HK', 'en-GB']), 'zh-TW')
  assert.equal(resolveLocale('system', ['zh-Hans-SG']), 'zh-CN')
  assert.equal(resolveLocale('system', ['ja']), 'ja-JP')
  assert.equal(resolveLocale('system', ['invalid__', 'xx-YY']), 'en')
  assert.equal(resolveLocale('en', ['ja-JP']), 'en')
})

test('candidate messages load by locale, with shared key and argument parity', async () => {
  const registry = new LocaleRegistry()
  registry.register(catalogMessages)
  registry.register(widgetMessages)
  registry.register(widgetStatus)
  assert.throws(() => registry.register(widgetMessages), /duplicate/)
  assert.equal(widgetMessages.has('ja-JP'), false)
  assert.equal(widgetMessages.has('zh-TW'), false)
  await registry.load('ja-JP')
  assert.equal(widgetMessages.messages('ja-JP').limit, '上限')
  assert.equal(widgetMessages.has('zh-TW'), false)
  await registry.load('zh-TW')
  assert.equal(Object.keys(catalogMessages.messages('zh-TW')).length, 42)
  const invalid = localeBundle('app.example', { status: 'Ready, {name}' }, {}, {
    'ja-JP': async () => ({ status: '準備完了' }),
  })
  await assert.rejects(invalid.load('ja-JP'), /parity/)
  assert.equal(invalid.has('ja-JP'), false)
})

test('plural and named messages preserve zero and pseudo placeholders', () => {
  const message = '{count, plural, =0 {No files for {name}} one {# file for {name}} other {# files for {name}}}'
  assert.equal(formatMessage(message, 'en', { count: 0, name: 'Example' }), 'No files for Example')
  assert.equal(formatMessage(message, 'en', { count: 1, name: 'Example' }), '1 file for Example')
  assert.equal(formatMessage(message, 'en', { count: 3000, name: 'Example' }), '3,000 files for Example')
  assert.throws(() => formatMessage(message, 'en', { count: 1 }), /Missing/)
  const pseudo = localeBundle('app.pseudo', { files: message })
  for (const locale of ['en-XA', 'ar-XB'] as const) {
    assert.match(formatMessage(pseudo.messages(locale).files, locale, { count: 3, name: 'Demo' }), /Demo/)
  }
})

test('cached formatters preserve independent timezone, quantity, and currency', () => {
  const zone = 'America/New_York'
  const options = { timeZone: zone, hour: 'numeric', minute: '2-digit' } as const
  const formatter = dateFormatter('en', options)
  assert.equal(dateFormatter('en', options), formatter)
  assert.match(formatter.format(new Date('2026-03-08T06:30:00Z')), /1:30/)
  assert.match(formatter.format(new Date('2026-03-08T07:30:00Z')), /3:30/)
  assert.equal(numberFormatter('en', { style: 'currency', currency: 'USD' }).format(0), '$0.00')
  assert.equal(numberFormatter('ja-JP', { style: 'unit', unit: 'kilometer' }).format(12), '12 km')
})
