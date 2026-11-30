import type { Meta, StoryObj } from '@storybook/react-vite'
import type { Locale, Theme } from '../../src/contracts.js'
import '../../src/styles.css'

const swatches = ['canvas', 'panel', 'elevated', 'border', 'text', 'muted', 'accent', 'success', 'blue', 'violet', 'warning', 'critical']

function TokenSpecimen({ theme = 'graphite', locale = 'en' }: { theme?: Theme; locale?: Locale }) {
  const zh = locale === 'zh-CN'
  return <section className="dc-surface" data-theme={theme} lang={locale}
    style={{ background: 'var(--dc-canvas)', padding: 24, borderRadius: 'var(--dc-radius)' }}>
    <h1 style={{ margin: 0 }}>{zh ? '主题与文字' : 'Theme and typography'}</h1>
    <p style={{ color: 'var(--dc-muted)' }}>{zh ? '色彩变量以主题为单位作用于控件。' : 'Theme variables apply consistently across widgets.'}</p>
    <ul style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 10, padding: 0, listStyle: 'none' }}>
      {swatches.map((name) => <li key={name} style={{ padding: 8, border: '1px solid var(--dc-border)', borderRadius: 6 }}>
        <span aria-hidden="true" style={{ display: 'block', height: 32, background: `var(--dc-${name})`, borderRadius: 4 }}/>{name}
      </li>)}
    </ul>
    <dl>
      <dt>{zh ? '正文' : 'Body text'}</dt><dd>{zh ? '近期活动和来源状态' : 'Recent activity and source state'}</dd>
      <dt>{zh ? '数字' : 'Metric'}</dt><dd style={{ margin: 0, fontSize: '1.75rem', fontVariantNumeric: 'tabular-nums' }}>18,436</dd>
    </dl>
  </section>
}

const meta = { title: 'Dashboard Collections/Tokens', component: TokenSpecimen } satisfies Meta<typeof TokenSpecimen>
export default meta
type Story = StoryObj<typeof meta>

export const Graphite: Story = { args: { theme: 'graphite' } }
export const Light: Story = { args: { theme: 'light' } }
export const Amoled: Story = { args: { theme: 'amoled', locale: 'zh-CN' } }
export const System: Story = { args: { theme: 'system' } }
