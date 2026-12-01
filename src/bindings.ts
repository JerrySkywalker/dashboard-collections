import type { Observation, SourceCapability } from './contracts.js'
import { decodeObservation, record } from './observation.js'

export const bindingRanges = ['15m', '1h', '24h', '7d', '30d'] as const
export const bindingAggregations = ['latest', 'mean', 'min', 'max', 'sum'] as const
export const bindingRefreshPolicies = ['manual', '15s', '1m', '5m'] as const

export type BindingRange = typeof bindingRanges[number]
export type BindingAggregation = typeof bindingAggregations[number]
export type BindingRefreshPolicy = typeof bindingRefreshPolicies[number]

export interface BindingQuery {
  range?: BindingRange
  aggregation?: BindingAggregation
  filters?: Record<string, string>
  limit?: number
}

export interface DataBinding {
  schemaVersion: 1
  sourceRef: string
  entityRef: string
  metric: string
  query: BindingQuery
  refreshPolicy: BindingRefreshPolicy
}

export interface BindingMetric {
  id: string
  label: string
  capability: SourceCapability
  unit?: string
  supported: boolean
  authorized: boolean
  observed: boolean
  ranges?: readonly BindingRange[]
  aggregations?: readonly BindingAggregation[]
  filters?: Readonly<Record<string, readonly string[]>>
  maxPoints?: number
}

export interface BindingEntity {
  id: string
  label: string
  metrics: readonly BindingMetric[]
}

export interface BindingSource {
  id: string
  label: string
  version: string
  provenance: 'fixture' | 'live'
  entities: readonly BindingEntity[]
}

export interface BoundReading {
  schemaVersion: 1
  binding: DataBinding
  provenance: BindingSource['provenance']
  sourceVersion: string
  observation: Observation
}

const validId = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/
const maxBindingPoints = 512

function fields(value: unknown, keys: readonly string[]): Record<string, unknown> {
  const parsed = record(value)
  if (Object.keys(parsed).some(key => !keys.includes(key))) throw new TypeError('Unexpected binding field')
  return parsed
}

function bindingId(value: unknown): string {
  if (typeof value !== 'string' || !validId.test(value) || Object.hasOwn(Object.prototype, value)) {
    throw new TypeError('Invalid binding identifier')
  }
  return value
}

function enumValue<T extends string>(value: unknown, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) throw new TypeError('Invalid binding query option')
  return value as T
}

export function parseDataBinding(value: unknown): DataBinding {
  const input = fields(value, ['schemaVersion', 'sourceRef', 'entityRef', 'metric', 'query', 'refreshPolicy'])
  if (input.schemaVersion !== 1) throw new TypeError('Unsupported binding schema')
  const rawQuery = fields(input.query, ['range', 'aggregation', 'filters', 'limit'])
  const query: BindingQuery = {}
  if (rawQuery.range !== undefined) query.range = enumValue(rawQuery.range, bindingRanges)
  if (rawQuery.aggregation !== undefined) query.aggregation = enumValue(rawQuery.aggregation, bindingAggregations)
  if (rawQuery.filters !== undefined) {
    const filters = Object.entries(record(rawQuery.filters)).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    if (filters.length > 4) throw new TypeError('Too many binding filters')
    if (filters.length) query.filters = Object.fromEntries(filters.map(([key, item]) => [bindingId(key), bindingId(item)]))
  }
  if (rawQuery.limit !== undefined) {
    if (typeof rawQuery.limit !== 'number' || !Number.isSafeInteger(rawQuery.limit) ||
      rawQuery.limit < 1 || rawQuery.limit > maxBindingPoints) throw new TypeError('Binding point limit is out of bounds')
    query.limit = rawQuery.limit
  }
  return {
    schemaVersion: 1,
    sourceRef: bindingId(input.sourceRef),
    entityRef: bindingId(input.entityRef),
    metric: bindingId(input.metric),
    query,
    refreshPolicy: enumValue(input.refreshPolicy, bindingRefreshPolicies),
  }
}

export function bindingKey(value: DataBinding): string {
  const binding = parseDataBinding(value)
  return JSON.stringify([binding.sourceRef, binding.entityRef, binding.metric, binding.query])
}

export type BindingAvailability = 'available' | 'unsupported' | 'denied' | 'unknown' | 'invalid-query'

/** Validate a binding against a registry already scoped to its current subject. */
export function bindingAvailability(binding: DataBinding, sources: readonly BindingSource[]): BindingAvailability {
  const source = sources.find(item => item.id === binding.sourceRef)
  const entity = source?.entities.find(item => item.id === binding.entityRef)
  const metric = entity?.metrics.find(item => item.id === binding.metric)
  if (!metric) return 'unknown'
  if (!metric.authorized) return 'denied'
  if (!metric.supported) return 'unsupported'
  const { range, aggregation, filters, limit } = binding.query
  if ((range !== undefined && !metric.ranges?.includes(range)) ||
    (aggregation !== undefined && !metric.aggregations?.includes(aggregation)) ||
    (limit !== undefined && (metric.maxPoints === undefined || limit > metric.maxPoints)) ||
    Object.entries(filters ?? {}).some(([key, value]) => !Object.hasOwn(metric.filters ?? {}, key) ||
      !metric.filters?.[key]?.includes(value))) return 'invalid-query'
  return 'available'
}

export function parseBoundReading(value: unknown): BoundReading {
  const input = fields(value, ['schemaVersion', 'binding', 'provenance', 'sourceVersion', 'observation'])
  if (input.schemaVersion !== 1) throw new TypeError('Unsupported reading schema')
  const binding = parseDataBinding(input.binding)
  const provenance = enumValue(input.provenance, ['fixture', 'live'])
  const observation = decodeObservation(input.observation)
  if (!observation || observation.sourceId !== binding.sourceRef || !observation.receivedAt ||
    (observation.quality === 'measured' && (provenance !== 'live' || !observation.observedAt))) {
    throw new TypeError('Invalid bound observation')
  }
  return { schemaVersion: 1, binding, provenance, sourceVersion: bindingId(input.sourceVersion), observation }
}
