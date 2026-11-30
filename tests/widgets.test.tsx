import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Locale, Observation, ReadModel, SeriesModel, WidgetVariant } from '../src/contracts.js';
import { calendarDays } from '../src/widget-charts.js';
import { numberLabel } from '../src/widget-format.js';
import { WidgetView, getWidgetDefinition, layoutWorkflow, validateWidgetSettings, widgetRegistry } from '../src/widgets.js';

const at = '2025-05-10T23:30:00Z';
const before = '2025-05-09T23:30:00Z';
const later = '2025-05-12T04:00:00Z';
const now = Date.parse(at);
const status: ReadModel = { kind: 'status', items: [
  { id: 'host', label: 'Example host', status: 'healthy', detail: 'Capacity nominal' },
  { id: 'pending', label: 'Example job', status: 'pending' },
] };
const series: SeriesModel = { kind: 'series', unit: 'ms', series: [
  { id: 'a', label: 'First series', points: [{ at: before, value: 2 }, { at, value: null }, { at: later, value: 4 }] },
  { id: 'b', label: 'Second series', points: [{ at: before, value: 4 }, { at, value: 8 }, { at: later, value: 6 }] },
] };
const emptySeries: SeriesModel = { kind: 'series', series: [
  { id: 'empty', label: 'Empty series', points: [{ at, value: null }, { at: before, value: null }] },
] };
const metric: ReadModel = { kind: 'metric', value: 46, previous: 41, unit: 'ms', label: 'Test latency' };
const quota: ReadModel = { kind: 'quota', windows: [
  { id: 'a', label: 'Rolling window', unit: 'requests', used: 85, limit: 100, resetsAt: later },
  { id: 'b', label: 'Daily window', unit: 'requests', used: 5, limit: 40 },
] };
const events: ReadModel = { kind: 'events', items: [
  { id: 'run', title: 'Example run', at: later, status: 'pending', detail: 'Scheduled' },
  { id: 'visit', title: 'Example visit', at: before, status: 'healthy' },
] };
const table: ReadModel = { kind: 'table', columns: [{ key: 'title', label: 'Title' }, { key: 'count', label: 'Count' }, { key: 'enabled', label: 'Enabled' }],
  rows: [{ title: 'First row', count: 42, enabled: true }, { title: 'Second row', count: null, enabled: false }] };
const workflow: ReadModel = { kind: 'workflow', nodes: [
  { id: 'prepare', label: 'Prepare', status: 'healthy' },
  { id: 'check', label: 'Check', status: 'pending' },
], edges: [{ from: 'prepare', to: 'check' }] };
const markdown: ReadModel = { kind: 'markdown', text: '# Example note\n- **Read me**\n- [Helpful resource](https://example.org/)' };
const links: ReadModel = { kind: 'links', items: [
  { id: 'link', label: 'Example resource', href: 'https://example.org/', detail: 'Reference' },
] };
const goals: ReadModel = { kind: 'goal', items: [
  { id: 'full', title: 'Explicit progress', status: 'healthy', progress: 36, detail: 'Milestone reported' },
  { id: 'unknown', title: 'Unknown progress', status: 'unknown', progress: null },
] };

const fixture: Record<string, { model: ReadModel; expected: RegExp }> = {
  metric: { model: metric, expected: /46.*ms/ },
  delta: { model: metric, expected: /increased/ },
  sparkline: { model: series, expected: /dc-widget-series-sparkline/ },
  quota: { model: quota, expected: /Rolling window/ },
  'multi-window': { model: quota, expected: /Daily window/ },
  countdown: { model: events, expected: /datetime="2025-05-12T04:00:00Z"/i },
  host: { model: status, expected: /dc-widget-host-list/ },
  service: { model: status, expected: /dc-widget-service-list/ },
  list: { model: events, expected: /Example run/ },
  table: { model: table, expected: /<th scope="col">Title/ },
  markdown: { model: markdown, expected: /<h4>Example note/ },
  link: { model: links, expected: /target="_blank" rel="noreferrer noopener"/ },
  line: { model: series, expected: /dc-widget-series-line/ },
  area: { model: series, expected: /<polygon/ },
  'stacked-bar': { model: series, expected: /dc-widget-echarts.*First series/ },
  donut: { model: quota, expected: /dc-widget-donut-plot/ },
  treemap: { model: table, expected: /dc-widget-echarts.*First row/ },
  'calendar-heatmap': { model: series, expected: /dc-widget-heat-grid/ },
  timeline: { model: events, expected: /dc-widget-timeline/ },
  'goal-progress': { model: goals, expected: /value="36"/ },
  'workflow-dag': { model: workflow, expected: /Dependencies/ },
};

