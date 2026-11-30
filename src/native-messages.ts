import { localeBundle } from './i18n.js'

const english = {
  show: 'Show Dashboard', hide: 'Hide window', quit: 'Quit', pin: 'Always on top', unpin: 'Turn off always on top',
  signInError: 'Sign-in could not be completed. Try again.', offline: 'The service could not be reached.',
}
export const nativeMessages = localeBundle('dc.native', english, {
  'zh-CN': { show: '显示仪表盘', hide: '隐藏窗口', quit: '退出', pin: '窗口置顶', unpin: '取消置顶',
    signInError: '无法完成登录，请重试。', offline: '无法连接服务。' },
}, {
  'zh-TW': () => import('./locales/zh-TW.js').then(module => module.native),
  'ja-JP': () => import('./locales/ja-JP.js').then(module => module.native),
})
