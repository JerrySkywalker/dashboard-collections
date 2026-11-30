import { layoutProfiles, type DashboardDocument, type GridPlacement, type LayoutProfile, type WidgetInstance } from './contracts.js'

export interface GridBounds {
  minW: number
  minH: number
  maxW: number
  maxH: number
}

export interface LayoutEngine {
  profileFor(width: number, height: number, viewportWidth?: number): LayoutProfile
  columns(profile: LayoutProfile): number
  resolve(document: DashboardDocument, profile: LayoutProfile, bounds: WidgetBounds): Record<string, GridPlacement>
  update(document: DashboardDocument, profile: LayoutProfile, widgetId: string, placement: GridPlacement, bounds: WidgetBounds): DashboardDocument
}

export type WidgetBounds = (instance: WidgetInstance) => GridBounds
const columnsByProfile = { ultrawide: 24, landscape: 16, portrait: 8, compact: 4 } satisfies Record<LayoutProfile, number>
const defaultBounds: GridBounds = { minW: 2, minH: 2, maxW: 24, maxH: 24 }
const defaultFor: WidgetBounds = () => defaultBounds

export function profileFor(width: number, height: number, viewportWidth = width): LayoutProfile {
  if (width < 560) return 'compact'
  const aspect = viewportWidth / Math.max(height, 1)
  if (aspect < 0.92 || width < 940) return 'portrait'
  if (width >= 1800 && aspect >= 1.43) return 'ultrawide'
  return 'landscape'
}

export const layoutColumns = (profile: LayoutProfile): number => columnsByProfile[profile]
const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, Math.round(n)))
const intersects = (a: GridPlacement, b: GridPlacement) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

function constrain(input: GridPlacement, columns: number, bounds: GridBounds): GridPlacement {
  const minW = clamp(bounds.minW, 1, columns)
  const w = clamp(input.w, minW, clamp(bounds.maxW, minW, columns))
  const minH = clamp(bounds.minH, 1, 48)
  const h = clamp(input.h, minH, clamp(bounds.maxH, minH, 48))
  return { ...input, x: clamp(input.x, 0, columns - w), y: clamp(input.y, 0, 5000), w, h }
}

function freeSlot(desired: GridPlacement, placed: GridPlacement[], columns: number): GridPlacement {
  if (desired.visible === false) return desired
  const active = placed.filter((p) => p.visible !== false)
  if (active.every((p) => !intersects(desired, p))) return desired
  const maxBottom = Math.max(desired.y, ...active.map((p) => p.y + p.h))
  if (maxBottom > 5000) return { ...desired, y: 0, visible: false }
  for (let y = desired.y; y <= maxBottom; y++) {
    for (let x = 0; x <= columns - desired.w; x++) {
      const trial = { ...desired, x, y }
      if (active.every((p) => !intersects(trial, p))) return trial
    }
  }
  return { ...desired, x: 0, y: maxBottom }
}

function preferredSize(type: string, columns: number): [number, number] {
  const singleValue = ['metric', 'delta', 'countdown', 'quota'].includes(type)
  const chart = ['line', 'area', 'stacked-bar', 'donut', 'treemap', 'calendar-heatmap', 'workflow-dag'].includes(type)
  if (columns === 4) return [singleValue ? 2 : 4, singleValue ? 2 : chart ? 4 : 3]
  return [Math.round(columns / (singleValue ? 4 : chart ? 2 : 3)), singleValue ? 2 : chart ? 4 : 3]
}

function candidateFrom(document: DashboardDocument, profile: LayoutProfile, instance: WidgetInstance): GridPlacement {
  const saved = document.layouts[profile]?.[instance.id]
  if (saved) return { ...saved }
  const columns = layoutColumns(profile)
  const [w, h] = preferredSize(instance.type, columns)
  if (document.layouts[profile]) return { x: 0, y: 0, w, h }
  const priorProfile = ['landscape', 'ultrawide', 'portrait', 'compact'].find((other) =>
    other !== profile && document.layouts[other as LayoutProfile]?.[instance.id]) as LayoutProfile | undefined
  if (!priorProfile) return { x: 0, y: 0, w, h }
  const prior = document.layouts[priorProfile]![instance.id]!
  const ratio = columns / layoutColumns(priorProfile)
  return { ...prior, x: Math.round(prior.x * ratio), w: Math.max(w, Math.round(prior.w * ratio)), visible: undefined }
}

function solve(document: DashboardDocument, profile: LayoutProfile, bounds: WidgetBounds, priority?: string): Record<string, GridPlacement> {
  const original = document.instances
  const incidents = [...original].sort((a, b) => {
    const rank = (widget: WidgetInstance) => widget.locked ? 0 : widget.id === priority ? 1 : 2
    return rank(a) - rank(b)
  })
  const placements: Record<string, GridPlacement> = Object.create(null)
  for (const widget of incidents) {
    const columns = layoutColumns(profile)
    const desired = constrain(candidateFrom(document, profile, widget), columns, bounds(widget))
    const next = freeSlot(desired, Object.values(placements), columns)
    placements[widget.id] = next
  }
  return placements
}

export const layoutEngine: LayoutEngine = {
  profileFor,
  columns: layoutColumns,
  resolve(document, profile, bounds = defaultFor) { return solve(document, profile, bounds) },
  update(document, profile, widgetId, placement, bounds = defaultFor) {
    if (!layoutProfiles.includes(profile) || !document.instances.some((w) => w.id === widgetId && !w.locked) ||
      ![placement.x, placement.y, placement.w, placement.h].every(Number.isFinite)) return document
    const seed = { ...solve(document, profile, bounds), [widgetId]: placement }
    const preview = { ...document, layouts: { ...document.layouts, [profile]: seed } }
    return { ...preview, layouts: { ...preview.layouts, [profile]: solve(preview, profile, bounds, widgetId) } }
  },
}

export function placementsOverlap(layout: Readonly<Record<string, GridPlacement>>): boolean {
  const items = Object.values(layout).filter((placement) => placement.visible !== false)
  return items.some((item, index) => items.slice(index + 1).some((other) => intersects(item, other)))
}
