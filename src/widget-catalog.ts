import type { Locale, ReadModel, WidgetVariant } from './contracts.js';
import { localeBundle, validTimeZone } from './i18n.js';
import { catalogLabels } from './locales/catalog.js';

type FoundationLocale = 'en' | 'zh-CN';
type Copy = Record<FoundationLocale, string>;
type SettingValue = boolean | number | string;
export type WidgetSettings = Record<string, SettingValue>;
export type WidgetCategory = 'metrics' | 'operations' | 'records' | 'charts';
type ModelKind = ReadModel['kind'];
type WidgetSize = { w: number; h: number };
type SettingsProperty =
  | { type: 'boolean' }
  | { type: 'integer'; minimum: number; maximum: number }
  | { type: 'string'; maxLength: number; format?: 'time-zone' | 'date-time' | 'http-url' };
export type WidgetSettingsSchema = {
  type: 'object';
  properties: Readonly<Record<string, SettingsProperty>>;
  additionalProperties: false;
};

export interface WidgetDefinition {
  type: string;
  version: 1;
  category: WidgetCategory;
  title: Copy;
  description: Copy;
  min: WidgetSize;
  max: WidgetSize;
  sizes: readonly WidgetVariant[];
  models: readonly ModelKind[];
  query: { type: 'read-model'; accepts: readonly ModelKind[] };
  settingsSchema: WidgetSettingsSchema;
  capabilities: readonly ('data' | 'local-content' | 'navigation')[];
}

const sizes = ['compact', 'normal', 'expanded'] as const;
const numeric = { precision: { type: 'integer', minimum: 0, maximum: 6 }, unit: { type: 'string', maxLength: 24 } } as const;
const time = { timeZone: { type: 'string', maxLength: 64, format: 'time-zone' } } as const;
const listing = { limit: { type: 'integer', minimum: 1, maximum: 100 } } as const;
const legend = { showLegend: { type: 'boolean' } } as const;

function define(
  type: string,
  category: WidgetCategory,
  title: [string, string],
  description: [string, string],
  models: ModelKind[],
  properties: WidgetSettingsSchema['properties'],
  min: WidgetSize,
  capabilities: WidgetDefinition['capabilities'] = ['data'],
): WidgetDefinition {
  return {
    type,
    version: 1,
    category,
    title: { en: title[0], 'zh-CN': title[1] },
    description: { en: description[0], 'zh-CN': description[1] },
    min,
    max: { w: 24, h: 12 },
    sizes,
    models,
    query: { type: 'read-model', accepts: models },
    settingsSchema: { type: 'object', properties, additionalProperties: false },
    capabilities,
  };
}

