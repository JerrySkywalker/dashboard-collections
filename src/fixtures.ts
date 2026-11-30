import { type DashboardDocument, type GridPlacement, type LayoutProfile, type Locale, type Observations, type WidgetInstance } from './contracts.js'
import { createDashboard } from './core.js'

export const fixtureTemplates = ['operations', 'activity', 'analysis'] as const
export type FixtureTemplate = typeof fixtureTemplates[number]

const fixtureTitles: Record<FixtureTemplate, Record<'en' | 'zh-CN', string>> = {
  operations: { en: 'Operations overview', 'zh-CN': '运行概览' },
  activity: { en: 'Activity review', 'zh-CN': '活动回顾' },
  analysis: { en: 'Research and analysis', 'zh-CN': '研究与分析' },
}
const fixtureIds: Record<FixtureTemplate, string[]> = {
  operations: ['traffic', 'latency', 'availability', 'headroom', 'trend', 'segments', 'fleet', 'events', 'work', 'goals', 'links'],
  activity: ['traffic', 'latency', 'headroom', 'trend', 'events', 'work', 'goals', 'fleet'],
  analysis: ['traffic', 'latency', 'availability', 'headroom', 'trend', 'segments', 'density', 'goals', 'links'],
}
const fixtures: Record<string, { type: string; title: Record<'en' | 'zh-CN', string> }> = {
  traffic: { type: 'metric', title: { en: 'Requests', 'zh-CN': '请求量' } },
  latency: { type: 'delta', title: { en: 'Response p95', 'zh-CN': '响应 p95' } },
  availability: { type: 'metric', title: { en: 'Availability', 'zh-CN': '可用率' } },
  headroom: { type: 'quota', title: { en: 'Capacity', 'zh-CN': '容量' } },
  trend: { type: 'area', title: { en: 'Traffic trend', 'zh-CN': '请求趋势' } },
  segments: { type: 'stacked-bar', title: { en: 'Request mix', 'zh-CN': '请求分布' } },
  fleet: { type: 'host', title: { en: 'Host health', 'zh-CN': '主机健康' } },
  events: { type: 'timeline', title: { en: 'Recent activity', 'zh-CN': '近期活动' } },
  work: { type: 'workflow-dag', title: { en: 'Pipeline flow', 'zh-CN': '流水线流程' } },
  goals: { type: 'goal-progress', title: { en: 'Work progress', 'zh-CN': '工作进度' } },
  links: { type: 'link', title: { en: 'Project references', 'zh-CN': '项目参考' } },
  density: { type: 'calendar-heatmap', title: { en: 'Activity density', 'zh-CN': '活动密度' } },
}
const layouts: Partial<Record<LayoutProfile, Record<string, GridPlacement>>> = {
  ultrawide: {
    traffic: { x: 0, y: 0, w: 6, h: 2 }, latency: { x: 6, y: 0, w: 6, h: 2 },
    availability: { x: 12, y: 0, w: 6, h: 2 }, headroom: { x: 18, y: 0, w: 6, h: 2 },
    trend: { x: 0, y: 2, w: 15, h: 4 }, segments: { x: 15, y: 2, w: 9, h: 4 },
    fleet: { x: 0, y: 6, w: 8, h: 4 }, events: { x: 8, y: 6, w: 8, h: 4 }, work: { x: 16, y: 6, w: 8, h: 4 },
    density: { x: 0, y: 6, w: 12, h: 4 }, goals: { x: 0, y: 10, w: 15, h: 3 }, links: { x: 15, y: 10, w: 9, h: 3 },
  },
  landscape: {
    traffic: { x: 0, y: 0, w: 4, h: 2 }, latency: { x: 4, y: 0, w: 4, h: 2 },
    availability: { x: 8, y: 0, w: 4, h: 2 }, headroom: { x: 12, y: 0, w: 4, h: 2 },
    trend: { x: 0, y: 2, w: 9, h: 4 }, segments: { x: 9, y: 2, w: 7, h: 4 },
    fleet: { x: 0, y: 6, w: 5, h: 4 }, events: { x: 5, y: 6, w: 5, h: 4 }, work: { x: 10, y: 6, w: 6, h: 4 },
    density: { x: 0, y: 6, w: 9, h: 4 }, goals: { x: 0, y: 10, w: 9, h: 3 }, links: { x: 9, y: 10, w: 7, h: 3 },
  },
  portrait: {
    traffic: { x: 0, y: 0, w: 4, h: 2 }, latency: { x: 4, y: 0, w: 4, h: 2 },
    availability: { x: 0, y: 2, w: 4, h: 2 }, headroom: { x: 4, y: 2, w: 4, h: 2 },
    trend: { x: 0, y: 4, w: 8, h: 4 }, segments: { x: 0, y: 8, w: 8, h: 4 },
    fleet: { x: 0, y: 12, w: 4, h: 4 }, events: { x: 4, y: 12, w: 4, h: 4 }, work: { x: 0, y: 16, w: 8, h: 4 },
    density: { x: 0, y: 12, w: 8, h: 4 }, goals: { x: 0, y: 20, w: 8, h: 3 }, links: { x: 0, y: 23, w: 8, h: 3 },
  },
  compact: {
    traffic: { x: 0, y: 0, w: 2, h: 2 }, latency: { x: 2, y: 0, w: 2, h: 2 },
    availability: { x: 0, y: 2, w: 2, h: 2 }, headroom: { x: 2, y: 2, w: 2, h: 2 },
    trend: { x: 0, y: 4, w: 4, h: 4 }, segments: { x: 0, y: 8, w: 4, h: 4 },
    fleet: { x: 0, y: 12, w: 4, h: 4 }, events: { x: 0, y: 16, w: 4, h: 4 }, work: { x: 0, y: 20, w: 4, h: 4 },
    density: { x: 0, y: 12, w: 4, h: 4 }, goals: { x: 0, y: 24, w: 4, h: 3 }, links: { x: 0, y: 27, w: 4, h: 3 },
  },
}

