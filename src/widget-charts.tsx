import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { init, use } from 'echarts/core';
import type { ComposeOption } from 'echarts/core';
import { BarChart, TreemapChart } from 'echarts/charts';
import type { BarSeriesOption, TreemapSeriesOption } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import type { GridComponentOption, TooltipComponentOption } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import type { Locale, ReadModel, SeriesModel, TableModel, WidgetVariant } from './contracts.js';
import type { WidgetSettings } from './widget-catalog.js';
import { chartPalette, copy, dateKey, dateLabel, effectiveUnit, isFiniteValue, numberLabel, rowLimit, timezone } from './widget-format.js';

use([BarChart, TreemapChart, GridComponent, TooltipComponent, SVGRenderer]);

type ChartOption = ComposeOption<BarSeriesOption | TreemapSeriesOption | GridComponentOption | TooltipComponentOption>;
type ChartProps = { model: ReadModel; settings: WidgetSettings; locale: Locale; variant: WidgetVariant };
type Point = { timestamp: number; at: string; value: number | null };
type NumericSeries = { id: string; label: string; points: Point[] };
type Category = { key: string; name: string; value: number };

const WIDTH = 320;
const HEIGHT = 120;

function normalizeSeries(model: SeriesModel): NumericSeries[] {
  return model.series.slice(0, 12).map(series => ({
    id: series.id,
    label: series.label,
    points: series.points.flatMap(point => {
      const timestamp = Date.parse(point.at);
      return Number.isFinite(timestamp)
        ? [{ timestamp, at: point.at, value: isFiniteValue(point.value) ? point.value : null }]
        : [];
    }).sort((left, right) => left.timestamp - right.timestamp),
  }));
}

function plotSample(points: Point[], limit = 160): Point[] {
  if (points.length <= limit) return points;
  const sampled: Point[] = [];
  let previous = 0;
  for (let index = 0; index < limit; index += 1) {
    const next = Math.floor(index * (points.length - 1) / (limit - 1));
    const skippedGap = points.slice(previous + 1, next).find(point => point.value === null);
    if (index > 0 && skippedGap) sampled.push(skippedGap);
    const point = points[next];
    if (point) sampled.push(point);
    previous = next;
  }
  return sampled;
}

function axisCoordinate(value: number, min: number, max: number): number {
  const scale = Math.max(Math.abs(min), Math.abs(max), 1);
  return min === max ? 0.5 : (value / scale - min / scale) / (max / scale - min / scale);
}

function splitPoints(points: Point[], coordinates: (point: Point, value: number) => string): string[][] {
  const segments: string[][] = [];
  let active: string[] = [];
  for (const point of points) {
    if (point.value === null) {
      if (active.length) segments.push(active);
      active = [];
    } else {
      active.push(coordinates(point, point.value));
    }
  }
  if (active.length) segments.push(active);
  return segments;
}

function ChartData({ children, label }: { children: ReactNode; label: string }) {
  return <details className="dc-widget-chart-data">
    <summary>{label}</summary>
    {children}
  </details>;
}

