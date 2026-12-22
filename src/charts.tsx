import { useEffect, useMemo, useRef, useState } from 'react'
import { init, use, type ComposeOption } from 'echarts/core'
import { LineChart, type LineSeriesOption } from 'echarts/charts'
import {
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  TooltipComponent,
  type GridComponentOption,
  type LegendComponentOption,
  type MarkAreaComponentOption,
  type TooltipComponentOption,
} from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import { EmptyState, StatusBadge, type SemanticStatus } from './overlays.js'

use([LineChart, GridComponent, LegendComponent, MarkAreaComponent, TooltipComponent, SVGRenderer])

type TimeSeriesOption = ComposeOption<
  LineSeriesOption | GridComponentOption | LegendComponentOption | MarkAreaComponentOption | TooltipComponentOption
>

export type TimeSeriesUnit = 'bytes' | 'bytes/s' | 'bits/s' | 'percent' | 'ms' | 'count' | (string & {})

export interface TimeSeriesPoint {
  ts: number
  /** `null` explicitly indicates a missing/unobserved interval — never interpolated. */
  value: number | null
  quality?: 'measured' | 'partial' | 'missing' | 'stale' | 'unsupported'
  /** Observed fraction in [0, 1] for partial buckets (keeps real value intact). */
  observedFraction?: number
}

export interface TimeSeriesMissingInterval {
  fromTs: number
  toTs: number
  missingBuckets?: number
}

export interface TimeSeries {
  id: string
  label: string
  unit: TimeSeriesUnit
  color?: string
  source?: string
  coverage?: number
  quality?: SemanticStatus
  points: readonly TimeSeriesPoint[]
}

export interface TimeSeriesRangeOption {
  id: string
  label: string
}

export function formatUnitValue(value: number | null | undefined, unit: TimeSeriesUnit, locale = 'en'): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  const nf = (n: number, digits = 1) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(n)
  const abs = Math.abs(value)
  if (unit === 'bytes' || unit === 'bytes/s') {
    const suffix = unit === 'bytes/s' ? '/s' : ''
    if (abs >= 1024 ** 3) return `${nf(value / 1024 ** 3, 2)} GiB${suffix}`
    if (abs >= 1024 ** 2) return `${nf(value / 1024 ** 2, 2)} MiB${suffix}`
    if (abs >= 1024) return `${nf(value / 1024, 1)} KiB${suffix}`
    return `${nf(value, 0)} B${suffix}`
  }
  if (unit === 'bits/s') {
    if (abs >= 1e9) return `${nf(value / 1e9, 2)} Gbps`
    if (abs >= 1e6) return `${nf(value / 1e6, 2)} Mbps`
    if (abs >= 1e3) return `${nf(value / 1e3, 1)} kbps`
    return `${nf(value, 0)} bps`
  }
  if (unit === 'percent') return `${nf(value, 1)}%`
  if (unit === 'ms') return `${nf(value, 1)} ms`
  if (unit === 'count') return nf(value, 0)
  return `${nf(value, 2)} ${unit}`
}

/**
 * Deterministic gap-preserving downsampling (bucket min/max envelope) so high-point-count
 * time series stay crisp and never erase spikes or bridge `null` gaps.
 */
export function downsampleSeriesPoints(
  points: readonly TimeSeriesPoint[],
  maxPoints = 360,
): readonly TimeSeriesPoint[] {
  if (points.length <= maxPoints || maxPoints < 4) return points
  const out: TimeSeriesPoint[] = []
  const bucketSize = points.length / Math.floor(maxPoints / 2)
  for (let start = 0; start < points.length; start += bucketSize) {
    const end = Math.min(points.length, Math.floor(start + bucketSize))
    let minPt: TimeSeriesPoint | null = null
    let maxPt: TimeSeriesPoint | null = null
    let hasNull = false
    let nullTs = points[Math.floor(start)]!.ts
    for (let i = Math.floor(start); i < end; i += 1) {
      const pt = points[i]!
      if (pt.value === null) {
        hasNull = true
        nullTs = pt.ts
      } else {
        if (!minPt || pt.value < minPt.value!) minPt = pt
        if (!maxPt || pt.value > maxPt.value!) maxPt = pt
      }
    }
    if (hasNull && !minPt) {
      out.push({ ts: nullTs, value: null, quality: 'missing' })
    } else if (minPt && maxPt) {
      if (minPt.ts <= maxPt.ts) {
        out.push(minPt)
        if (maxPt !== minPt) out.push(maxPt)
      } else {
        out.push(maxPt)
        if (maxPt !== minPt) out.push(minPt)
      }
      if (hasNull) out.push({ ts: nullTs, value: null, quality: 'missing' })
    }
  }
  return out
}