export function createFixtureDashboard(template: FixtureTemplate = 'operations', locale: Locale = 'en'): DashboardDocument {
  const legacyLocale = locale === 'zh-CN' || locale === 'zh-TW' ? 'zh-CN' : 'en'
  const ids = fixtureIds[template]
  const instances: WidgetInstance[] = ids.map((id) => ({ id, type: fixtures[id].type, title: fixtures[id].title[legacyLocale], sourceRef: id }))
  return {
    ...createDashboard(template, fixtureTitles[template][legacyLocale], instances),
    layouts: Object.fromEntries(Object.entries(layouts).map(([profile, items]) =>
      [profile, Object.fromEntries(Object.entries(items).filter(([id]) => ids.includes(id)).map(([id, item]) => [id, { ...item }]))])),
  }
}

const firstDay = Date.UTC(2026, 6, 11)
const day = (n: number) => new Date(firstDay + n * 86400000).toISOString()
const observedAt = day(21)
const points = (values: Array<number | null>) => values.map((value, index) => ({ at: day(index), value }))

export function createFixtureObservations(locale: Locale = 'en'): Observations {
  const zh = locale === 'zh-CN'
  return {
    traffic: { sourceId: 'traffic', quality: 'measured', observedAt, model: { kind: 'metric', value: 18436, previous: 16095, unit: zh ? '次' : 'requests' } },
    latency: { sourceId: 'latency', quality: 'measured', observedAt, model: { kind: 'metric', value: 78, previous: 92, unit: 'ms' } },
    availability: { sourceId: 'availability', quality: 'measured', observedAt, model: { kind: 'metric', value: 99.96, previous: 99.92, unit: '%' } },
    headroom: { sourceId: 'headroom', quality: 'estimated', observedAt, model: { kind: 'quota', windows: [{ id: 'hour', label: zh ? '小时额度' : 'Hourly capacity', used: 62, limit: 100, unit: '%' }] } },
    trend: { sourceId: 'trend', quality: 'measured', observedAt, model: { kind: 'series', unit: zh ? '次' : 'requests', timeZone: 'UTC', series: [
      { id: 'accepted', label: zh ? '成功' : 'Accepted', points: points([1200, 1460, 1390, 1680, 1510, 1625, 1870, 2070, 1960, 1750, 1830, 2130, 2200, 2070, 2190, 2380, 2250, 2420, 2600, 2200, 2840, 2680]) },
      { id: 'delayed', label: zh ? '延迟' : 'Delayed', points: points([414, 380, 570, 514, 490, 455, 610, 640, 440, 464, 475, 698, 628, 490, 524, 632, 601, 723, 592, 785, 805, 694]) },
    ] } },
    segments: { sourceId: 'segments', quality: 'measured', observedAt, model: { kind: 'series', unit: zh ? '次' : 'requests', timeZone: 'UTC', series: [
      { id: 'cached', label: zh ? '缓存' : 'Cached', points: points([120, 182, 142, 231, 190, 245, 208]) },
      { id: 'live', label: zh ? '实时' : 'Live', points: points([95, 101, 78, 111, 97, 140, 127]) },
      { id: 'manual', label: zh ? '其他' : 'Other', points: points([30, 49, null, 73, 45, 54, 80]) },
    ] } },
    fleet: { sourceId: 'fleet', quality: 'stale', observedAt: day(17), model: { kind: 'status', items: [
      { id: 'orchid', label: zh ? '兰花' : 'Orchid', status: 'healthy', detail: zh ? '北侧节点' : 'North node' },
      { id: 'linden', label: zh ? '菩提' : 'Linden', status: 'degraded', detail: zh ? '队列负载较高' : 'Elevated queue load' },
      { id: 'aster', label: zh ? '紫菀' : 'Aster', status: 'unknown' },
    ] } },
    events: { sourceId: 'events', quality: 'measured', observedAt, model: { kind: 'events', timeZone: 'UTC', items: [
      { id: 'refresh', title: zh ? '缓存已更新' : 'Cache refreshed', at: day(21), status: 'healthy' },
      { id: 'slow', title: zh ? '检测到延迟' : 'Latency detected', at: day(20), status: 'degraded' },
      { id: 'check', title: zh ? '定期检查' : 'Scheduled check', at: day(19), status: 'pending' },
    ] } },
    work: { sourceId: 'work', quality: 'measured', observedAt, model: { kind: 'workflow',
      nodes: [
        { id: 'extract', label: zh ? '采集' : 'Collect', status: 'healthy' },
        { id: 'prepare', label: zh ? '整理' : 'Prepare', status: 'healthy' },
        { id: 'verify', label: zh ? '验证' : 'Verify', status: 'pending' },
      ], edges: [{ from: 'extract', to: 'prepare' }, { from: 'prepare', to: 'verify' }],
    } },
    goals: { sourceId: 'goals', quality: 'estimated', observedAt, model: { kind: 'goal', items: [
      { id: 'coverage', title: zh ? '覆盖率检查' : 'Coverage review', status: 'pending', progress: 67 },
      { id: 'baseline', title: zh ? '基线测量' : 'Baseline measurement', status: 'unknown', progress: null },
    ] } },
    links: { sourceId: 'links', quality: 'unavailable', issue: { code: 'fixture-offline' } },
    density: { sourceId: 'density', quality: 'measured', observedAt, model: { kind: 'series', unit: zh ? '次' : 'events', timeZone: 'UTC',
      series: [{ id: 'density', label: zh ? '活动' : 'Activity', points: points([3, 7, 2, 4, 0, null, 2, 0, 5, 12, 4, 2, 3, 7, 14, 2, 8, null, 4, 3, 10, 6]) }],
    } },
  }
}