function SeriesChart({ model, settings, locale, variant, style }: Omit<ChartProps, 'model'> & {
  model: SeriesModel;
  style: 'line' | 'area' | 'sparkline';
}) {
  const series = normalizeSeries(model);
  const points = series.flatMap(item => item.points);
  const values = points.flatMap(point => point.value === null ? [] : [point.value]);
  if (!values.length) return null;
  const extent = values.reduce(([min, max], value) => [Math.min(min, value), Math.max(max, value)] as const, [Infinity, -Infinity] as const);
  const [minTime, maxTime] = points.reduce(([min, max], point) => [Math.min(min, point.timestamp), Math.max(max, point.timestamp)] as const, [Infinity, -Infinity] as const);
  const [min, max] = extent;
  const logicalHeight = style === 'sparkline' ? 55 : HEIGHT;
  const maxY = logicalHeight - 5;
  const bottom = maxY.toFixed(2);
  const x = (timestamp: number) => (6 + axisCoordinate(timestamp, minTime, maxTime) * (WIDTH - 12)).toFixed(2);
  const y = (value: number) => (maxY - axisCoordinate(value, min, max) * (maxY - 5)).toFixed(2);
  const unit = effectiveUnit(settings, model.unit);
  const zone = timezone(settings, model.timeZone);
  const palette = chartPalette();
  const latest = series[0]?.points.findLast(point => point.value !== null);
  const text = copy[locale];

  return <figure className={'dc-widget-series dc-widget-series-' + style}>
    {style === 'sparkline' && latest && <strong className="dc-widget-number">{numberLabel(latest.value, locale, settings, { unit })}</strong>}
    <svg className="dc-widget-series-plot" viewBox={'0 0 ' + WIDTH + ' ' + logicalHeight} aria-hidden="true" preserveAspectRatio="none">
      {style !== 'sparkline' && [0.2, 0.5, 0.8].map(tick => <line key={tick} x1="0" y1={logicalHeight * tick} x2={WIDTH} y2={logicalHeight * tick} className="dc-widget-grid-line" />)}
      {series.map((item, index) => {
        const color = palette[index % palette.length];
        const segments = splitPoints(plotSample(item.points), (point, value) => x(point.timestamp) + ',' + y(value));
        return <g key={item.id} stroke={color}>
          {segments.map((segment, segmentIndex) => {
            const first = segment[0]?.split(',')[0];
            const last = segment.at(-1)?.split(',')[0];
            if (!first || !last) return null;
            if (segment.length === 1) {
              const [cx, cy] = segment[0]!.split(',');
              return <circle key={segmentIndex} cx={cx} cy={cy} r={3} fill={color} />;
            }
            return <g key={segmentIndex}>
              {style === 'area' && <polygon points={first + ',' + bottom + ' ' + segment.join(' ') + ' ' + last + ',' + bottom} fill={color} fillOpacity="0.13" stroke="none" />}
              <polyline className="dc-widget-series-line" points={segment.join(' ')} fill="none" vectorEffect="non-scaling-stroke" />
            </g>;
          })}
        </g>;
      })}
    </svg>
    {style !== 'sparkline' && variant !== 'compact' && <div className="dc-widget-axis-labels">
      <span>{numberLabel(min, locale, settings, { unit })}</span>
      <span>{numberLabel(max, locale, settings, { unit })}</span>
    </div>}
    {style !== 'sparkline' && variant !== 'compact' && <figcaption className="dc-widget-axis-labels">
      <span>{dateLabel(new Date(minTime).toISOString(), locale, zone, true)}</span>
      <span>{dateLabel(new Date(maxTime).toISOString(), locale, zone, true)}</span>
    </figcaption>}
    {style !== 'sparkline' && settings.showLegend !== false && <ul className="dc-widget-legend">
      {series.map((item, index) => <li key={item.id}>
        <i aria-hidden="true" style={{ background: palette[index % palette.length] }} />
        <span>{item.label}</span>
      </li>)}
    </ul>}
    <ChartData label={text.chart}>
      {series.map(item => <div key={item.id} className="dc-widget-chart-description">
        <strong>{item.label}</strong>
        <ul>
          {item.points.slice(-8).map((point, index) => <li key={point.at + ':' + index}>
            <time dateTime={point.at}>{dateLabel(point.at, locale, zone)}</time>
            <span>{numberLabel(point.value, locale, settings, { unit })}</span>
          </li>)}
        </ul>
        {item.points.length > 8 && <small>{text.dataOmitted}</small>}
      </div>)}
    </ChartData>
  </figure>;
}

