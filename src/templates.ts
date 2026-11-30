import type { DashboardDocument, SourceCapability } from './contracts.js'
import { isRecord, parseDashboard, type DashboardPolicy } from './core.js'

const capabilities = new Set<SourceCapability>(['metric', 'series', 'quota', 'status', 'events', 'goal', 'workflow', 'links', 'table', 'markdown'])

export interface DashboardTemplate {
  schemaVersion: 1
  id: string
  /** A locale message ID or a user-provided display name. */
  name: string
  document: DashboardDocument
  slots: Record<string, SourceCapability>
}

export function parseDashboardTemplate(value: unknown, policy?: DashboardPolicy): DashboardTemplate {
  if (!isRecord(value) || !Object.keys(value).every(key => ['schemaVersion', 'id', 'name', 'document', 'slots'].includes(key)) ||
    value.schemaVersion !== 1 || typeof value.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(value.id) ||
    typeof value.name !== 'string' || !value.name.trim() || value.name.length > 100 || /[\u0000-\u001f<>]/.test(value.name) ||
    !isRecord(value.slots)) throw new TypeError('Invalid dashboard template')
  const document = parseDashboard(value.document, policy)
  if (document.revision !== 0 || document.instances.some(instance => instance.sourceRef !== undefined)) {
    throw new TypeError('Templates must use capability slots for source bindings')
  }
  const ids = new Set(document.instances.map(instance => instance.id))
  const slots: Record<string, SourceCapability> = Object.create(null)
  for (const [key, capability] of Object.entries(value.slots)) {
    if (!ids.has(key) || !capabilities.has(capability as SourceCapability)) throw new TypeError('Invalid template slot')
    slots[key] = capability as SourceCapability
  }
  return { schemaVersion: 1, id: value.id, name: value.name, document, slots }
}

export function instantiateDashboard(template: DashboardTemplate, id: string, title: string,
  bindings: Readonly<Record<string, { sourceRef: string; capabilities: readonly SourceCapability[] }>> = {},
  policy?: DashboardPolicy): DashboardDocument {
  const { document, slots } = parseDashboardTemplate(template, policy)
  for (const [widget, binding] of Object.entries(bindings)) {
    if (!Object.hasOwn(slots, widget) || !binding.capabilities.includes(slots[widget]!)) {
      throw new TypeError('Source does not satisfy the template capability')
    }
  }
  return parseDashboard({ ...document, id, title, revision: 0, instances: document.instances.map(instance => {
    const binding = Object.hasOwn(bindings, instance.id) ? bindings[instance.id] : undefined
    return binding ? { ...instance, sourceRef: binding.sourceRef } : instance
  }) }, policy)
}
