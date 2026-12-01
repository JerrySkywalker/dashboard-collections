/** Shared contracts. These types are transport-neutral and use JSON-compatible values. */
import type { Locale } from './i18n.js'
import type { DataBinding } from './bindings.js'
export type { Locale } from './i18n.js'

export const layoutProfiles = ['ultrawide', 'landscape', 'portrait', 'compact'] as const
export type LayoutProfile = typeof layoutProfiles[number]
export type Theme = 'graphite' | 'light' | 'amoled' | 'system'
export type Density = 'comfortable' | 'compact' | 'dense'
export type WidgetVariant = 'compact' | 'normal' | 'expanded'
export type WidgetSetting = string | number | boolean
export type ObservationQuality = 'measured' | 'estimated' | 'stale' | 'unavailable' | 'unsupported'
export type SourceCapability = 'metric' | 'series' | 'quota' | 'status' | 'events' | 'goal' | 'workflow' | 'links' | 'table' | 'markdown'

export interface GridPlacement {
  x: number
  y: number
  w: number
  h: number
  visible?: boolean
}

export interface WidgetInstance {
  id: string
  type: string
  title: string
  sourceRef?: string
  binding?: DataBinding
  settings?: Record<string, WidgetSetting>
  locked?: boolean
  group?: string
}

export interface DashboardDocument {
  schemaVersion: 1
  id: string
  title: string
  revision: number
  instances: WidgetInstance[]
  layouts: Partial<Record<LayoutProfile, Record<string, GridPlacement>>>
  defaultProfile?: LayoutProfile
}

export interface DashboardPreferences {
  defaultDashboardId?: string
  locale?: Locale
  theme?: Theme
  density?: Density
  profile?: LayoutProfile
}

export interface DashboardStore {
  load(id: string, signal?: AbortSignal): Promise<DashboardDocument | undefined>
  save(document: DashboardDocument, expectedRevision: number, signal?: AbortSignal): Promise<DashboardDocument>
}

export interface MetricModel {
  kind: 'metric'
  value: number | null
  unit?: string
  previous?: number | null
  label?: string
}

export interface SeriesPoint {
  at: string
  value: number | null
  label?: string
}

export interface SeriesModel {
  kind: 'series'
  unit?: string
  timeZone?: string
  series: Array<{ id: string; label: string; points: SeriesPoint[] }>
}

export interface QuotaModel {
  kind: 'quota'
  windows: Array<{ id: string; label: string; used: number | null; limit: number | null; unit: string; resetsAt?: string }>
}

export type StatusValue = 'healthy' | 'degraded' | 'offline' | 'unknown' | 'pending'

export interface StatusModel {
  kind: 'status'
  items: Array<{ id: string; label: string; status: StatusValue; detail?: string; href?: string }>
}

export interface EventsModel {
  kind: 'events'
  timeZone?: string
  items: Array<{ id: string; title: string; at: string; status?: StatusValue; detail?: string }>
}

export interface GoalModel {
  kind: 'goal'
  items: Array<{ id: string; title: string; status: StatusValue; progress: number | null; detail?: string }>
}

export interface WorkflowModel {
  kind: 'workflow'
  nodes: Array<{ id: string; label: string; status: StatusValue }>
  edges: Array<{ from: string; to: string }>
}

export interface LinksModel {
  kind: 'links'
  items: Array<{ id: string; label: string; href: string; detail?: string }>
}

export interface TableModel {
  kind: 'table'
  columns: Array<{ key: string; label: string }>
  rows: Array<Record<string, string | number | boolean | null>>
}

export interface MarkdownModel {
  kind: 'markdown'
  text: string
}

export type ReadModel =
  MetricModel | SeriesModel | QuotaModel | StatusModel | EventsModel |
  GoalModel | WorkflowModel | LinksModel | TableModel | MarkdownModel

export interface Observation {
  sourceId: string
  quality: ObservationQuality
  observedAt?: string
  receivedAt?: string
  model?: ReadModel
  issue?: { code: string; message?: string }
}

export type Observations = Record<string, Observation | undefined>