function render(type: string, options: {
  observation?: Observation;
  settings?: Record<string, string | number | boolean>;
  variant?: WidgetVariant;
  locale?: Locale;
  hasSource?: boolean;
} = {}) {
  return renderToStaticMarkup(<WidgetView variant={options.variant ?? 'normal'} locale={options.locale ?? 'en'}
    instance={{ id: 'fixture', type, title: 'Fixture', sourceRef: options.hasSource === false ? undefined : 'demo', settings: options.settings }}
    observation={options.observation} now={now} />);
}

function observed(model: ReadModel | undefined, quality: Observation['quality'] = 'measured'): Observation {
  return { sourceId: 'demo', quality, model, observedAt: at };
}

test('registry lists all distinct widget kinds and declares portable settings', () => {
  assert.equal(Object.keys(widgetRegistry).length, 21);
  assert.deepEqual(Object.keys(widgetRegistry).toSorted(), Object.keys(fixture).toSorted());
  for (const definition of Object.values(widgetRegistry)) {
    assert.equal(definition.sizes.length, 3);
    assert.equal(definition.version, 1);
    assert.notEqual(definition.title.en, definition.title['zh-CN']);
    assert.ok(definition.models.length > 0);
    assert.equal(definition.settingsSchema.additionalProperties, false);
    assert.ok(validateWidgetSettings(definition.type, undefined).ok);
  }
  assert.equal(getWidgetDefinition('multi-window-quota')?.type, 'multi-window');
  assert.equal(getWidgetDefinition('constructor'), undefined);
});

for (const [type, data] of Object.entries(fixture)) {
  for (const variant of ['normal', 'compact'] as const) {
    test(type + ' renders and handles source conditions at ' + variant, () => {
      assert.match(render(type, { variant, observation: observed(data.model) }), data.expected);
      assert.match(render(type, { variant, observation: observed(data.model, 'stale') }), /Stale/);
      assert.match(render(type, { variant, observation: observed(data.model, 'estimated') }), /Estimated/);
      assert.match(render(type, { variant, observation: observed(data.model, 'unavailable') }), /Unavailable/);
      assert.match(render(type, { variant, observation: observed(data.model, 'unsupported') }), /Unsupported/);
      assert.match(render(type, { variant, observation: observed(undefined) }), /No data yet/);
      assert.match(render(type, { variant }), /Loading/);
    });
  }
}

test('settings reject unknown, unsafe navigation, overflow and malformed time', () => {
  assert.deepEqual(validateWidgetSettings('metric', { precision: 7, injected: false }), { ok: false, errors: ['precision', 'injected'] });
  assert.ok(validateWidgetSettings('line', { timeZone: 'Asia/Tokyo', showLegend: false }).ok);
  assert.equal(validateWidgetSettings('line', { timeZone: 'Unknown/Fiction' }).ok, false);
  assert.equal(validateWidgetSettings('line', { showLegend: 'false' }).ok, false);
  assert.equal(validateWidgetSettings('countdown', { targetAt: '2025-05-10' }).ok, false);
  assert.equal(validateWidgetSettings('countdown', { targetAt: '2025-02-31T00:00:00Z' }).ok, false);
  assert.equal(validateWidgetSettings('link', { url: 'javascript:void(0)' }).ok, false);
  assert.equal(validateWidgetSettings('link', { url: 'https://name:example@example.org' }).ok, false);
  assert.ok(validateWidgetSettings('link', { url: 'https://example.org/' }).ok);
});

