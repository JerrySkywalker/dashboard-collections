import { layoutProfiles, type DashboardDocument, type GridPlacement, type LayoutProfile, type WidgetInstance, type WidgetSetting } from './contracts.js'

const safeId = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/
const safeRef = /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,127}$/
const secretField = /secret|password|credential|api.?key|token|authorization|cookie|endpoint|url/i
const noControlChars = /^[^\u0000-\u001f\u007f]+$/u
const widgetKeys = new Set(['id', 'type', 'title', 'sourceRef', 'settings', 'locked', 'group'])
const placementKeys = new Set(['x', 'y', 'w', 'h', 'visible'])
const documentKeys = new Set(['schemaVersion', 'id', 'title', 'revision', 'instances', 'layouts', 'defaultProfile'])

export class DashboardValidationError extends Error {
  constructor(readonly issues: string[]) {
    super(issues.join('; '))
    this.name = 'DashboardValidationError'
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const haveOnly = (value: Record<string, unknown>, keys: Set<string>) => Object.keys(value).every((k) => keys.has(k))
const int = (n: unknown, min: number, max: number): n is number => Number.isInteger(n) && Number(n) >= min && Number(n) <= max
const text = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max && value.trim().length > 0 && noControlChars.test(value)
const id = (value: unknown) => typeof value === 'string' && safeId.test(value) && !Object.hasOwn(Object.prototype, value)
const profile = (value: unknown): value is LayoutProfile => layoutProfiles.some((item) => item === value)

function validSettings(value: unknown): value is Record<string, WidgetSetting> {
  return isRecord(value) && Object.keys(value).length <= 20 && Object.entries(value).every(([key, item]) =>
    id(key) && !secretField.test(key) && (
      (typeof item === 'string' && item.length <= 256 && (!item || noControlChars.test(item))) ||
      (typeof item === 'number' && Number.isFinite(item)) || typeof item === 'boolean'
    ))
}

function validInstance(value: unknown): value is WidgetInstance {
  return isRecord(value) && haveOnly(value, widgetKeys) && id(value.id) && id(value.type) && text(value.title, 100) &&
    (value.sourceRef === undefined || (typeof value.sourceRef === 'string' && safeRef.test(value.sourceRef) && !value.sourceRef.includes('://'))) &&
    (value.group === undefined || text(value.group, 64)) &&
    (value.locked === undefined || typeof value.locked === 'boolean') &&
    (value.settings === undefined || validSettings(value.settings))
}

function validPlacement(value: unknown): value is GridPlacement {
  return isRecord(value) && haveOnly(value, placementKeys) &&
    int(value.x, 0, 23) && int(value.y, 0, 5000) && int(value.w, 1, 24) && int(value.h, 1, 48) &&
    (value.visible === undefined || typeof value.visible === 'boolean')
}

export function validateDashboard(value: unknown): string[] {
  if (!isRecord(value)) return ['Dashboard must be an object']
  const errors: string[] = []
  if (!haveOnly(value, documentKeys) || value.schemaVersion !== 1) errors.push('Unsupported dashboard schema or fields')
  if (!id(value.id) || !text(value.title, 120) || !int(value.revision, 0, Number.MAX_SAFE_INTEGER)) errors.push('Invalid dashboard identity, title, or revision')
  if (value.defaultProfile !== undefined && !profile(value.defaultProfile)) errors.push('Unknown default profile')

  const ids = new Set<string>()
  if (!Array.isArray(value.instances) || value.instances.length > 100) {
    errors.push('Dashboard must contain at most 100 instances')
  } else {
    for (const item of value.instances) {
      if (!validInstance(item) || ids.has(item.id)) errors.push('Invalid or duplicate widget instance')
      else ids.add(item.id)
    }
  }

  if (!isRecord(value.layouts)) {
    errors.push('Invalid profile layouts')
  } else {
    for (const [name, placements] of Object.entries(value.layouts)) {
      if (!profile(name) || !isRecord(placements) || Object.keys(placements).length > 100) {
        errors.push('Unknown or invalid profile layout')
        continue
      }
      for (const [key, placement] of Object.entries(placements)) {
        if (!ids.has(key) || !validPlacement(placement)) errors.push('Placement references an invalid instance or has invalid bounds')
      }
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

export function parseDashboard(input: unknown): DashboardDocument {
  let value: unknown = input
  if (typeof input === 'string') {
    if (input.length > 250_000) throw new DashboardValidationError(['Dashboard import exceeds the size limit'])
    try { value = JSON.parse(input) }
    catch { throw new DashboardValidationError(['Invalid dashboard JSON']) }
  }
  value = migrateDashboard(value)
  const errors = validateDashboard(value)
  if (errors.length) throw new DashboardValidationError(errors)
  return structuredClone(value) as DashboardDocument
}

export function createDashboard(id: string, title: string, instances: WidgetInstance[] = []): DashboardDocument {
  return parseDashboard({ schemaVersion: 1, id, title, revision: 0, instances, layouts: {} })
}

export function cloneDashboard(source: DashboardDocument, id: string, title = source.title): DashboardDocument {
  return parseDashboard({ ...source, id, title, revision: 0 })
}