const definitions = [
  define('metric', 'metrics', ['Metric', '指标'], ['One reading with its unit.', '显示单条读数及其单位。'], ['metric'], numeric, { w: 2, h: 1 }),
  define('delta', 'metrics', ['Delta', '变化量'], ['Change relative to a comparable reading.', '与可比读数的变化量。'], ['metric', 'series'], numeric, { w: 2, h: 1 }),
  define('sparkline', 'metrics', ['Sparkline', '迷你趋势'], ['Recent trend and latest recorded value.', '近期趋势及最新记录值。'], ['series'], numeric, { w: 2, h: 1 }),
  define('quota', 'metrics', ['Quota', '额度'], ['Recorded usage and remaining allowance.', '已记录用量及剩余额度。'], ['quota'], numeric, { w: 2, h: 1 }),
  define('multi-window', 'metrics', ['Quota windows', '多窗口额度'], ['Compare independent quota windows.', '比较独立的额度窗口。'], ['quota'], { ...numeric, ...time, ...listing }, { w: 2, h: 2 }),
  define('countdown', 'operations', ['Countdown', '倒计时'], ['Time remaining to an explicit deadline.', '到明确截止时间的剩余时长。'], ['events', 'quota'], { ...time, targetAt: { type: 'string', maxLength: 40, format: 'date-time' } }, { w: 2, h: 1 }, ['data', 'local-content']),
  define('host', 'operations', ['Host', '主机'], ['Host health and the latest status detail.', '主机健康状态与最新说明。'], ['status'], {}, { w: 2, h: 1 }),
  define('service', 'operations', ['Service', '服务'], ['Service state and current conditions.', '服务状态及当前情况。'], ['status'], {}, { w: 2, h: 1 }),
  define('list', 'records', ['List', '列表'], ['Compact list of recent records.', '显示近期记录的简明列表。'], ['events', 'table'], { ...listing, ...time }, { w: 2, h: 2 }),
  define('table', 'records', ['Table', '表格'], ['Structured records with a row limit.', '显示结构化记录，可设置行数上限。'], ['table'], listing, { w: 2, h: 2 }),
  define('markdown', 'records', ['Markdown', 'Markdown 文本'], ['Notes with safe heading, list, code and link formatting.', '支持安全标题、列表、代码和链接格式的笔记。'], ['markdown'], { text: { type: 'string', maxLength: 8192 } }, { w: 2, h: 2 }, ['data', 'local-content']),
  define('link', 'records', ['Links', '链接'], ['Operator-selected destinations.', '由用户选择的跳转目标。'], ['links'], { ...listing, href: { type: 'string', maxLength: 2048, format: 'http-url' }, label: { type: 'string', maxLength: 100 } }, { w: 2, h: 1 }, ['data', 'local-content', 'navigation']),
  define('line', 'charts', ['Line', '折线图'], ['A time series that preserves missing observations.', '保留缺失观测点的时间序列。'], ['series'], { ...numeric, ...time, ...legend }, { w: 2, h: 2 }),
  define('area', 'charts', ['Area', '面积图'], ['Time series with filled area and gaps.', '填充面积并保留缺失区间的时间序列。'], ['series'], { ...numeric, ...time, ...legend }, { w: 2, h: 2 }),
  define('stacked-bar', 'charts', ['Stacked bar', '堆叠柱状图'], ['Rows of comparable values grouped by category.', '按类别分组的有限可比较值。'], ['series', 'table'], { ...numeric, ...legend, ...listing }, { w: 2, h: 2 }),
  define('donut', 'charts', ['Donut', '环形图'], ['Proportions with a labelled legend.', '显示构成比例和标签图例。'], ['series', 'quota', 'table'], { ...numeric, ...legend, ...listing }, { w: 2, h: 2 }),
  define('treemap', 'charts', ['Treemap', '矩形树图'], ['Category sizes represented by nested rectangles.', '通过分区矩形表示类别大小。'], ['series', 'table'], { ...numeric, ...legend, ...listing }, { w: 2, h: 2 }),
  define('calendar-heatmap', 'charts', ['Calendar heatmap', '日历热力图'], ['Day-level observations in the selected time zone.', '按所选时区展示逐日观测值。'], ['series'], { ...numeric, ...time, ...legend }, { w: 2, h: 2 }),
  define('timeline', 'charts', ['Timeline', '时间线'], ['Chronological events with explicit timestamps.', '按时间排序显示带时间戳的事件。'], ['events'], { ...listing, ...time }, { w: 2, h: 2 }),
  define('goal-progress', 'operations', ['Goal progress', '目标进度'], ['Explicit milestone completion and goal state.', '显示已明确记录的里程碑和目标状态。'], ['goal'], numeric, { w: 2, h: 2 }),
  define('workflow-dag', 'operations', ['Workflow graph', '工作流图'], ['Workflow stages with their declared dependencies.', '显示工作流阶段及其声明的依赖关系。'], ['workflow'], {}, { w: 2, h: 2 }),
] satisfies WidgetDefinition[];

export const widgetRegistry: Readonly<Record<string, WidgetDefinition>> =
  Object.freeze(Object.fromEntries(definitions.map(definition => [definition.type, definition])));

