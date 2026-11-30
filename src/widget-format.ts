import type { Locale, StatusValue, WidgetVariant } from './contracts.js';
import type { WidgetSettings } from './widget-catalog.js';
import { dateFormatter, localeBundle, numberFormatter, validTimeZone } from './i18n.js';

const baseMessages = {
  en: {
    noData: 'No data yet', loading: 'Loading', unavailable: 'Unavailable', unsupported: 'Unsupported', measured: 'Measured',
    estimated: 'Estimated', stale: 'Stale', invalid: 'Invalid widget settings', unknown: 'Unknown', details: 'Details',
    expired: 'Deadline passed', chart: 'Chart values', chartSummary: 'Chart summary', dependencies: 'Dependencies',
    invalidGraph: 'Workflow contains invalid dependencies', settingsError: 'Correct the widget settings to continue.',
    progress: 'Progress', remaining: 'Remaining', limit: 'Limit', reset: 'Resets', used: 'Used', latest: 'Latest',
    date: 'Date', value: 'Value', beginning: 'Start', end: 'Latest', dataOmitted: 'More records are available',
    signUp: 'increased', signDown: 'decreased', signEqual: 'unchanged',
  },
  'zh-CN': {
    noData: '暂无数据', loading: '加载中', unavailable: '不可用', unsupported: '不支持', measured: '实测',
    estimated: '估算', stale: '已过期', invalid: '控件设置无效', unknown: '未知', details: '详细信息',
    expired: '已到期', chart: '图表数据', chartSummary: '图表概况', dependencies: '依赖关系',
    invalidGraph: '工作流包含无效依赖关系', settingsError: '请修正控件设置。',
    progress: '进度', remaining: '剩余', limit: '额度', reset: '重置', used: '已用', latest: '最新',
    date: '日期', value: '数值', beginning: '起点', end: '最新', dataOmitted: '还有更多记录',
    signUp: '增加', signDown: '减少', signEqual: '无变化',
  },
} as const;

const baseStatus: Record<'en' | 'zh-CN', Record<StatusValue, string>> = {
  en: { healthy: 'Healthy', degraded: 'Degraded', offline: 'Offline', unknown: 'Unknown', pending: 'Pending' },
  'zh-CN': { healthy: '正常', degraded: '降级', offline: '离线', unknown: '未知', pending: '待处理' },
};

export const widgetMessages = localeBundle('dc.widgets', baseMessages.en, { 'zh-CN': baseMessages['zh-CN'] }, {
  'zh-TW': () => import('./locales/zh-TW.js').then(module => module.widgets),
  'ja-JP': () => import('./locales/ja-JP.js').then(module => module.widgets),
});
export const widgetStatus = localeBundle('dc.status', baseStatus.en, { 'zh-CN': baseStatus['zh-CN'] }, {
  'zh-TW': () => import('./locales/zh-TW.js').then(module => module.status),
  'ja-JP': () => import('./locales/ja-JP.js').then(module => module.status),
});
export const copy = widgetMessages.messages;
export const statusCopy = widgetStatus.messages;

export function isFiniteValue(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function settingText(settings: WidgetSettings, key: string): string | undefined {
  const value = settings[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

export function effectiveUnit(settings: WidgetSettings, sourceUnit?: string): string | undefined {
  return sourceUnit?.trim() || settingText(settings, 'unit');
}

export function rowLimit(settings: WidgetSettings, variant: WidgetVariant): number {
  const custom = typeof settings.limit === 'number' ? settings.limit : undefined;
  if (variant === 'compact') return Math.min(custom ?? 3, 4);
  if (variant === 'normal') return custom ?? 8;
  return custom ?? 24;
}

export function numberLabel(
  value: unknown,
  locale: Locale,
  settings: WidgetSettings = {},
  options: { unit?: string; signed?: boolean } = {},
): string {
  if (!isFiniteValue(value)) return copy(locale).unknown;
  const digits = typeof settings.precision === 'number' ? settings.precision : 2;
  const unit = effectiveUnit(settings, options.unit);
  if (unit === '%') {
    return numberFormatter(locale, {
      style: 'percent',
      signDisplay: options.signed ? 'exceptZero' : 'auto',
      maximumFractionDigits: digits,
    }).format(value / 100);
  }
  const formatted = numberFormatter(locale, {
    signDisplay: options.signed ? 'exceptZero' : 'auto',
    maximumFractionDigits: digits,
  }).format(value);
  return unit ? formatted + '\u00a0' + unit : formatted;
}

export function timezone(settings: WidgetSettings, sourceZone?: string): string {
  const timeZone = settingText(settings, 'timeZone') ?? sourceZone ?? 'UTC';
  return validTimeZone(timeZone) ? timeZone : 'UTC';
}

export function dateLabel(value: string, locale: Locale, timeZone: string, dateOnly = false): string {
  if (!Number.isFinite(Date.parse(value))) return copy(locale).unknown;
  const base = { timeZone, year: 'numeric', month: 'short', day: 'numeric' } as const;
  return dateFormatter(locale, dateOnly ? base : {
    ...base,
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(value));
}

export function dateKey(value: string, formatter: Intl.DateTimeFormat): string | undefined {
  if (!Number.isFinite(Date.parse(value))) return undefined;
  const parts = formatter.formatToParts(new Date(value));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value;
  return [get('year'), get('month'), get('day')].join('-');
}
