import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { SourceCapability } from './contracts.js'
import {
  bindingAvailability, bindingKey, bindingRefreshPolicies, parseBoundReading, parseDataBinding,
  type BindingQuery, type BindingSource, type BoundReading, type DataBinding,
} from './bindings.js'

export const bindingEditorEnglish = {
  source: 'Source', entity: 'Entity', metric: 'Measurement', select: 'Select', noBinding: 'Clear binding',
  range: 'Time range', aggregation: 'Aggregation', refresh: 'Refresh', limit: 'Maximum points',
  default: 'Source default', manual: 'Manual', preview: 'Preview', pending: 'Reading…',
  unavailable: 'Preview unavailable', available: 'Available', denied: 'Access denied', unknown: 'Unknown measurement',
  unsupported: 'Unsupported', 'invalid-query': 'Unsupported query', fixture: 'Fixture', live: 'Live source',
  observed: 'Observed', unobserved: 'No observation yet',
}
export type BindingEditorLabels = typeof bindingEditorEnglish
export type BindingPreview = (binding: DataBinding, signal: AbortSignal) => Promise<BoundReading>

interface EditorProps {
  sources: readonly BindingSource[]
  value?: DataBinding
  capabilities?: readonly SourceCapability[]
  onChange: (value: DataBinding | undefined) => void
  preview?: BindingPreview
  renderReading?: (reading: BoundReading) => ReactNode
  labels?: Partial<BindingEditorLabels>
}

type PreviewState = { key: string; state: 'pending' | 'unavailable' } |
  { key: string; state: 'ready'; reading: BoundReading }

