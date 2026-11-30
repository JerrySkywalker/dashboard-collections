import { useState } from 'react'
import { createFixtureDashboard, createFixtureObservations, DashboardSurface, type Density, type Locale, type Theme } from '../../src/index.js'
import 'react-grid-layout/css/styles.css'
import '../../src/styles.css'
import '../../src/widgets.css'
import type { Meta, StoryObj } from '@storybook/react-vite'

function Foundation({ theme = 'graphite', locale = 'en', density = 'comfortable' }: { theme?: Theme; locale?: Locale; density?: Density }) {
  const [dashboard, setDashboard] = useState(() => createFixtureDashboard('operations', locale))
  return <DashboardSurface dashboard={dashboard} onChange={setDashboard} dataBySource={createFixtureObservations(locale)} theme={theme} locale={locale} density={density}/>
}

const meta = { title: 'Dashboard Collections/Foundation', component: Foundation, tags: ['autodocs'] } satisfies Meta<typeof Foundation>
export default meta
type Story = StoryObj<typeof meta>

export const Graphite: Story = { args: { theme: 'graphite' } }
export const Light: Story = { args: { theme: 'light' } }
export const AmoledChinese: Story = { args: { theme: 'amoled', locale: 'zh-CN', density: 'dense' } }
export const System: Story = { args: { theme: 'system', density: 'compact' } }
