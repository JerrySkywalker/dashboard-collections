import { catalogLabels } from './catalog.js'

export const editor = {
  edit: 'ダッシュボードを編集', observe: 'ダッシュボードを表示', gallery: 'ウィジェットギャラリー',
  galleryHint: 'ウィジェットを検索してこのページに追加します。',
  search: 'ウィジェットを検索', add: 'ウィジェットを追加', undo: '元に戻す', redo: 'やり直す',
  profile: 'レイアウト', auto: '自動', ultrawide: 'ウルトラワイド', landscape: '横向き', portrait: '縦向き',
  compact: 'コンパクト', close: '閉じる', lock: '位置を固定', unlock: '固定を解除', duplicate: 'ウィジェットを複製',
  remove: 'ウィジェットを削除', configure: 'ウィジェットを設定', title: 'タイトル', source: 'データソース',
  group: 'グループ', settings: 'ウィジェット設定 (JSON)', save: '適用', settingsHint: 'データソースを選び、設定を変更します。',
  expand: 'ウィジェットを拡大', hidden: 'このレイアウトでは非表示', hide: 'このレイアウトで非表示',
  show: 'このレイアウトで表示', noWidgets: '表示するウィジェットはありません。', noSource: '未設定',
  movement: '矢印キーで移動します。Shift キーを押しながら矢印キーでサイズを変更します。',
  preview: 'プレビュー', category: 'ウィジェットの種類', all: 'すべての種類', metrics: '指標',
  operations: '運用', records: '記録', charts: 'チャート', synthetic: 'サンプルデータのプレビュー',
  layout: 'カードグリッド', use: '追加', noneFound: '一致するウィジェットがありません。', issues: 'ウィジェットの設定を確認してください。',
}

export const widgets = {
  noData: 'データはまだありません', loading: '読み込み中', unavailable: '取得できません', unsupported: '非対応',
  measured: '実測値', estimated: '推定値', stale: '更新期限切れ', invalid: 'ウィジェット設定が無効です', unknown: '不明',
  details: '詳細', expired: '期限切れ', chart: 'チャートの値', chartSummary: 'チャートの概要', dependencies: '依存関係',
  invalidGraph: 'ワークフローに無効な依存関係があります', settingsError: 'ウィジェットの設定を修正してください。',
  progress: '進捗', remaining: '残り', limit: '上限', reset: 'リセット時刻', used: '使用済み', latest: '最新',
  date: '日付', value: '値', beginning: '開始', end: '最新', dataOmitted: 'ほかにも記録があります',
  signUp: '増加', signDown: '減少', signEqual: '変化なし',
}
export const status = { healthy: '正常', degraded: '性能低下', offline: 'オフライン', unknown: '不明', pending: '保留中' }
export const native = { show: 'ダッシュボードを表示', hide: 'ウィンドウを非表示', quit: '終了', pin: '常に手前に表示',
  unpin: '最前面表示を解除', signInError: 'ログインを完了できませんでした。もう一度お試しください。', offline: 'サービスに接続できません。' }
export const playground = {
  title: 'Dashboard Collections', fixture: 'サンプルデータ', local: 'ローカルワークスペース', theme: 'テーマ', density: '表示密度', language: '言語',
  dashboards: 'ダッシュボード', pages: 'ダッシュボードの管理', new: '新しいダッシュボード', duplicate: 'ダッシュボードを複製',
  rename: 'ダッシュボードの名前を変更', remove: 'ダッシュボードを削除', export: 'JSON をエクスポート', import: 'JSON をインポート',
  titleField: 'ダッシュボードのタイトル', apply: '適用', cancel: 'キャンセル', invalid: 'ダッシュボードをインポートできませんでした。',
  writeFailed: 'ローカルに保存できません。', native: 'デスクトップセッション', pin: '常に手前に表示', unpin: '最前面表示を解除',
  nativeFailed: 'デスクトップの設定を変更できませんでした。', none: 'ダッシュボードがありません', system: 'システム設定', settings: '設定',
}
export const catalog = catalogLabels({
  metric: ['メトリクス', '単位付きの測定値を表示します。'],
  delta: ['差分', '比較可能な測定値からの変化を表示します。'],
  sparkline: ['スパークライン', '最近の傾向と最新の記録値を表示します。'],
  quota: ['使用枠', '記録された使用量と残りの枠を表示します。'],
  'multi-window': ['期間別の使用枠', '独立した各期間の使用枠を比較します。'],
  countdown: ['カウントダウン', '指定した期限までの残り時間を表示します。'],
  host: ['ホスト', 'ホストの稼働状況と最新の詳細を表示します。'],
  service: ['サービス', 'サービスの状態と現在の状況を表示します。'],
  list: ['リスト', '最近の記録を簡潔なリストで表示します。'],
  table: ['テーブル', '行数を制限して構造化された記録を表示します。'],
  markdown: ['Markdown ノート', '安全な見出し、リスト、コード、リンクを表示します。'],
  link: ['リンク', '利用者が選んだリンク先を開きます。'],
  line: ['折れ線グラフ', '欠測を保持したまま時系列を表示します。'],
  area: ['面グラフ', '欠測区間を残したまま時系列を塗りつぶして表示します。'],
  'stacked-bar': ['積み上げ棒グラフ', '比較可能な値をカテゴリ別に表示します。'],
  donut: ['ドーナツグラフ', '構成比をラベル付きの凡例とともに表示します。'],
  treemap: ['ツリーマップ', 'カテゴリの大きさを区画の面積で表します。'],
  'calendar-heatmap': ['カレンダーヒートマップ', '選択したタイムゾーンで日別の観測値を表示します。'],
  timeline: ['タイムライン', '時刻が記録されたイベントを時系列で表示します。'],
  'goal-progress': ['目標の進捗', '記録済みのマイルストーンの達成状況と目標の状態を表示します。'],
  'workflow-dag': ['ワークフロー図', '各工程と定義済みの依存関係を表示します。'],
})
