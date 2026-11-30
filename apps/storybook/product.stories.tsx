import { useState, type CSSProperties } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { createDashboard, createFixtureObservations, DashboardSurface, widgetRegistry,
  type Locale, type Observation, type WidgetInstance } from '../../src/index.js'
import { defaultAppearance, starterPacks, type AppearanceMode } from '../../src/theme.js'
import { useResolvedTheme } from '../../src/theme-react.js'
import 'react-grid-layout/css/styles.css'
import '../../src/styles.css'
import '../../src/widgets.css'

const sources: Record<string, string> = {
  metric: 'traffic', delta: 'latency', sparkline: 'trend', quota: 'headroom', 'multi-window': 'headroom',
  host: 'fleet', service: 'fleet', list: 'events', table: 'records', line: 'trend', area: 'trend',
  'stacked-bar': 'segments', donut: 'segments', treemap: 'segments', 'calendar-heatmap': 'density',
  timeline: 'events', 'goal-progress': 'goals', 'workflow-dag': 'work',
}
const content: Record<string, WidgetInstance['settings']> = {
  countdown: { targetAt: '2050-01-01T12:00:00Z' },
  markdown: { text: '# Sample operational notes\n- Sources are synthetic.\n- Values include missing observations.' },
  link: { href: 'https://example.invalid/reference', label: 'Sample reference' },
}
const rows: Observation = {
  sourceId: 'records', quality: 'estimated', model: {
    kind: 'table', columns: [{ key: 'path', label: 'Path' }, { key: 'count', label: 'Count' }],
    rows: [{ path: 'Batch A', count: 12345 }, { path: 'Batch B', count: null }],
  },
}

function ProductGallery({ scheme = 'graphite', mode = 'dark', locale = 'en' }: { scheme?: string; mode?: AppearanceMode; locale?: Locale }) {
  const [dashboard, update] = useState(() => createDashboard('product-gallery', 'Widget gallery',
    Object.values(widgetRegistry).map(item => ({
      id: item.type, type: item.type, title: item.title.en, sourceRef: sources[item.type], settings: content[item.type],
    }))))
  const pack = starterPacks.find(item => item.id === scheme) ?? starterPacks[0]!
  const appearance = { ...defaultAppearance, theme: { id: pack.id, version: pack.version }, mode }
  const resolved = useResolvedTheme(appearance)
  return <div style={{ ...resolved.css, background: 'var(--dc-canvas)', padding: 12 } as CSSProperties}>
    <DashboardSurface dashboard={dashboard} onChange={update} dataBySource={{ ...createFixtureObservations(locale), records: rows }}
      locale={locale} appearance={appearance}/>
  </div>
}

const meta = { title: 'Dashboard Collections/Product gallery', component: ProductGallery } satisfies Meta<typeof ProductGallery>
export default meta
type Story = StoryObj<typeof meta>
export const AllWidgets: Story = {}
export const Porcelain: Story = { args: { scheme: 'porcelain', mode: 'light' } }
export const SlateBlue: Story = { args: { scheme: 'slate-blue' } }
export const Oled: Story = { args: { scheme: 'oled-black', mode: 'oled' } }
export const Jade: Story = { args: { scheme: 'jade', locale: 'zh-TW' } }
export const WarmPaper: Story = { args: { scheme: 'warm-paper', mode: 'light', locale: 'ja-JP' } }
export const Rtl: Story = { args: { locale: 'ar-XB' } }
