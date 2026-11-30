import { Fragment, memo } from 'react';
import type { ReactNode } from 'react';
import type {
  EventsModel, GoalModel, Locale, Observation, ReadModel, StatusModel, StatusValue,
  TableModel, WidgetInstance, WidgetVariant, WorkflowModel,
} from './contracts.js';
import {
  getWidgetDefinition, safeWidgetUrl, validateWidgetSettings, validWidgetDate,
} from './widget-catalog.js';
import type { WidgetSettings } from './widget-catalog.js';
import { renderChart } from './widget-charts.js';
import { copy, dateLabel, isFiniteValue, numberLabel, rowLimit, settingText, statusCopy, timezone, widgetMessages, widgetStatus } from './widget-format.js';
import { useLocaleMessages } from './i18n-react.js';
import { useWidgetClock } from './widget-clock.js';
import type { ResolvedTheme } from './theme.js';
import { useDashboardTheme } from './theme-react.js';

export { getWidgetDefinition, validateWidgetSettings, widgetRegistry } from './widget-catalog.js';
export type { WidgetCategory, WidgetDefinition, WidgetSettings, WidgetSettingsSchema } from './widget-catalog.js';

export interface WidgetViewProps {
  instance: WidgetInstance;
  observation?: Observation;
  locale: Locale;
  timeZone?: string;
  variant: WidgetVariant;
  /** Override the clock for deterministic previews. */
  now?: number;
}

type DisplayProps = Omit<WidgetViewProps, 'observation' | 'instance'> & { settings: WidgetSettings };

function ExternalLink({ url, children }: { url: string; children: ReactNode }) {
  const href = safeWidgetUrl(url);
  return href ? <a href={href} target="_blank" rel="noreferrer noopener">{children}</a> : <span>{children}</span>;
}

function SummaryField({ label, children }: { label: string; children: ReactNode }) {
  return <div className="dc-widget-summary-field"><dt>{label}</dt><dd>{children}</dd></div>;
}

function StateBadge({ value, locale }: { value: StatusValue; locale: Locale }) {
  return <span className="dc-widget-badge" data-state={value}>{statusCopy(locale)[value]}</span>;
}

function Countdown({ target, locale, now, settings }: { target: string; locale: Locale; now?: number; settings: WidgetSettings }) {
  const clock = useWidgetClock(now);
  const targetMs = Date.parse(target);
  const remaining = Math.max(0, Math.ceil((targetMs - clock) / 1000));
  const labels = locale === 'zh-CN' ? ['天', '时', '分', '秒'] : locale === 'zh-TW' ? ['天', '時', '分', '秒']
    : locale === 'ja-JP' ? ['日', '時間', '分', '秒'] : ['d', 'h', 'm', 's'];
  const units = [Math.floor(remaining / 86400), Math.floor(remaining / 3600) % 24, Math.floor(remaining / 60) % 60, remaining % 60];
  const shown = units.some(Boolean)
    ? units.map((unit, index) => unit > 0 || (index === 3 && remaining < 60) ? numberLabel(unit, locale) + labels[index] : '').filter(Boolean).slice(0, 2).join(' ')
    : copy(locale).expired;
  return <div className="dc-widget-tally">
    <strong className="dc-widget-number dc-widget-countdown">{shown}</strong>
    <time dateTime={target}>{dateLabel(target, locale, timezone(settings))}</time>
  </div>;
}

function timelineItems(model: EventsModel) {
  return model.items.filter(item => validWidgetDate(item.at))
    .sort((left, right) => Date.parse(right.at) - Date.parse(left.at));
}

