import assert from 'node:assert/strict'
import test from 'node:test'
import {
  composeAppearance, contrastRatio, defaultAppearance, exportAppearancePreset, exportThemePack, meetsContrast,
  migrateAppearance, parseAppearancePreset, parseThemePack, resolveTheme, starterPacks, type ThemePack,
} from '../src/theme.js'

test('all six packs round-trip and resolve all four modes with accessible contrast', () => {
  assert.deepEqual(starterPacks.map(pack => pack.name.en), ['Graphite', 'Slate Blue', 'Porcelain', 'OLED Black', 'Jade', 'Warm Paper'])
  for (const pack of starterPacks) {
    assert.equal(exportThemePack(parseThemePack(exportThemePack(pack))), exportThemePack(pack))
    for (const mode of ['light', 'dark', 'oled', 'system'] as const) {
      for (const systemMode of ['light', 'dark'] as const) {
        const result = resolveTheme({ ...defaultAppearance, theme: { id: pack.id, version: pack.version }, mode }, { systemMode })
        assert.equal(result.mode, mode === 'system' ? systemMode : mode)
        assert.equal(result.fallback, false)
        assert.ok(meetsContrast(result), JSON.stringify({
          pack: pack.id, mode, failures: result.contrast.filter(pair => pair.ratio < pair.minimum),
        }))
        if (mode === 'oled') {
          assert.equal(result.css['--dc-canvas'], '#000000')
          assert.equal(result.motion, 'reduced')
        }
      }
    }
  }
  assert.equal(contrastRatio('#000000', '#ffffff'), 21)
})

test('unsupported modes fall back to the requested mode without changing the preset', () => {
  const pack: ThemePack = { ...starterPacks[0]!, id: 'custom', variants: { dark: {} } }
  const preset = { ...defaultAppearance, theme: { id: 'custom', version: 1 }, mode: 'light' as const }
  const exportBefore = exportAppearancePreset(preset)
  const result = resolveTheme(preset, {}, [pack])
  assert.equal(result.pack.id, 'graphite')
  assert.equal(result.mode, 'light')
  assert.equal(result.fallback, true)
  assert.equal(exportAppearancePreset(preset), exportBefore)
})

test('theme import rejects unsafe metadata and token graphs', () => {
  const raw = starterPacks[0]!
  for (const invalid of [
    { ...raw, schemaVersion: 2 },
    { ...raw, variants: { dark: { text: { $type: 'color', $value: 'url(https://example.invalid)' } } } },
    { ...raw, variants: { dark: { text: { $type: 'color', $value: '{unknownToken}' } } } },
    { ...raw, variants: { dark: { text: { $type: 'color', $value: '{spacing}' } } } },
    { ...raw, variants: { dark: { text: { $type: 'color', $value: '{muted}' }, muted: { $type: 'color', $value: '{text}' } } } },
    { ...raw, variants: { dark: { spacing: { $type: 'dimension', $value: '10000px' } } } },
    { ...raw, variants: { dark: {}, oled: { canvas: { $type: 'color', $value: '#010101' } } } },
    { ...raw, name: { en: '<script>' } },
    { ...raw, description: { en: 'Read https://example.invalid/description' } },
    JSON.parse('{"__proto__":{"id":"test"}}'),
    ' '.repeat(66_000),
  ]) assert.throws(() => parseThemePack(invalid), /Invalid theme/)
})

test('appearance precedence and legacy migration preserve independent presets', () => {
  const legacy = migrateAppearance('amoled', 'compact')
  const resolved = composeAppearance(legacy, { mode: 'light' }, { density: 'dense' }, { typography: 'mono' })
  assert.equal(legacy.mode, 'oled')
  assert.equal(resolved.mode, 'light')
  assert.equal(resolved.density, 'dense')
  assert.equal(resolved.typography, 'mono')
  assert.deepEqual(parseAppearancePreset(exportAppearancePreset(resolved)), resolved)
  assert.throws(() => parseAppearancePreset({ ...resolved, chartPalette: { id: 'scientific', version: 2 } }))
})