function catalog(locale: FoundationLocale) {
  return catalogLabels(Object.fromEntries(definitions.map(item => [item.type, [item.title[locale], item.description[locale]]])));
}
export const catalogMessages = localeBundle('dc.catalog', catalog('en'), { 'zh-CN': catalog('zh-CN') }, {
  'zh-TW': () => import('./locales/zh-TW.js').then(module => module.catalog),
  'ja-JP': () => import('./locales/ja-JP.js').then(module => module.catalog),
});
export function getWidgetText(item: WidgetDefinition, locale: Locale, field: 'title' | 'description'): string {
  return catalogMessages.messages(locale)[item.type + '.' + field] ?? item[field].en;
}

export function getWidgetDefinition(type: string): WidgetDefinition | undefined {
  const canonical = type === 'multi-window-quota' ? 'multi-window' : type;
  return Object.hasOwn(widgetRegistry, canonical) ? widgetRegistry[canonical] : undefined;
}

export function safeWidgetUrl(value: string): string | undefined {
  if (value.length > 2048 || !/^https:\/\/[^/]/i.test(value) || /[\s\u0000-\u001f\u007f\\?#]/.test(value)) return undefined;
  try {
    const url = new URL(value);
    const hostname = url.hostname.replace(/\.$/, '').toLowerCase();
    if (url.protocol === 'https:' && !url.username && !url.password && url.href.length <= 2048 &&
      hostname !== 'localhost' && !hostname.endsWith('.localhost') && !hostname.startsWith('[') && !/^[\d.]+$/.test(hostname)) return url.href;
  } catch {
    return undefined;
  }
}

export function validWidgetDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match || !Number.isFinite(Date.parse(value))) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  if (month < 1 || month > 12 || day < 1 || hour > 23) return false;
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const maxDay = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return maxDay !== undefined && day <= maxDay;
}

function validFormat(format: string | undefined, value: string): boolean {
  if (format === 'http-url') return safeWidgetUrl(value) !== undefined;
  if (format === 'date-time') return validWidgetDate(value);
  if (format === 'time-zone') return validTimeZone(value);
  return true;
}

type SettingsResult = { ok: true; value: WidgetSettings; errors: [] } | { ok: false; errors: string[] };

const credentialValue = /-----BEGIN |(?:gh[psor]_|github_pat_|sk-)[A-Za-z0-9_-]{12,}/;
export function safeSettingText(value: string, multiline = false): boolean {
  return !credentialValue.test(value) && !(multiline
    ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/
    : /[\u0000-\u001f\u007f]/).test(value);
}

export function validateWidgetSettings(type: string, input: unknown): SettingsResult {
  const definition = getWidgetDefinition(type);
  if (!definition) return { ok: false, errors: ['widget-type'] };
  if (input === undefined) return { ok: true, value: {}, errors: [] };
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: ['settings-object'] };
  const prototype = Object.getPrototypeOf(input);
  if (prototype !== null && prototype !== Object.prototype) return { ok: false, errors: ['settings-object'] };
  if (type === 'link' && Object.hasOwn(input, 'url') && Object.hasOwn(input, 'href')) return { ok: false, errors: ['href'] };
  const errors: string[] = [];
  const values: [string, SettingValue][] = [];
  for (const [rawKey, value] of Object.entries(input)) {
    const key = type === 'link' && rawKey === 'url' ? 'href' : rawKey;
    const field = Object.hasOwn(definition.settingsSchema.properties, key) ? definition.settingsSchema.properties[key] : undefined;
    if (!field) {
      errors.push(key);
    } else if (field.type === 'integer' && typeof value === 'number' && Number.isInteger(value)
      && value >= field.minimum && value <= field.maximum) {
      values.push([key, value]);
    } else if (field.type === 'string' && typeof value === 'string' && value.length <= field.maxLength &&
      safeSettingText(value, type === 'markdown' && key === 'text') && validFormat(field.format, value)) {
      values.push([key, value]);
    } else if (field.type === 'boolean' && typeof value === 'boolean') {
      values.push([key, value]);
    } else {
      errors.push(key);
    }
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: Object.fromEntries(values), errors: [] };
}
