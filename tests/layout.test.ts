import assert from 'node:assert/strict'
import test from 'node:test'
import { cloneDashboard, createDashboard, DashboardValidationError, parseDashboard, validateDashboard } from '../src/core.js'
import { createFixtureDashboard, fixtureTemplates } from '../src/fixtures.js'
import { layoutColumns, layoutEngine, placementsOverlap, profileFor } from '../src/layout.js'
import { RevisionConflict, StorageDashboardStore } from '../src/storage.js'
import type { LayoutProfile } from '../src/contracts.js'

const bounds = () => ({ minW: 2, minH: 2, maxW: 24, maxH: 12 })

test('breakpoints use viewport orientation and CSS logical sizes', () => {
  const cases = [[3840, 2160, 'ultrawide'], [1920, 1080, 'ultrawide'], [1430, 810, 'landscape'], [1080, 1920, 'portrait'], [720, 900, 'portrait'], [430, 720, 'compact']] as const
  for (const [w, h, profile] of cases) assert.equal(profileFor(w, h), profile)
})

test('all fixture layouts are bounded and collision-free after normalization', () => {
  const profiles: LayoutProfile[] = ['ultrawide', 'landscape', 'portrait', 'compact']
  for (const template of fixtureTemplates) {
    const document = parseDashboard(createFixtureDashboard(template))
    for (const profile of profiles) {
      const result = layoutEngine.resolve(document, profile, bounds)
      assert.equal(Object.keys(result).length, document.instances.length)
      assert.equal(placementsOverlap(result), false)
      for (const placement of Object.values(result)) {
        assert.ok(placement.x >= 0 && placement.x + placement.w <= layoutColumns(profile))
        assert.ok(placement.y >= 0 && placement.h > 0)
      }
    }
  }
})

test('keyboard or pointer updates cannot move a locked slot or overwrite another profile', () => {
  const document = createFixtureDashboard()
  document.instances.find(({ id }) => id === 'traffic')!.locked = true
  const original = layoutEngine.resolve(document, 'landscape', bounds)
  const collision = layoutEngine.update(document, 'landscape', 'latency', { x: 0, y: 0, w: 4, h: 2 }, bounds)
  const placement = layoutEngine.resolve(collision, 'landscape', bounds)
  assert.deepEqual(placement.traffic, original.traffic)
  assert.equal(placementsOverlap(placement), false)
  assert.deepEqual(collision.layouts.portrait, document.layouts.portrait)
  assert.equal(layoutEngine.update(document, 'landscape', 'traffic', { x: 7, y: 2, w: 3, h: 9 }, bounds), document)
})

test('a derived profile never saves or modifies manual placement', () => {
  const original = createDashboard('test', 'Test', [{ id: 'a', title: 'Card', type: 'metric', sourceRef: 'observations' }])
  const landscape = layoutEngine.update(original, 'landscape', 'a', { x: 5, y: 3, w: 4, h: 2 }, bounds)
  const width = layoutEngine.resolve(landscape, 'compact', bounds).a.w
  assert.ok(width <= 4)
  assert.equal(landscape.layouts.compact, undefined)
  assert.deepEqual(landscape.layouts.landscape?.a, { x: 5, y: 3, w: 4, h: 2 })
})

test('JSON parsing rejects unsafe references and duplicate instances, and migrates schema 0', () => {
  const item = { id: 'a', title: 'Card', type: 'metric' }
  const document = createDashboard('page', 'Page', [item])
  assert.throws(() => parseDashboard({ ...document, instances: [{ ...item, sourceRef: 'https://example.invalid' }] }), DashboardValidationError)
  assert.throws(() => parseDashboard({ ...document, instances: [{ ...item, settings: { credential: 'placeholder' } }] }), DashboardValidationError)
  assert.ok(validateDashboard({ ...document, instances: [item, item] }).length)
  const parsed = parseDashboard(JSON.stringify({ schemaVersion: 0, id: 'page', title: 'Page', widgets: [item] }))
  assert.equal(parsed.schemaVersion, 1)
  const cloned = cloneDashboard(parsed, 'second', 'Second')
  assert.equal(cloned.revision, 0)
  assert.notStrictEqual(cloned.instances, parsed.instances)
})

test('local persistence models 409 revision conflicts and separate profiles', async () => {
  const items = new Map<string, string>()
  const adapter = { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => { items.set(key, value) } }
  const primary = new StorageDashboardStore(adapter, 'primary')
  const secondary = new StorageDashboardStore(adapter, 'secondary')
  const first = createFixtureDashboard()
  const saved = await primary.save(first, 0)
  assert.equal(saved.revision, 1)
  assert.deepEqual(await primary.load(first.id), saved)
  assert.equal(await secondary.load(first.id), undefined)
  await assert.rejects(() => primary.save(first, 0), (error: unknown) => error instanceof RevisionConflict && error.status === 409)
})

test('viewport orientation survives a desktop shell width cap', () => {
  assert.equal(profileFor(1616, 2160, 3840), 'landscape')
  assert.equal(profileFor(2800, 2160, 3840), 'ultrawide')
  assert.equal(profileFor(2400, 1440, 3440), 'ultrawide')
  assert.equal(profileFor(1220, 2560, 1440), 'portrait')
  assert.equal(profileFor(490, 900, 1600), 'compact')
})
