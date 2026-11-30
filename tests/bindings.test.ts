import { deepEqual, equal, throws } from 'node:assert/strict'
import { test } from 'node:test'
import { bindingAvailability, bindingKey, parseBoundReading, parseDataBinding, type BindingSource } from '../src/bindings.js'
import { createDashboard, migrateSourceBindings, parseDashboard } from '../src/core.js'
import { instantiateBoundDashboard } from '../src/templates.js'

const binding = parseDataBinding({
  schemaVersion: 1, sourceRef: 'example', entityRef: 'demo', metric: 'usage',
  query: { aggregation: 'sum', range: '1h', filters: { region: 'test', provider: 'example' }, limit: 24 },
  refreshPolicy: '1m',
})
const sources: BindingSource[] = [{
  id: 'example', label: 'Example', version: '1.0', provenance: 'fixture', entities: [
    { id: 'demo', label: 'Demo', metrics: [{ id: 'usage', label: 'Usage', capability: 'series', supported: true,
      authorized: true, observed: false, ranges: ['1h'], aggregations: ['sum'], filters: { region: ['test'],
        provider: ['example'] }, maxPoints: 24 }] },
  ],
}]

test('canonical binding keys and finite declarative query options', () => {
  equal(bindingKey(binding), bindingKey({ ...binding, refreshPolicy: 'manual',
    query: { ...binding.query, filters: { provider: 'example', region: 'test' } } }))
  throws(() => parseDataBinding({ ...binding, sourceRef: 'https://example.com' }))
  throws(() => parseDataBinding({ ...binding, query: { ...binding.query, endpoint: 'example' } }))
  throws(() => parseDataBinding({ ...binding, query: { limit: 513 } }))
  throws(() => parseDataBinding({ ...binding, query: { filters: JSON.parse('{"__proto__":"unsafe"}') } }))
  throws(() => parseDataBinding({ ...binding, query: { filters: { where: 'a=1' } } }))
  equal(bindingAvailability(binding, sources), 'available')
  equal(bindingAvailability({ ...binding, query: { limit: 25 } }, sources), 'invalid-query')
  equal(bindingAvailability({ ...binding, query: { filters: { region: 'other' } } }, sources), 'invalid-query')
  equal(bindingAvailability({ ...binding, entityRef: 'other' }, sources), 'unknown')
  const denied = structuredClone(sources)
  denied[0]!.entities[0]!.metrics[0]!.authorized = false
  equal(bindingAvailability(binding, denied), 'denied')
})

test('legacy mapping preserves identity, revision, geometry, settings and unmapped references', () => {
  const document = createDashboard('dashboard', 'Dashboard', [
    { id: 'a', type: 'line', title: 'A', sourceRef: 'old' },
    { id: 'b', type: 'metric', title: 'B', sourceRef: 'untouched' },
  ])
  document.revision = 7
  document.layouts.landscape = { a: { x: 0, y: 0, w: 4, h: 3 } }
  const migrated = migrateSourceBindings(document, new Map([['old', binding]]))
  deepEqual(migrated.layouts, document.layouts)
  equal(migrated.revision, 7)
  equal(migrated.instances[0]!.id, 'a')
  equal(migrated.instances[0]!.sourceRef, undefined)
  equal(bindingKey(migrated.instances[0]!.binding!), bindingKey(binding))
  equal(migrated.instances[1]!.sourceRef, 'untouched')
  deepEqual(migrateSourceBindings(migrated, new Map([['old', binding]])), migrated)
  throws(() => parseDashboard({ ...migrated, instances: [{ ...migrated.instances[0], sourceRef: 'duplicate' }] }))
})

test('versioned readings preserve source identity and reject mislabeled fixture telemetry', () => {
  const receivedAt = '2026-11-30T17:01:00Z'
  const reading = { schemaVersion: 1, binding, sourceVersion: '1.0', provenance: 'fixture',
    observation: { sourceId: 'example', quality: 'estimated', receivedAt,
      model: { kind: 'series', series: [{ id: 'demo', label: 'Demo', points: [{ at: receivedAt, value: null }] }] } } }
  equal(parseBoundReading(reading).observation.model?.kind, 'series')
  throws(() => parseBoundReading({ ...reading, observation: { ...reading.observation, quality: 'measured' } }))
  throws(() => parseBoundReading({ ...reading, observation: { ...reading.observation, sourceId: 'wrong' } }))
})

test('templates require an explicit match to supported and authorized capability slots', () => {
  const document = createDashboard('template', 'Template', [{ id: 'chart', type: 'line', title: 'Chart' }])
  const template = { schemaVersion: 1 as const, id: 'template', name: 'Template', document, slots: { chart: 'series' as const } }
  const result = instantiateBoundDashboard(template, 'new', 'New', { chart: binding }, sources)
  equal(bindingKey(result.instances[0]!.binding!), bindingKey(binding))
  equal(instantiateBoundDashboard(template, 'new', 'New', {}, sources).instances[0]!.binding, undefined)
  throws(() => instantiateBoundDashboard(template, 'new', 'New', { chart: binding }, []))
  throws(() => instantiateBoundDashboard({ ...template, slots: { chart: 'status' } }, 'new', 'New', { chart: binding }, sources))
})