const DEFAULT_SERIES_COLORS = ['#8c9eff', '#52c7a5', '#e9c46a', '#7cc8ef', '#b7a0ef', '#ef777e']

export interface TimeSeriesChartProps {
  title?: string
  series: readonly TimeSeries[]
  ranges?: readonly TimeSeriesRangeOption[]
  selectedRange?: string
  onSelectRange?: (id: string) => void
  maxPoints?: number
  height?: number
  /** Optional explicit full-window x-axis bounds (Unix ms) so sparse series never collapse the axis. */
  fromTs?: number
  toTs?: number
  /** Explicit missing/outage spans (Unix ms) rendered as shaded gap bands, never zero-filled. */
  missingIntervals?: readonly TimeSeriesMissingInterval[]
  partialLabel?: string
  missingLabel?: string
  coverageText?: string
  downsampledNotice?: string
  locale?: string
  motion?: 'off' | 'standard'
  badge?: { status: SemanticStatus; label: string }
  emptyTitle?: string
  emptyDescription?: string
  tableToggleLabel?: string
  chartToggleLabel?: string
  sourceLabel?: string
  demoNotice?: string
}

export function TimeSeriesChart({
  title,
  series,
  ranges,
  selectedRange,
  onSelectRange,
  maxPoints = 360,
  height = 240,
  fromTs,
  toTs,
  missingIntervals,
  partialLabel = 'partial',
  missingLabel = 'missing',
  coverageText,
  downsampledNotice,
  locale = 'en',
  motion = 'standard',
  badge,
  emptyTitle = 'No series data',
  emptyDescription,
  tableToggleLabel = 'Table view',
  chartToggleLabel = 'Chart view',
  sourceLabel,
  demoNotice,
}: TimeSeriesChartProps) {
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set())
  const [showTable, setShowTable] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<ReturnType<typeof init> | null>(null)

  const units = useMemo(() => {
    const uniq: TimeSeriesUnit[] = []
    for (const s of series) {
      if (!uniq.includes(s.unit)) uniq.push(s.unit)
    }
    return uniq.slice(0, 2)
  }, [series])

  const prepared = useMemo(
    () =>
      series.map((s, idx) => ({
        ...s,
        color: s.color ?? DEFAULT_SERIES_COLORS[idx % DEFAULT_SERIES_COLORS.length]!,
        yAxisIndex: Math.max(0, Math.min(1, units.indexOf(s.unit))),
        sampled: downsampleSeriesPoints(s.points, maxPoints),
      })),
    [series, units, maxPoints],
  )

  const hasAnyPoint = prepared.some((s) => s.sampled.length > 0)

  const option = useMemo<TimeSeriesOption>(() => {
    const visible = prepared.filter((s) => !hiddenIds.has(s.id))
    return {
      animation: motion !== 'off',
      animationDuration: motion === 'off' ? 0 : 180,
      grid: { left: 16, right: units.length > 1 ? 16 : 18, top: 26, bottom: 16, containLabel: true },
      tooltip: {
        trigger: 'axis',
        confine: true,
        backgroundColor: 'var(--dc-elevated, #202329)',
        borderColor: 'var(--dc-border, #30343c)',
        textStyle: { color: 'var(--dc-text, #e4e7ec)', fontSize: 12 },
      },
      xAxis: {
        type: 'time',
        min: fromTs,
        max: toTs,
        splitNumber: 4,
        axisLine: { lineStyle: { color: 'var(--dc-border, #30343c)' } },
        axisLabel: { color: 'var(--dc-muted, #a3a9b6)', fontSize: 11, hideOverlap: true, showMinLabel: false, margin: 10 },
        splitLine: { show: false },
      },
      yAxis: units.map((unit, idx) => ({
        type: 'value' as const,
        name: unit === 'bytes/s' ? 'B/s' : unit === 'bits/s' ? 'bit/s' : unit,
        minInterval: unit === 'bytes/s' || unit === 'bits/s' || unit === 'bytes' || unit === 'count' ? 1 : undefined,
        position: idx === 0 ? ('left' as const) : ('right' as const),
        nameTextStyle: { color: 'var(--dc-muted, #a3a9b6)', fontSize: 11 },
        axisLabel: {
          color: 'var(--dc-muted, #a3a9b6)',
          fontSize: 11,
          formatter: (val: number) => formatUnitValue(val, unit, locale),
        },
        splitLine: { lineStyle: { color: 'var(--dc-chart-grid, #30343c)', opacity: 0.45 } },
      })),
      series: visible.map((s, sIdx) => {
        const nonNullCount = s.sampled.filter((pt) => pt.value !== null).length
        const markAreas =
          sIdx === 0 && missingIntervals && missingIntervals.length > 0
            ? missingIntervals.map((mi) => [
                {
                  xAxis: mi.fromTs,
                  name: missingLabel,
                  itemStyle: { color: 'rgba(239, 119, 126, 0.11)', borderColor: 'rgba(239, 119, 126, 0.28)', borderWidth: 1, borderType: 'dashed' as const },
                },
                { xAxis: mi.toTs },
              ])
            : undefined
        return {
          id: s.id,
          name: `${s.label} (${s.unit === 'bytes/s' ? 'B/s' : s.unit === 'bits/s' ? 'bit/s' : s.unit})`,
          type: 'line' as const,
          yAxisIndex: s.yAxisIndex,
          showSymbol: nonNullCount <= 3,
          symbol: 'circle',
          symbolSize: 7,
          connectNulls: false,
          smooth: false,
          lineStyle: { width: 2, color: s.color },
          itemStyle: { color: s.color },
          areaStyle: { opacity: 0.08 },
          markArea: markAreas
            ? {
                silent: true,
                label: { show: false },
                data: markAreas as NonNullable<MarkAreaComponentOption['data']>,
              }
            : undefined,
          data: s.sampled.map((pt) => {
            if (pt.quality === 'partial' && pt.value !== null) {
              return {
                value: [pt.ts, pt.value],
                symbol: 'diamond',
                symbolSize: 8,
                showSymbol: true,
                itemStyle: {
                  color: 'var(--dc-canvas, #101114)',
                  borderColor: 'var(--dc-warning, #e9c46a)',
                  borderWidth: 2,
                },
              }
            }
            return [pt.ts, pt.value]
          }),
        }
      }),
    }
  }, [prepared, hiddenIds, units, locale, motion, fromTs, toTs, missingIntervals, missingLabel])

  useEffect(() => {
    const el = containerRef.current
    if (!el || showTable || !hasAnyPoint) return
    const chart = init(el, undefined, { renderer: 'svg' })
    chartRef.current = chart
    let raf = 0
    const onResize = () => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        chart.resize()
      })
    }
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : undefined
    ro?.observe(el)
    return () => {
      ro?.disconnect()
      if (raf) cancelAnimationFrame(raf)
      chart.dispose()
      chartRef.current = null
    }
  }, [showTable, hasAnyPoint])

  useEffect(() => {
    if (!showTable && hasAnyPoint) {
      chartRef.current?.setOption(option, { notMerge: true })
    }
  }, [option, showTable, hasAnyPoint])

  const toggleSeries = (id: string) => {
    setHiddenIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <section className="dc-ts-card" aria-label={title ?? 'Time series chart'}>
      <header className="dc-ts-header">
        <div className="dc-ts-title-group">
          {title && <h3>{title}</h3>}
          {badge && <StatusBadge status={badge.status} label={badge.label} />}
          {coverageText && <span className="dc-muted">{coverageText}</span>}
          {downsampledNotice && <StatusBadge status="info" label={downsampledNotice} />}
          {demoNotice && <span className="dc-demo-pill">{demoNotice}</span>}
        </div>
        <div className="dc-ts-controls">
          {ranges && ranges.length > 0 && onSelectRange && (
            <div className="dc-segmented" role="group" aria-label="Time range">
              {ranges.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={['dc-seg-btn', selectedRange === r.id ? 'dc-seg-active' : ''].filter(Boolean).join(' ')}
                  aria-pressed={selectedRange === r.id}
                  onClick={() => onSelectRange(r.id)}
                >
                  {r.label}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            className="dc-button"
            aria-pressed={showTable}
            onClick={() => setShowTable((v) => !v)}
          >
            {showTable ? chartToggleLabel : tableToggleLabel}
          </button>
        </div>
      </header>

      <div className="dc-ts-legend" role="group" aria-label="Series legend">
        {prepared.map((s) => {
          const hidden = hiddenIds.has(s.id)
          const latest = [...s.points].reverse().find((p) => p.value !== null)?.value ?? null
          return (
            <button
              key={s.id}
              type="button"
              className={['dc-legend-pill', hidden ? 'dc-legend-hidden' : ''].filter(Boolean).join(' ')}
              aria-pressed={!hidden}
              onClick={() => toggleSeries(s.id)}
            >
              <span className="dc-legend-swatch" style={{ background: s.color }} aria-hidden="true" />
              <span>{s.label}</span>
              <strong>{formatUnitValue(latest, s.unit, locale)}</strong>
              {s.coverage !== undefined && (
                <span className="dc-muted">({Math.round(s.coverage * 100)}%)</span>
              )}
            </button>
          )
        })}
      </div>

      {!hasAnyPoint ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : showTable ? (
        <div className="dc-table-scroll">
          <table className="dc-data-table">
            <thead>
              <tr>
                <th>Series</th>
                <th>Unit</th>
                <th>Samples</th>
                <th>Latest</th>
                <th>Min</th>
                <th>Max</th>
                <th>{partialLabel}</th>
                <th>{missingLabel}</th>
              </tr>
            </thead>
            <tbody>
              {prepared.map((s) => {
                const nums = s.points.map((p) => p.value).filter((v): v is number => v !== null)
                const partials = s.points.filter((p) => p.quality === 'partial' && p.value !== null).length
                const gaps = s.points.length - nums.length
                const latest = nums.length > 0 ? nums[nums.length - 1] : null
                const min = nums.length > 0 ? Math.min(...nums) : null
                const max = nums.length > 0 ? Math.max(...nums) : null
                return (
                  <tr key={s.id}>
                    <td>{s.label}</td>
                    <td>{s.unit}</td>
                    <td>{s.points.length}</td>
                    <td>{formatUnitValue(latest, s.unit, locale)}</td>
                    <td>{formatUnitValue(min, s.unit, locale)}</td>
                    <td>{formatUnitValue(max, s.unit, locale)}</td>
                    <td>{partials}</td>
                    <td>{gaps}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={containerRef} className="dc-ts-canvas" style={{ height }} aria-hidden="true" />
      )}

      {sourceLabel && <footer className="dc-ts-footer">{sourceLabel}</footer>}
    </section>
  )
}

export interface SparklineProps {
  points: readonly TimeSeriesPoint[]
  width?: number
  height?: number
  color?: string
  ariaLabel: string
}

export function Sparkline({
  points,
  width = 120,
  height = 28,
  color = 'var(--dc-accent, #8c9eff)',
  ariaLabel,
}: SparklineProps) {
  const segments = useMemo(() => {
    const valid = points.map((p) => p.value).filter((v): v is number => v !== null)
    if (valid.length === 0 || points.length < 2) return []
    const min = Math.min(...valid)
    const max = Math.max(...valid)
    const span = max - min || 1
    const segs: string[] = []
    let current: string[] = []
    points.forEach((pt, idx) => {
      if (pt.value === null) {
        if (current.length > 0) {
          segs.push(current.join(' '))
          current = []
        }
        return
      }
      const x = ((idx / (points.length - 1)) * (width - 4) + 2).toFixed(1)
      const y = (height - 3 - ((pt.value - min) / span) * (height - 6)).toFixed(1)
      current.push(`${current.length === 0 ? 'M' : 'L'}${x},${y}`)
    })
    if (current.length > 0) segs.push(current.join(' '))
    return segs
  }, [points, width, height])

  return (
    <svg
      className="dc-sparkline"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={ariaLabel}
    >
      {segments.map((d, i) => (
        <path key={i} d={d} fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  )
}
