import assert from 'node:assert/strict'
import test from 'node:test'
import { createDashboard, parseDashboard } from '../src/core.js'
import { validateWidgetSettings, widgetRegistry } from '../src/widget-catalog.js'

const link = 'https://example.invalid/guide'

test('long multiline catalog markdown survives the document contract', () => {
  const text = '# Heading\n' + 'a'.repeat(8182)
  assert.equal(text.length, 8192)
  assert.equal(validateWidgetSettings('markdown', { text }).ok, true)
  const document = createDashboard('notes', 'Notes', [
    { id: 'note', title: 'Note', type: 'markdown', settings: { text } },
  ])
  assert.deepEqual(parseDashboard(JSON.stringify(document)), document)
})

test('legacy catalog navigation round-trips as a canonical href', () => {
  assert.equal(validateWidgetSettings('link', { url: link }).ok, true)
  const document = createDashboard('links', 'Links', [
    { id: 'link', title: 'Link', type: 'link', settings: { url: link } },
  ])
  assert.deepEqual(document.instances[0]?.settings, { href: link })
  assert.deepEqual(parseDashboard(JSON.stringify(document)), document)
})

test('standalone and limited hosts admit exactly their configured card counts', () => {
  const empty = createDashboard('test', 'Test')
  const withCards = (count: number) => ({
    ...empty, instances: Array.from({ length: count }, (_, index) => ({ id: 'card-' + index, title: 'Card', type: 'metric' })),
  })
  assert.equal(parseDashboard(withCards(100)).instances.length, 100)
  assert.throws(() => parseDashboard(withCards(101)), /at most 100/)
  assert.equal(parseDashboard(withCards(79), { maxInstances: 80 }).instances.length, 79)
  assert.equal(parseDashboard(withCards(80), { maxInstances: 80 }).instances.length, 80)
  assert.throws(() => parseDashboard(withCards(81), { maxInstances: 80 }), /at most 80/)
})

test('all registered widget settings serialize without dropping fields', () => {
  const instances = Object.values(widgetRegistry).map((entry, index) => ({
    id: 'card-' + index, title: entry.title.en, type: entry.type,
    settings: Object.fromEntries(Object.entries(entry.settingsSchema.properties).map(([key, field]) => {
      if (field.type === 'boolean') return [key, true]
      if (field.type === 'integer') return [key, field.maximum]
      if (field.format === 'time-zone') return [key, 'Asia/Tokyo']
      if (field.format === 'date-time') return [key, '2026-11-30T12:00:00Z']
      if (field.format === 'http-url') return [key, link]
      return [key, 'Example']
    })),
  }))
  assert.equal(instances.length, 21)
  const candidate = createDashboard('all', 'All widgets', instances)
  assert.deepEqual(parseDashboard(JSON.stringify(candidate)).instances, instances)
})

test('unsafe, oversized and ambiguous widget settings are rejected before persistence', () => {
  for (const settings of [
    { href: 'javascript:alert(1)' }, { href: 'http://example.invalid/' },
    { href: 'https://user:secret@example.invalid/' }, { href: 'https://example.invalid/?x=y' },
    { href: 'https://example.invalid/#x' }, { href: link, url: link },
    JSON.parse('{"__proto__":{}}'),
  ]) assert.equal(validateWidgetSettings('link', settings).ok, false)
  assert.equal(validateWidgetSettings('markdown', { text: 'a'.repeat(8193) }).ok, false)
  const oversized = createDashboard('large', 'Large')
  oversized.instances = Array.from({ length: 11 }, (_, index) => ({
    id: 'note-' + index, title: 'Note', type: 'markdown', settings: { text: '界'.repeat(8192) },
  }))
  assert.throws(() => parseDashboard(oversized), /size limit/)
})