function categoryName(row: TableModel['rows'][number], model: TableModel, index: number, locale: Locale): string {
  const first = model.columns.find(column => typeof row[column.key] === 'string');
  const value = first ? row[first.key] : undefined;
  return typeof value === 'string' && value ? value : new Intl.NumberFormat(locale).format(index + 1);
}

function categoriesOf(model: ReadModel, locale: Locale): Category[] {
  if (model.kind === 'series') {
    return normalizeSeries(model).flatMap(series => {
      const last = series.points.findLast(point => point.value !== null);
      return last && last.value !== null ? [{ key: series.id, name: series.label, value: last.value }] : [];
    });
  }
  if (model.kind === 'table') {
    const valueColumn = model.columns.find(column => model.rows.some(row => isFiniteValue(row[column.key])));
    return valueColumn ? model.rows.flatMap((row, index) => {
      const value = row[valueColumn.key];
      return isFiniteValue(value) ? [{ key: String(index), name: categoryName(row, model, index, locale), value }] : [];
    }) : [];
  }
  if (model.kind === 'quota') {
    const quota = model.windows[0];
    if (!quota || !isFiniteValue(quota.used) || !isFiniteValue(quota.limit) || quota.used < 0 || quota.limit <= 0) return [];
    return [
      { key: 'used', name: copy[locale].used, value: quota.used },
      { key: 'remaining', name: copy[locale].remaining, value: Math.max(quota.limit - quota.used, 0) },
    ];
  }
  return [];
}

function modelUnit(model: ReadModel): string | undefined {
  if (model.kind === 'series') return model.unit;
  if (model.kind === 'quota') return model.windows[0]?.unit;
  return undefined;
}

function shareOf(item: Category, categories: Category[]): number {
  const scale = categories.reduce((max, value) => Math.max(max, value.value), 0);
  if (!scale) return 0;
  return (item.value / scale) / categories.reduce((sum, value) => sum + value.value / scale, 0) * 100;
}

function DonutChart({ model, settings, locale, variant }: ChartProps) {
  const categories = categoriesOf(model, locale).filter(item => item.value >= 0).slice(0, rowLimit(settings, variant));
  if (!categories.some(item => item.value > 0)) return null;
  const unit = effectiveUnit(settings, modelUnit(model));
  const palette = chartPalette();
  let offset = 0;
  return <figure className="dc-widget-donut">
    <svg viewBox="0 0 100 100" aria-hidden="true" className="dc-widget-donut-plot">
      <circle cx="50" cy="50" r="38" className="dc-widget-donut-track" />
      {categories.map((item, index) => {
        const share = shareOf(item, categories);
        const before = offset;
        offset += share;
        return share > 0.001 && <circle key={item.key} cx="50" cy="50" r="38" pathLength="100"
          transform="rotate(-90 50 50)" stroke={palette[index % palette.length]} fill="none" strokeWidth="11"
          strokeDasharray={share + ' ' + Math.max(100 - share, 0)} strokeDashoffset={-before} />;
      })}
    </svg>
    <figcaption>
      {settings.showLegend !== false ? <ul className="dc-widget-legend dc-widget-category-legend">
        {categories.map((item, index) => <li key={item.key}>
          <i aria-hidden="true" style={{ background: palette[index % palette.length] }} />
          <span>{item.name}</span>
          <strong>{numberLabel(item.value, locale, settings, { unit })}</strong>
        </li>)}
      </ul> : <ChartData label={copy[locale].chart}><CategoryValues categories={categories} settings={settings} locale={locale} unit={unit} /></ChartData>}
    </figcaption>
  </figure>;
}

function CategoryValues({ categories, settings, locale, unit }: {
  categories: Category[];
  settings: WidgetSettings;
  locale: Locale;
  unit?: string;
}) {
  return <ul>{categories.map(item => <li key={item.key}>{item.name} <strong>{numberLabel(item.value, locale, settings, { unit })}</strong></li>)}</ul>;
}