function Events({ model, locale, settings, variant, timeline }: Omit<DisplayProps, 'now'> & { model: EventsModel; timeline: boolean }) {
  const zone = timezone(settings, model.timeZone);
  const items = timelineItems(model);
  return <div>
    <ol className={timeline ? 'dc-widget-list dc-widget-timeline' : 'dc-widget-list'}>
      {items.slice(0, rowLimit(settings, variant)).map(item => <li key={item.id}>
        <div className="dc-widget-list-main">
          <strong>{item.title}</strong>
          {item.status && <StateBadge value={item.status} locale={locale} />}
        </div>
        <time dateTime={item.at}>{dateLabel(item.at, locale, zone)}</time>
        {variant !== 'compact' && item.detail && <span className="dc-widget-detail">{item.detail}</span>}
      </li>)}
    </ol>
    {items.length > rowLimit(settings, variant) && <small className="dc-widget-detail">{copy(locale).dataOmitted}</small>}
  </div>;
}

function statusItems(model: StatusModel, { variant, locale }: DisplayProps, services: boolean) {
  const items = model.items.slice(0, variant === 'compact' ? 2 : variant === 'expanded' ? 16 : 5);
  const healthy = model.items.filter(item => item.status === 'healthy').length;
  return <div>
    {!services && variant !== 'compact' && <div className="dc-widget-host-summary">
      <strong>{numberLabel(healthy, locale)} / {numberLabel(model.items.length, locale)}</strong>
      <span>{statusCopy(locale).healthy}</span>
    </div>}
    <ul className={'dc-widget-list ' + (services ? 'dc-widget-service-list' : 'dc-widget-host-list')}>
      {items.map(item => <li key={item.id}>
        <div className="dc-widget-list-main">
          <strong>{item.href ? <ExternalLink url={item.href}>{item.label}</ExternalLink> : item.label}</strong>
          <StateBadge value={item.status} locale={locale} />
        </div>
        {item.detail && <span className="dc-widget-detail">{item.detail}</span>}
      </li>)}
    </ul>
  </div>;
}

function TableContents({ model, locale, settings, variant, list }: DisplayProps & { model: TableModel; list: boolean }) {
  const limit = rowLimit(settings, variant);
  const columns = variant === 'compact' ? model.columns.slice(0, 2) : model.columns;
  const text = copy(locale);
  const format = (value: unknown) => value === null || value === undefined ? text.unknown : typeof value === 'number'
    ? numberLabel(value, locale)
    : typeof value === 'boolean' ? (locale === 'zh-CN' ? (value ? '是' : '否') : (value ? 'Yes' : 'No'))
      : String(value);
  const rows = model.rows.slice(0, limit);
  if (list) return <ul className="dc-widget-list">{rows.map((row, index) =>
    <li key={index}>{columns.map(column => <span key={column.key}><strong>{column.label} </strong>{format(row[column.key])}</span>)}</li>
  )}</ul>;
  return <div className="dc-widget-table-area">
    <table className="dc-widget-table">
      <thead><tr>{columns.map(column => <th key={column.key} scope="col">{column.label}</th>)}</tr></thead>
      <tbody>{rows.map((row, index) => <tr key={index}>
        {columns.map(column => <td key={column.key}>{format(row[column.key])}</td>)}
      </tr>)}</tbody>
    </table>
    {model.rows.length > rows.length && <small className="dc-widget-detail">{text.dataOmitted}</small>}
  </div>;
}