test('localized state and settings failure', () => {
  assert.match(render('quota', { locale: 'zh-CN', observation: observed(quota, 'stale') }), /已过期/);
  assert.match(render('metric', { locale: 'zh-CN', observation: observed(metric), settings: { precision: 30 } }), /控件设置无效/);
  assert.match(render('metric', { locale: 'zh-CN', observation: observed(undefined) }), /暂无数据/);
});

test('missing nonfinite readings and explicitly unknown progress are not rendered as zero', () => {
  assert.match(render('metric', { observation: observed({ kind: 'metric', value: Infinity }) }), /No data yet/);
  assert.match(render('metric', { observation: observed({ kind: 'metric', value: null }) }), /No data yet/);
  assert.match(render('metric', { observation: observed({ kind: 'metric', value: 0 }) }), /dc-widget-number">0</);
  assert.match(render('line', { observation: observed(emptySeries) }), /No data yet/);
  const progress = render('goal-progress', { observation: observed(goals) });
  assert.equal(progress.match(/<progress/g)?.length, 1);
  assert.match(progress, /Progress · Unknown/);
});

test('metrics preserve source units and format explicit percentage at the documented scale', () => {
  const result = render('metric', { settings: { unit: 'requests' }, observation: observed(metric) });
  assert.match(result, /46.*ms/);
  assert.doesNotMatch(result, /requests/);
  assert.equal(numberLabel(25, 'en', {}, { unit: '%' }), '25%');
});

test('invalid quota limit displays unknown instead of a progress value', () => {
  const result = render('quota', { observation: observed({ kind: 'quota', windows: [
    { id: 'unbound', label: 'No limit', limit: 0, used: 10, unit: 'requests' },
  ] }) });
  assert.doesNotMatch(result, /<progress/);
  assert.match(result, /Unknown/);
});

test('markdown displays literal markup and suppresses active or credential-bearing navigation', () => {
  const result = render('markdown', { hasSource: false, settings: { text: '# Title\n[Open](https://example.org/path) [unsafe](javascript:void)\n<em>literal</em>' } });
  assert.match(result, /<h4>Title<\/h4>/);
  assert.match(result, /href="https:\/\/example\.org\/path"/);
  assert.match(result, /&lt;em&gt;literal&lt;\/em&gt;/);
  assert.doesNotMatch(result, /href="javascript:|<em>/);
});

test('calendar groups observations by the selected civil day and preserves zero', () => {
  const input: SeriesModel = { kind: 'series', series: [{ id: 'a', label: 'a', points: [{ at, value: 0 }] }] };
  assert.equal(calendarDays(input, 'UTC', 2).at(-1)?.key, '2025-05-10');
  const local = calendarDays(input, 'Asia/Tokyo', 2);
  assert.equal(local.at(-1)?.key, '2025-05-11');
  assert.equal(local.at(-1)?.value, 0);
  assert.equal(local.at(0)?.value, null);
});

test('line draws a missing interval as a gap and limits high-density paths', () => {
  const points = Array.from({ length: 4096 }, (_, index) => ({
    at: new Date(now + index * 60_000).toISOString(), value: index % 40 === 20 ? null : index,
  }));
  const big = { kind: 'series', series: [{ id: 'a', label: 'a', points }] } satisfies SeriesModel;
  const markup = render('line', { observation: observed(big) });
  assert.doesNotMatch(markup, /NaN|Infinity/);
  assert.ok(markup.length < 24_000, 'bounded visual output');
  const first = render('line', { observation: observed(series) });
  assert.match(first, /shape|<circle/);
  assert.match(first, /<details class="dc-widget-chart-data">/);
});

test('workflow refuses cycles and missing edge endpoints', () => {
  assert.deepEqual(layoutWorkflow(workflow)?.groups.map(group => group.map(node => node.id)), [['prepare'], ['check']]);
  const cycle: ReadModel = { ...workflow, edges: [...workflow.edges, { from: 'check', to: 'prepare' }] };
  assert.equal(layoutWorkflow(cycle), undefined);
  assert.equal(layoutWorkflow({ ...workflow, edges: [{ from: 'unknown', to: 'check' }] }), undefined);
  assert.match(render('workflow-dag', { observation: observed(cycle) }), /Workflow contains invalid dependencies/);
});
