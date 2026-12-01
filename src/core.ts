import { layoutProfiles, type DashboardDocument, type GridPlacement, type LayoutProfile, type WidgetInstance, type WidgetSetting } from './contracts.js'
import { parseDataBinding, type DataBinding } from './bindings.js'
import { layoutColumns, placementsOverlap } from './layout.js'
import { getWidgetDefinition, safeSettingText, validateWidgetSettings } from './widget-catalog.js'

const safeId = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/
const safeRef = /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,127}$/
const secretField = /secret|password|credential|api.?key|token|auth|cookie|endpoint|url|^href$|prototype/i
const noControlChars = /^[^\u0000-\u001f\u007f]+$/u
const widgetKeys = new Set(['id', 'type', 'title', 'sourceRef', 'binding', 'settings', 'locked', 'group'])
const placementKeys = new Set(['x', 'y', 'w', 'h', 'visible'])
const documentKeys = new Set(['schemaVersion', 'id', 'title', 'revision', 'instances', 'layouts', 'defaultProfile'])

export class DashboardValidationError extends Error {
  constructor(readonly issues: string[]) {
    super(issues.join('; '))
    this.name = 'DashboardValidationError'
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === null || prototype === Object.prototype
}

const haveOnly = (value: Record<string, unknown>, keys: Set<string>) => Object.keys(value).every((k) => keys.has(k))
const int = (n: unknown, min: number, max: number): n is number => Number.isInteger(n) && Number(n) >= min && Number(n) <= max
const text = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max && value.trim().length > 0 && noControlChars.test(value)
const id = (value: unknown): value is string => typeof value === 'string' && safeId.test(value) && !Object.hasOwn(Object.prototype, value)
const profile = (value: unknown): value is LayoutProfile => layoutProfiles.some((item) => item === value)

export const dashboardInstanceLimit = 100
export const dashboardJsonLimit = 256_000

export interface DashboardPolicy {
  maxInstances?: number
  identifier?: (value: string) => boolean
  maxDashboardTitle?: number
  maxRow?: number
  maxRevision?: number
  maxCustomSettingLength?: number
  strictGeometry?: boolean
}

export function instanceLimit(policy?: DashboardPolicy): number {
  const limit = policy?.maxInstances ?? dashboardInstanceLimit
  if (!int(limit, 1, dashboardInstanceLimit)) throw new RangeError('Invalid dashboard host instance limit')
  return limit
}

function validSettings(value: unknown, type: string, policy: DashboardPolicy): value is Record<string, WidgetSetting> {
  if (getWidgetDefinition(type)) return isRecord(value) && validateWidgetSettings(type, value).ok
  return isRecord(value) && Object.keys(value).length <= 20 && Object.entries(value).every(([key, item]) =>
    id(key) && (!policy.identifier || /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(key)) && !secretField.test(key) && (
      (typeof item === 'string' && item.length <= (policy.maxCustomSettingLength ?? 256) && safeSettingText(item)) ||
      (typeof item === 'number' && Number.isFinite(item)) || typeof item === 'boolean'
    ))
}

function validBinding(value: unknown): boolean {
  try { parseDataBinding(value); return true }
  catch { return false }
}

function validInstance(value: unknown, policy: DashboardPolicy): value is WidgetInstance {
  return isRecord(value) && haveOnly(value, widgetKeys) && id(value.id) && id(value.type) && text(value.title, 100) &&
    (!policy.identifier || (policy.identifier(value.id) && policy.identifier(value.type))) &&
    (value.sourceRef === undefined || (typeof value.sourceRef === 'string' && safeRef.test(value.sourceRef) &&
      !value.sourceRef.includes('://') && (!policy.identifier || policy.identifier(value.sourceRef)))) &&
    (value.binding === undefined || (value.sourceRef === undefined && validBinding(value.binding))) &&
    (value.group === undefined || text(value.group, 64)) &&
    (value.locked === undefined || typeof value.locked === 'boolean') &&
    (value.settings === undefined || validSettings(value.settings, value.type, policy))
}

function validPlacement(value: unknown, policy: DashboardPolicy): value is GridPlacement {
  return isRecord(value) && haveOnly(value, placementKeys) &&
    int(value.x, 0, 23) && int(value.y, 0, policy.maxRow ?? 5000) && int(value.w, 1, 24) && int(value.h, 1, 48) &&
    (value.visible === undefined || typeof value.visible === 'boolean')
}

export function validateDashboard(value: unknown, policy: DashboardPolicy = {}): string[] {
  if (!isRecord(value)) return ['Dashboard must be an object']
  const errors: string[] = []
  const limit = instanceLimit(policy)
  if (!haveOnly(value, documentKeys) || value.schemaVersion !== 1) errors.push('Unsupported dashboard schema or fields')
  if (!id(value.id) || (policy.identifier && !policy.identifier(value.id)) ||
    !text(value.title, policy.maxDashboardTitle ?? 120) ||
    !int(value.revision, 0, policy.maxRevision ?? Number.MAX_SAFE_INTEGER)) errors.push('Invalid dashboard identity, title, or revision')
  if (value.defaultProfile !== undefined && !profile(value.defaultProfile)) errors.push('Unknown default profile')

  const ids = new Set<string>()
  if (!Array.isArray(value.instances) || value.instances.length > limit) {
    errors.push('Dashboard must contain at most ' + limit + ' instances')
  } else {
    for (const item of value.instances) {
      if (!validInstance(item, policy) || ids.has(item.id)) errors.push('Invalid or duplicate widget instance')
      else ids.add(item.id)
    }
  }

  if (!isRecord(value.layouts)) {
    errors.push('Invalid profile layouts')
  } else {
    for (const [name, placements] of Object.entries(value.layouts)) {
      if (!profile(name) || !isRecord(placements) || Object.keys(placements).length > limit) {
        errors.push('Unknown or invalid profile layout')
        continue
      }
      const valid: Record<string, GridPlacement> = Object.create(null)
      for (const [key, placement] of Object.entries(placements)) {
        if (!ids.has(key) || !validPlacement(placement, policy) ||
          (policy.strictGeometry && placement.x + placement.w > layoutColumns(name))) {
          errors.push('Placement references an invalid instance or has invalid bounds')
        } else if (policy.strictGeometry) {
          valid[key] = placement
        }
      }
      if (policy.strictGeometry && placementsOverlap(valid)) errors.push('Visible placements overlap')
    }
  }
  return [...new Set(errors)]
}

function migrateDashboard(value: unknown): unknown {
  if (!isRecord(value) || value.schemaVersion !== 0) return value
  const legacyKeys = new Set(['schemaVersion', 'id', 'title', 'revision', 'widgets', 'placements'])
  if (!haveOnly(value, legacyKeys)) return value
  return {
    schemaVersion: 1, id: value.id, title: value.title, revision: value.revision ?? 0,
    instances: value.widgets, layouts: value.placements === undefined ? {} : { landscape: value.placements },
  }
}

export function parseDashboard(input: unknown): DashboardDocument
export function parseDashboard(input: unknown, policy: DashboardPolicy | undefined): DashboardDocument
export function parseDashboard(input: unknown, policy: DashboardPolicy = {}): DashboardDocument {
  let value: unknown = input
  if (typeof input === 'string') {
    if (input.length > dashboardJsonLimit || new TextEncoder().encode(input).byteLength > dashboardJsonLimit) {
      throw new DashboardValidationError(['Dashboard import exceeds the size limit'])
    }
    try { value = JSON.parse(input) }
    catch { throw new DashboardValidationError(['Invalid dashboard JSON']) }
  }
  value = migrateDashboard(value)
  const errors = validateDashboard(value, policy)
  if (errors.length) throw new DashboardValidationError(errors)
  const document = structuredClone(value) as DashboardDocument
  for (const widget of document.instances) {
    if (widget.binding !== undefined) widget.binding = parseDataBinding(widget.binding)
    if (widget.settings === undefined || !getWidgetDefinition(widget.type)) continue
    const result = validateWidgetSettings(widget.type, widget.settings)
    if (result.ok) widget.settings = result.value
  }
  if (new TextEncoder().encode(JSON.stringify(document)).byteLength > dashboardJsonLimit) {
    throw new DashboardValidationError(['Dashboard exceeds the size limit'])
  }
  return document
}

/** Convert only references mapped by the host and keep the document revision and layout. */
export function migrateSourceBindings(document: DashboardDocument, mappings: ReadonlyMap<string, DataBinding>,
  policy?: DashboardPolicy): DashboardDocument {
  const instances = document.instances.map(instance => {
    const { sourceRef, ...rest } = instance
    const binding = sourceRef === undefined ? undefined : mappings.get(sourceRef)
    return binding === undefined ? instance : { ...rest, binding }
  })
  return parseDashboard({ ...document, instances }, policy)
}

export function createDashboard(id: string, title: string, instances: WidgetInstance[] = []): DashboardDocument {
  return parseDashboard({ schemaVersion: 1, id, title, revision: 0, instances, layouts: {} })
}

export function cloneDashboard(source: DashboardDocument, id: string, title = source.title): DashboardDocument {
  return parseDashboard({ ...source, id, title, revision: 0 })
}