function markdownInline(input: string): ReactNode[] {
  const matcher = /\[([^\]\n]{1,160})\]\(([^\s)]+)\)|\*\*([^*\n]+)\*\*|`([^`\n]+)`/g;
  const parts: ReactNode[] = [];
  let end = 0;
  for (const match of input.matchAll(matcher)) {
    const start = match.index!;
    if (start > end) parts.push(input.slice(end, start));
    const [, label, url, bold, code] = match;
    if (label && url) parts.push(<ExternalLink key={start} url={url}>{label}</ExternalLink>);
    else if (bold) parts.push(<strong key={start}>{bold}</strong>);
    else if (code) parts.push(<code key={start}>{code}</code>);
    end = start + match[0].length;
  }
  if (end < input.length) parts.push(input.slice(end));
  return parts;
}

function markdownBlocks(text: string, variant: WidgetVariant): ReactNode[] {
  const lines = text.slice(0, 8192).replace(/\r\n?/g, '\n').split('\n').slice(0, variant === 'compact' ? 5 : 200);
  const output: ReactNode[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const current = lines[index]!;
    const key = index;
    if (!current.trim()) continue;
    if (/^```/.test(current)) {
      const content: string[] = [];
      while (++index < lines.length && !/^```/.test(lines[index]!)) content.push(lines[index]!);
      output.push(<pre key={key}><code>{content.join('\n')}</code></pre>);
    } else if (/^#{1,3} /.test(current)) {
      output.push(<h4 key={key}>{markdownInline(current.replace(/^#{1,3} /, ''))}</h4>);
    } else if (/^[-*] /.test(current)) {
      const items = [];
      while (index < lines.length && /^[-*] /.test(lines[index]!)) {
        items.push(<li key={index}>{markdownInline(lines[index]!.slice(2))}</li>);
        index += 1;
      }
      output.push(<ul key={key}>{items}</ul>);
      index -= 1;
    } else {
      output.push(<p key={key}>{markdownInline(current)}</p>);
    }
  }
  return output;
}

function quotaWindow(window: Extract<ReadModel, { kind: 'quota' }>['windows'][number], locale: Locale, settings: WidgetSettings) {
  const { used, limit, unit } = window;
  const valid = isFiniteValue(used) && isFiniteValue(limit) && limit > 0 && used >= 0;
  const percent = valid ? (used / limit) * 100 : null;
  const remaining = valid ? Math.max(limit - used, 0) : null;
  const text = copy(locale);
  return <section className="dc-widget-quota" key={window.id}>
    <div className="dc-widget-list-main">
      <strong>{window.label}</strong>
      <span className="dc-widget-quota-pct">{numberLabel(percent, locale, {}, { unit: '%' })}</span>
    </div>
    {isFiniteValue(percent) && <progress max={100} value={Math.min(percent, 100)} aria-label={window.label + ' · ' + text.used} data-exceeded={percent > 100} />}
    <dl className="dc-widget-summary">
      <SummaryField label={text.used}>{numberLabel(used, locale, settings, { unit })}</SummaryField>
      <SummaryField label={text.limit}>{numberLabel(limit, locale, settings, { unit })}</SummaryField>
      <SummaryField label={text.remaining}>{numberLabel(remaining, locale, settings, { unit })}</SummaryField>
    </dl>
    {window.resetsAt && validWidgetDate(window.resetsAt) && <div className="dc-widget-detail">
      {text.reset} <time dateTime={window.resetsAt}>{dateLabel(window.resetsAt, locale, timezone(settings))}</time>
    </div>}
  </section>;
}

function renderGoals(model: GoalModel, { variant, locale, settings }: DisplayProps) {
  const text = copy(locale);
  const validProgress = (value: unknown): value is number => isFiniteValue(value) && value >= 0 && value <= 100;
  return <ul className="dc-widget-list dc-widget-goals">
    {model.items.slice(0, variant === 'compact' ? 2 : variant === 'expanded' ? 15 : 5).map(item => <li key={item.id}>
      <div className="dc-widget-list-main"><strong>{item.title}</strong><StateBadge value={item.status} locale={locale} /></div>
      {validProgress(item.progress) ? <div className="dc-widget-goal-progress">
        <progress max={100} value={item.progress} aria-label={item.title + ' · ' + text.progress} />
        <span>{numberLabel(item.progress, locale, settings, { unit: '%' })}</span>
      </div> : <span className="dc-widget-detail">{text.progress} · {text.unknown}</span>}
      {variant !== 'compact' && item.detail && <span className="dc-widget-detail">{item.detail}</span>}
    </li>)}
  </ul>;
}

type WorkflowNode = WorkflowModel['nodes'][number];
type WorkflowGraph = { groups: WorkflowNode[][]; parents: ReadonlyMap<string, string[]> };

export function layoutWorkflow(model: WorkflowModel): WorkflowGraph | undefined {
  const groupLimit = 80;
  if (model.nodes.length > groupLimit || model.edges.length > groupLimit * 4) return undefined;
  const nodes = new Map(model.nodes.map(node => [node.id, node]));
  if (nodes.size !== model.nodes.length) return undefined;
  const parents = new Map(model.nodes.map(node => [node.id, [] as string[]]));
  const children = new Map(model.nodes.map(node => [node.id, [] as string[]]));
  const edgeKeys = new Set<string>();
  for (const { from, to } of model.edges) {
    if (from === to || !nodes.has(from) || !nodes.has(to)) return undefined;
    const key = JSON.stringify([from, to]);
    if (edgeKeys.has(key)) continue;
    edgeKeys.add(key);
    parents.get(to)!.push(from);
    children.get(from)!.push(to);
  }
  const remaining = new Map([...parents].map(([id, authors]) => [id, authors.length]));
  let layer = model.nodes.filter(node => remaining.get(node.id) === 0);
  let count = 0;
  const groups: WorkflowNode[][] = [];
  while (layer.length) {
    count += layer.length;
    groups.push(layer);
    const next: WorkflowNode[] = [];
    for (const node of layer) {
      for (const child of children.get(node.id)!) {
        const dependencies = remaining.get(child)! - 1;
        remaining.set(child, dependencies);
        if (!dependencies) next.push(nodes.get(child)!);
      }
    }
    layer = next;
  }
  return count === model.nodes.length ? { groups, parents } : undefined;
}

function workflow(model: WorkflowModel, { locale, variant }: DisplayProps) {
  const graph = layoutWorkflow(model);
  const text = copy(locale);
  if (!graph) return <div className="dc-widget-state" data-state="invalid">{text.invalidGraph}</div>;
  const nodeW = 102;
  const nodeH = 29;
  const columnW = 128;
  const rowH = 42;
  const width = graph.groups.length * columnW;
  const height = Math.max(...graph.groups.map(group => group.length)) * rowH;
  const placements = new Map(graph.groups.flatMap((group, stage) => group.map((node, slot) => [
    node.id, { node, x: stage * columnW + 6, y: (height - group.length * rowH) / 2 + slot * rowH + 6 },
  ] as const)));
  const points = [...placements.values()];
  const simplified = variant === 'compact' || graph.groups.length > 6;
  return <figure className="dc-widget-workflow">
    {!simplified && <svg viewBox={'0 0 ' + width + ' ' + height} aria-hidden="true">
      {points.flatMap(({ node, x, y }) => (graph.parents.get(node.id) ?? []).map(from => {
        const parent = placements.get(from)!;
        const a = parent.x + nodeW;
        const b = parent.y + nodeH / 2;
        const c = y + nodeH / 2;
        const mid = (x + a) / 2;
        return <g key={JSON.stringify([from, node.id])}>
          <path d={'M' + a + ',' + b + ' C' + mid + ',' + b + ' ' + mid + ',' + c + ' ' + x + ',' + c} className="dc-widget-workflow-edge" />
          <path d={'M' + (x - 5) + ',' + (c - 4) + ' L' + x + ',' + c + ' L' + (x - 5) + ',' + (c + 4)} className="dc-widget-workflow-edge" />
        </g>;
      }))}
      {points.map(({ node, x, y }) => {
        const characters = [...node.label];
        return <g key={node.id} transform={'translate(' + x + ' ' + y + ')'}>
          <rect className="dc-widget-workflow-node" data-state={node.status} width={nodeW} height={nodeH} rx="5" />
          <text x="7" y="18">{characters.length > 13 ? characters.slice(0, 12).join('') + '…' : node.label}</text>
        </g>;
      })}
    </svg>}
    <details className="dc-widget-chart-data" open={simplified}>
      <summary>{text.dependencies}</summary>
      <ol className="dc-widget-workflow-groups">
        {graph.groups.map((group, index) => <li key={index}>
          <ul className="dc-widget-list">{group.map(node => <li key={node.id}>
            <div className="dc-widget-list-main"><strong>{node.label}</strong><StateBadge value={node.status} locale={locale} /></div>
            {graph.parents.get(node.id)?.map(parent => <small className="dc-widget-detail" key={parent}>{text.dependencies} · {placements.get(parent)!.node.label}</small>)}
          </li>)}</ul>
        </li>)}
      </ol>
    </details>
  </figure>;
}

function delta(model: ReadModel, { locale, settings }: DisplayProps): ReactNode {
  let current: number | null | undefined;
  let previous: number | null | undefined;
  let unit: string | undefined;
  if (model.kind === 'metric') ({ value: current, previous, unit } = model);
  else if (model.kind === 'series') {
    unit = model.unit;
    const values = [...(model.series[0]?.points ?? [])]
      .filter(point => validWidgetDate(point.at)).sort((left, right) => Date.parse(left.at) - Date.parse(right.at));
    current = values.at(-1)?.value;
    previous = values.at(-2)?.value;
  }
  if (!isFiniteValue(current) || !isFiniteValue(previous)) return null;
  const difference = current - previous;
  if (!isFiniteValue(difference)) return null;
  const text = copy(locale);
  const direction = difference > 0 ? text.signUp : difference < 0 ? text.signDown : text.signEqual;
  return <div className="dc-widget-tally">
    <strong className="dc-widget-number dc-widget-delta">{numberLabel(difference, locale, settings, { unit, signed: true })}</strong>
    <span className="dc-widget-detail">{direction}</span>
  </div>;
}

function localContent(type: string, settings: WidgetSettings, { locale, variant, now }: WidgetViewProps): ReactNode {
  if (type === 'markdown') {
    const text = settingText(settings, 'text');
    if (text) return <div className="dc-widget-markdown">{markdownBlocks(text, variant)}</div>;
  }
  if (type === 'link') {
    const url = settingText(settings, 'href');
    if (url) return <ExternalLink url={url}>{settingText(settings, 'label') ?? new URL(url).hostname}</ExternalLink>;
  }
  if (type === 'countdown') {
    const target = settingText(settings, 'targetAt');
    if (target) return <Countdown target={target} locale={locale} now={now} settings={settings} />;
  }
  return null;
}

function renderBody(type: string, model: ReadModel, props: DisplayProps, theme: ResolvedTheme): ReactNode {
  const { locale, variant, now, settings } = props;
  switch (type) {
    case 'metric':
      return model.kind === 'metric' && isFiniteValue(model.value) ? <div className="dc-widget-tally">
        <strong className="dc-widget-number">{numberLabel(model.value, locale, settings, { unit: model.unit })}</strong>
        {model.label && <span className="dc-widget-detail">{model.label}</span>}
      </div> : null;
    case 'delta': return delta(model, props);
    case 'quota': return model.kind === 'quota' && model.windows[0] ? quotaWindow(model.windows[0], locale, settings) : null;
    case 'multi-window': return model.kind === 'quota' && model.windows.length
      ? <div className="dc-widget-quota-windows">{model.windows.slice(0, rowLimit(settings, variant)).map(window => quotaWindow(window, locale, settings))}</div>
      : null;
    case 'countdown': {
      const clock = now ?? Date.now();
      const timestamps = model.kind === 'events' ? model.items.map(item => item.at) : model.kind === 'quota' ? model.windows.map(item => item.resetsAt) : [];
      const scheduled = timestamps
        .filter((value): value is string => typeof value === 'string' && validWidgetDate(value))
        .sort((left, right) => Date.parse(left) - Date.parse(right));
      const target = scheduled.find(value => Date.parse(value) >= clock) ?? scheduled.at(-1);
      return target ? <Countdown target={target} locale={locale} now={now} settings={settings} /> : null;
    }
    case 'host':
    case 'service':
      return model.kind === 'status' && model.items.length ? statusItems(model, props, type === 'service') : null;
    case 'timeline':
    case 'list':
      if (model.kind === 'events' && timelineItems(model).length) return <Events {...props} model={model} timeline={type === 'timeline'} />;
      if (type === 'list' && model.kind === 'table' && model.columns.length && model.rows.length) return <TableContents {...props} model={model} list />;
      return null;
    case 'table': return model.kind === 'table' && model.columns.length && model.rows.length ? <TableContents {...props} model={model} list={false} /> : null;
    case 'markdown': return model.kind === 'markdown' && model.text.trim()
      ? <div className="dc-widget-markdown">{markdownBlocks(model.text, variant)}</div>
      : null;
    case 'link': {
      const links = model.kind === 'links' ? model.items.filter(item => safeWidgetUrl(item.href)) : [];
      return links.length ? <ul className="dc-widget-list dc-widget-links">
        {links.slice(0, rowLimit(settings, variant)).map(item => <li key={item.id}>
          <ExternalLink url={item.href}>{item.label}</ExternalLink>
          {variant !== 'compact' && item.detail && <small className="dc-widget-detail">{item.detail}</small>}
        </li>)}
      </ul> : null;
    }
    case 'goal-progress': return model.kind === 'goal' && model.items.length ? renderGoals(model, props) : null;
    case 'workflow-dag': return model.kind === 'workflow' && model.nodes.length ? workflow(model, props) : null;
    default: return renderChart(type, { model, settings, locale, variant, theme });
  }
}

type ViewState = keyof Pick<ReturnType<typeof copy>, 'noData' | 'unavailable' | 'loading' | 'unsupported' | 'invalid'>;
function widgetState(state: ViewState, locale: Locale) {
  const text = copy(locale);
  return <div className="dc-widget-state" data-state={state} role="status">
    <strong>{text[state]}</strong>
    {state === 'invalid' && <small>{text.settingsError}</small>}
  </div>;
}

export const WidgetView = memo(function WidgetView(props: WidgetViewProps) {
  const theme = useDashboardTheme();
  useLocaleMessages(widgetMessages, props.locale);
  useLocaleMessages(widgetStatus, props.locale);
  const { instance, observation, locale, variant } = props;
  const definition = getWidgetDefinition(instance.type);
  const valid = validateWidgetSettings(instance.type, instance.settings);
  const settings = valid.ok ? { ...(props.timeZone ? { timeZone: props.timeZone } : {}), ...valid.value } : {};
  const text = copy(locale);
  const quality = observation?.quality;
  const timestamp = observation?.observedAt;
  let inner: ReactNode;
  let isDisplay = false;
  if (!definition) inner = widgetState('unsupported', locale);
  else if (!valid.ok) inner = widgetState('invalid', locale);
  else {
    const local = localContent(definition.type, settings, props);
    if (local) {
      inner = local;
      isDisplay = true;
    } else if (quality === 'unavailable' || quality === 'unsupported') inner = widgetState(quality, locale);
    else if (!observation) inner = widgetState(instance.sourceRef ? 'loading' : 'noData', locale);
    else if (!observation.model) inner = widgetState('noData', locale);
    else if (!definition.models.includes(observation.model.kind)) inner = widgetState('unsupported', locale);
    else {
      const body = renderBody(definition.type, observation.model, { ...props, settings }, theme);
      isDisplay = body !== null;
      inner = body ?? widgetState('noData', locale);
    }
  }
  const isLocal = !instance.sourceRef && definition?.capabilities.includes('local-content') && isDisplay;
  const zone = timezone(settings, observation?.model?.kind === 'series' || observation?.model?.kind === 'events' ? observation.model.timeZone : undefined);
  return <div className="dc-widget-view" data-variant={variant} data-widget={definition?.type ?? 'unsupported'} data-quality={quality}>
    {quality && (quality === 'stale' || quality === 'estimated' || (quality === 'measured' && isDisplay)) && !isLocal && <div className="dc-widget-quality" data-quality={quality}>
      <span>{text[quality]}</span>
      {timestamp && validWidgetDate(timestamp) && <time dateTime={timestamp}>{dateLabel(timestamp, locale, zone)}</time>}
    </div>}
    <Fragment>{inner}</Fragment>
  </div>;
});
