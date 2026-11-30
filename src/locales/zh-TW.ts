import { catalogLabels } from './catalog.js'

export const editor = {
  edit: '編輯儀表板', observe: '檢視儀表板', gallery: '小工具庫', galleryHint: '搜尋小工具並新增至此頁。',
  search: '搜尋小工具', add: '新增小工具', undo: '復原', redo: '重做', profile: '版面配置', auto: '自動',
  ultrawide: '超寬螢幕', landscape: '橫向', portrait: '直向', compact: '精簡', close: '關閉',
  lock: '鎖定位置', unlock: '解除鎖定', duplicate: '複製小工具', remove: '移除小工具',
  configure: '設定小工具', title: '標題', source: '資料來源', group: '群組', settings: '小工具設定 (JSON)', save: '套用',
  settingsHint: '選擇資料來源並調整小工具設定。', expand: '展開小工具', hidden: '在此版面中隱藏',
  hide: '在此版面中隱藏', show: '在此版面中顯示', noWidgets: '此儀表板沒有可見的小工具。', noSource: '未繫結',
  movement: '使用方向鍵移動。按住 Shift 並使用方向鍵調整大小。',
  preview: '預覽', category: '小工具分類', all: '所有分類', metrics: '指標', operations: '作業', records: '記錄',
  charts: '圖表', synthetic: '模擬資料預覽', layout: '卡片格線', use: '新增', noneFound: '找不到符合的小工具。',
  issues: '請檢查小工具設定。',
}

export const widgets = {
  noData: '尚無資料', loading: '載入中', unavailable: '無法使用', unsupported: '不支援', measured: '實測',
  estimated: '估算', stale: '資料已過期', invalid: '小工具設定無效', unknown: '未知', details: '詳細資料',
  expired: '已逾截止時間', chart: '圖表數值', chartSummary: '圖表摘要', dependencies: '相依性',
  invalidGraph: '工作流程含有無效的相依性', settingsError: '請修正小工具設定。',
  progress: '進度', remaining: '剩餘', limit: '上限', reset: '重設時間', used: '已用', latest: '最新',
  date: '日期', value: '數值', beginning: '起點', end: '最新', dataOmitted: '另有更多記錄',
  signUp: '增加', signDown: '減少', signEqual: '不變',
}
export const status = { healthy: '正常', degraded: '效能降低', offline: '離線', unknown: '未知', pending: '待處理' }
export const native = { show: '顯示儀表板', hide: '隱藏視窗', quit: '結束', pin: '保持最上層', unpin: '取消最上層',
  signInError: '無法完成登入。請重試。', offline: '服務無法連線。' }
export const playground = {
  title: 'Dashboard Collections', fixture: '模擬資料', local: '本機工作區', theme: '主題', density: '密度', language: '語言',
  dashboards: '儀表板', pages: '管理儀表板', new: '新增儀表板', duplicate: '複製儀表板', rename: '重新命名儀表板',
  remove: '刪除儀表板', export: '匯出 JSON', import: '匯入 JSON', titleField: '儀表板標題', apply: '套用', cancel: '取消',
  invalid: '無法匯入該儀表板。', writeFailed: '無法使用本機儲存空間。', native: '桌面工作階段', pin: '保持最上層',
  unpin: '取消最上層', nativeFailed: '無法更改桌面偏好設定。', none: '沒有儀表板', system: '依系統', settings: '設定',
}
export const catalog = catalogLabels({
  metric: ['指標', '顯示單筆讀數及單位。'],
  delta: ['變化量', '顯示與可比較讀數的差異。'],
  sparkline: ['迷你趨勢', '顯示近期趨勢與最新記錄值。'],
  quota: ['額度', '顯示記錄用量與剩餘額度。'],
  'multi-window': ['多時段額度', '比較各個獨立時段的額度。'],
  countdown: ['倒數計時', '顯示距明確截止時間的剩餘時間。'],
  host: ['主機', '顯示主機健康狀態及最新資訊。'],
  service: ['服務', '顯示服務狀態及目前情況。'],
  list: ['清單', '顯示精簡的近期記錄清單。'],
  table: ['表格', '顯示具列數上限的結構化記錄。'],
  markdown: ['Markdown 筆記', '支援安全的標題、清單、程式碼及連結。'],
  link: ['連結', '開啟操作者選擇的網頁。'],
  line: ['折線圖', '保留缺漏觀測值的時間序列。'],
  area: ['面積圖', '保留缺漏區間的填色時間序列。'],
  'stacked-bar': ['堆疊長條圖', '依類別分組呈現可比較數值。'],
  donut: ['環圈圖', '顯示比例與帶標籤的圖例。'],
  treemap: ['樹狀矩形圖', '以分區矩形呈現各類別大小。'],
  'calendar-heatmap': ['日曆熱圖', '依所選時區呈現每日觀測值。'],
  timeline: ['時間軸', '按時間排列具時間戳記的事件。'],
  'goal-progress': ['目標進度', '顯示已記錄的里程碑完成情況與目標狀態。'],
  'workflow-dag': ['工作流程圖', '顯示流程階段及已宣告的相依性。'],
})