function ComplexChart({ option, accessible, locale }: {
  option: ChartOption;
  accessible: ReactNode;
  locale: Locale;
}) {
  const target = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ReturnType<typeof init> | null>(null);

  useEffect(() => {
    const element = target.current;
    if (!element) return;
    const chart = init(element, undefined, { renderer: 'svg' });
    chartRef.current = chart;
    const resize = () => chart.resize();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : undefined;
    if (observer) observer.observe(element);
    else window.addEventListener('resize', resize);
    return () => {
      observer?.disconnect();
      if (!observer) window.removeEventListener('resize', resize);
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    chartRef.current?.setOption(option, true);
  }, [option]);

  return <figure className="dc-widget-complex-chart">
    <div className="dc-widget-echarts" ref={target} aria-hidden="true" />
    <ChartData label={copy[locale].chart}>{accessible}</ChartData>
  </figure>;
}

function Treemap({ model, settings, locale, variant }: ChartProps) {
  const categories = categoriesOf(model, locale).filter(item => item.value > 0).sort((a, b) => b.value - a.value).slice(0, rowLimit(settings, variant));
  if (!categories.length) return null;
  const unit = effectiveUnit(settings, modelUnit(model));
  const option: ChartOption = {
    animation: false,
    textStyle: { fontFamily: 'inherit' },
    color: [...chartPalette()],
    series: [{
      type: 'treemap',
      data: categories.map(item => ({ name: item.name, value: item.value / categories[0]!.value })),
      nodeClick: false,
      roam: false,
      breadcrumb: { show: false },
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
      itemStyle: { borderColor: '#181a1f', borderWidth: 1, gapWidth: 2 },
      label: { show: settings.showLegend !== false, color: '#101114', overflow: 'truncate', fontSize: variant === 'compact' ? 10 : 12 },
    }],
  };
  return <ComplexChart option={option} accessible={<CategoryValues categories={categories} settings={settings} locale={locale} unit={unit} />} locale={locale} />;
}

function StackedBar({ model, settings, locale, variant }: ChartProps) {
  const zone = timezone(settings, model.kind === 'series' ? model.timeZone : undefined);
  const unit = effectiveUnit(settings, modelUnit(model));
  const limit = rowLimit(settings, variant);
  const series = model.kind === 'series' ? normalizeSeries(model) : [];
  const timestamps = [...new Set(series.flatMap(item => item.points.map(point => point.timestamp)))].sort((left, right) => left - right).slice(-limit);
  const categories = model.kind === 'table' ? categoriesOf(model, locale).slice(0, limit) : [];
  const values = series.map(item => {
    const byTime = new Map(item.points.map(point => [point.timestamp, point.value]));
    return { id: item.id, label: item.label, values: timestamps.map(timestamp => byTime.get(timestamp) ?? null) };
  });
  if (categories.length) values.push({ id: 'values', label: copy[locale].value, values: categories.map(item => item.value) });
  if (!values.some(item => item.values.some(isFiniteValue))) return null;
  const labels = categories.length ? categories.map(item => item.name)
    : timestamps.map(timestamp => dateLabel(new Date(timestamp).toISOString(), locale, zone, true));
  const palette = chartPalette();
  const option: ChartOption = {
    animation: false,
    color: [...palette],
    grid: { left: 4, right: 8, top: 7, bottom: 4, containLabel: true },
    xAxis: { type: 'category', data: labels, axisLabel: { show: variant !== 'compact', color: '#8a909c', fontSize: 11 } },
    yAxis: { type: 'value', axisLabel: { color: '#8a909c', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(120,128,145,.22)' } } },
    series: values.map(item => ({ name: item.label, type: 'bar', stack: 'recorded', barMaxWidth: 24, data: item.values.map(value => value ?? '-') })),
  };
  return <div>
    <ComplexChart option={option} locale={locale} accessible={<ul>{values.map(item => <li key={item.id}>
      <strong>{item.label}</strong>
      <ul>{item.values.map((value, index) => <li key={index}>{labels[index]} {numberLabel(value, locale, settings, { unit })}</li>)}</ul>
    </li>)}</ul>} />
    {settings.showLegend !== false && <ul className="dc-widget-legend">
      {values.map((item, index) => <li key={item.id}><i aria-hidden="true" style={{ background: palette[index % palette.length] }} />{item.label}</li>)}
    </ul>}
  </div>;
}

type HeatDay = { key: string; at: string; value: number | null; intensity: number };

export function calendarDays(model: SeriesModel, timeZone: string, count: number): HeatDay[] {
  const source = normalizeSeries(model)[0];
  if (!source?.points.length || !Number.isInteger(count) || count < 1 || count > 366) return [];
  const dayFormatter = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const byDay = new Map<string, number | null>();
  for (const point of source.points) {
    const key = dateKey(point.at, dayFormatter);
    if (key) byDay.set(key, point.value);
  }

  const lastPoint = source.points.at(-1);
  if (!lastPoint) return [];
  const lastDate = dateKey(lastPoint.at, dayFormatter);
  if (!lastDate) return [];
  const last = Date.parse(lastDate + 'T12:00:00Z');
  const days = Array.from({ length: count }, (_, index) => {
    const at = new Date(last - (count - 1 - index) * 86400000).toISOString();
    const key = at.slice(0, 10);
    return { key, at, value: byDay.get(key) ?? null };
  });
  const values = days.flatMap(day => day.value === null ? [] : [day.value]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  return values.length ? days.map(day => ({
    ...day,
    intensity: day.value === null ? 0 : 1 + Math.floor(axisCoordinate(day.value, min, max) * 3),
  })) : [];
}

function CalendarHeatmap({ model, settings, locale, variant }: Omit<ChartProps, 'model'> & { model: SeriesModel }) {
  const zone = timezone(settings, model.timeZone);
  const days = calendarDays(model, zone, variant === 'compact' ? 49 : variant === 'normal' ? 84 : 140);
  if (!days.length) return null;
  const unit = effectiveUnit(settings, model.unit);
  const weekStart = new Date(days[0]!.at).getUTCDay();
  const text = copy[locale];
  return <figure className="dc-widget-calendar">
    <div className="dc-widget-heat-grid" aria-hidden="true">
      {days.map((day, index) => <i key={day.key} data-intensity={day.intensity}
        style={index === 0 ? { gridRowStart: (weekStart + 6) % 7 + 1 } : undefined}
        title={dateLabel(day.at, locale, 'UTC', true) + ' · ' + numberLabel(day.value, locale, settings, { unit })} />)}
    </div>
    {settings.showLegend !== false && <figcaption className="dc-widget-axis-labels">
      <span>{dateLabel(days.at(0)!.at, locale, 'UTC', true)}</span>
      <span>{dateLabel(days.at(-1)!.at, locale, 'UTC', true)}</span>
    </figcaption>}
    <ChartData label={text.chart}>
      <ul>{days.filter(day => day.value !== null).slice(-14).map(day => <li key={day.key}>
        <time dateTime={day.key}>{dateLabel(day.at, locale, 'UTC', true)}</time>
        <span>{numberLabel(day.value, locale, settings, { unit })}</span>
      </li>)}</ul>
    </ChartData>
  </figure>;
}

export function renderChart(type: string, props: ChartProps): ReactNode {
  const { model } = props;
  switch (type) {
    case 'sparkline':
    case 'area':
    case 'line':
      return model.kind === 'series' ? SeriesChart({ ...props, model, style: type }) : null;
    case 'calendar-heatmap':
      return model.kind === 'series' ? CalendarHeatmap({ ...props, model }) : null;
    case 'donut': return DonutChart(props);
    case 'treemap': return Treemap(props);
    case 'stacked-bar': return StackedBar(props);
    default: return null;
  }
}