export function VisualBindingEditor({ sources, value, capabilities, onChange, preview, renderReading, labels }: EditorProps) {
  const copy = { ...bindingEditorEnglish, ...labels }
  const [selection, select] = useState({ source: '', entity: '' })
  const sourceId = value?.sourceRef ?? selection.source
  const entityId = value?.entityRef ?? selection.entity
  const source = sources.find(item => item.id === sourceId)
  const entity = source?.entities.find(item => item.id === entityId)
  const metrics = entity?.metrics.filter(item => !capabilities || capabilities.includes(item.capability)) ?? []
  const metric = metrics.find(item => item.id === value?.metric)
  const status = value ? bindingAvailability(value, sources) : 'unknown'
  const expected = value ? bindingKey(value) : ''
  const key = JSON.stringify([expected, source?.version, source?.provenance, status])
  const [last, setLast] = useState<PreviewState>()
  const request = useRef<AbortController | undefined>(undefined)
  useEffect(() => () => { request.current?.abort() }, [key])

  function replace(query: BindingQuery) {
    if (value) onChange(parseDataBinding({ ...value, query }))
  }

  function check() {
    if (!value || !preview || status !== 'available') return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setLast({ key, state: 'pending' })
    void Promise.resolve().then(() => preview(value, controller.signal)).then(response => {
      if (controller.signal.aborted) return
      const reading = parseBoundReading(response)
      if (bindingKey(reading.binding) !== expected || reading.provenance !== source?.provenance ||
        reading.sourceVersion !== source?.version ||
        (reading.observation.model && reading.observation.model.kind !== metric?.capability)) {
        throw new TypeError('Preview does not match the selected measurement')
      }
      setLast({ key, state: 'ready', reading })
    }).catch(() => {
      if (!controller.signal.aborted) setLast({ key, state: 'unavailable' })
    })
  }

  return <div className="dc-binding-editor">
    <label>{copy.source}
      <select className="dc-input" value={sourceId} onChange={event => {
        select({ source: event.target.value, entity: '' })
        onChange(undefined)
      }}>
        <option value="">{copy.select}</option>
        {sourceId && !source && <option value={sourceId}>{sourceId}</option>}
        {sources.map(item => <option key={item.id} value={item.id}>{item.label} · {copy[item.provenance]}</option>)}
      </select>
    </label>
    <label>{copy.entity}
      <select className="dc-input" value={entityId} disabled={!source} onChange={event => {
        select({ source: sourceId, entity: event.target.value })
        onChange(undefined)
      }}>
        <option value="">{copy.select}</option>
        {entityId && !entity && <option value={entityId}>{entityId}</option>}
        {source?.entities.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
    </label>
    <label>{copy.metric}
      <select className="dc-input" value={value?.metric ?? ''} disabled={!entity} onChange={event => {
        const next = event.target.value
        select({ source: sourceId, entity: entityId })
        onChange(next ? parseDataBinding({ schemaVersion: 1, sourceRef: sourceId, entityRef: entityId,
          metric: next, query: {}, refreshPolicy: '1m' }) : undefined)
      }}>
        <option value="">{copy.select}</option>
        {value && !metric && <option value={value.metric}>{value.metric}</option>}
        {metrics.map(item => <option key={item.id} value={item.id} disabled={!item.supported || !item.authorized}>
          {item.label}
        </option>)}
      </select>
    </label>
    {value && <>
      <p role="status">{copy[status]}{metric && ' · ' + copy[metric.observed ? 'observed' : 'unobserved']}</p>
      {Boolean(metric?.ranges?.length) && <label>{copy.range}
        <select className="dc-input" value={value.query.range ?? ''} onChange={event =>
          replace({ ...value.query, range: (event.target.value || undefined) as BindingQuery['range'] })}>
          <option value="">{copy.default}</option>
          {metric?.ranges?.map(item => <option key={item}>{item}</option>)}
        </select>
      </label>}
      {Boolean(metric?.aggregations?.length) && <label>{copy.aggregation}
        <select className="dc-input" value={value.query.aggregation ?? ''} onChange={event =>
          replace({ ...value.query, aggregation: (event.target.value || undefined) as BindingQuery['aggregation'] })}>
          <option value="">{copy.default}</option>
          {metric?.aggregations?.map(item => <option key={item}>{item}</option>)}
        </select>
      </label>}
      {metric?.maxPoints !== undefined && <label>{copy.limit}
        <input className="dc-input" type="number" min={1} max={metric.maxPoints} value={value.query.limit ?? ''}
          onChange={event => {
            const number = event.target.valueAsNumber
            if (!event.target.value || (Number.isSafeInteger(number) && number >= 1 && number <= metric.maxPoints!)) {
              replace({ ...value.query, limit: event.target.value ? number : undefined })
            }
          }}/>
      </label>}
      {Object.entries(metric?.filters ?? {}).map(([field, options]) => <label key={field}>{field}
        <select className="dc-input" value={value.query.filters?.[field] ?? ''} onChange={event => {
          const filters = { ...value.query.filters }
          if (event.target.value) filters[field] = event.target.value
          else delete filters[field]
          replace({ ...value.query, filters })
        }}>
          <option value="">{copy.default}</option>
          {options.map(item => <option key={item}>{item}</option>)}
        </select>
      </label>)}
      <label>{copy.refresh}
        <select className="dc-input" value={value.refreshPolicy} onChange={event =>
          onChange(parseDataBinding({ ...value, refreshPolicy: event.target.value }))}>
          {bindingRefreshPolicies.map(item => <option key={item} value={item}>{item === 'manual' ? copy.manual : item}</option>)}
        </select>
      </label>
      {preview && <button className="dc-button" type="button" onClick={check} disabled={status !== 'available' ||
        (last?.key === key && last.state === 'pending')}>{copy.preview}</button>}
      <button className="dc-button" type="button" onClick={() => {
        select({ source: '', entity: '' })
        onChange(undefined)
      }}>{copy.noBinding}</button>
      {last?.key === key && <div aria-live="polite">
        {last.state === 'ready' ? renderReading?.(last.reading) ?? last.reading.observation.quality : copy[last.state]}
      </div>}
    </>}
  </div>
}

export function SourceCenter({ sources, labels }: { sources: readonly BindingSource[]; labels?: Partial<BindingEditorLabels> }) {
  const copy = { ...bindingEditorEnglish, ...labels }
  return <div className="dc-source-center">
    {sources.length === 0 && <p>{copy.unavailable}</p>}
    {sources.map(source => <details key={source.id}>
      <summary>{source.label} · {copy[source.provenance]} · {source.version}</summary>
      {source.entities.map(entity => <section key={entity.id}>
        <h3>{entity.label}</h3>
        <ul>{entity.metrics.map(metric => <li key={metric.id}>
          {metric.label} · {copy[!metric.authorized ? 'denied' : !metric.supported ? 'unsupported' :
            metric.observed ? 'observed' : 'unobserved']}{metric.unit && ' · ' + metric.unit}
        </li>)}</ul>
      </section>)}
    </details>)}
  </div>
}
