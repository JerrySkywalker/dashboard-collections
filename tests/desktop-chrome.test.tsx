import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  AboutDiagnosticsModal,
  DesktopStatusBar,
  DesktopWindowFrame,
  ServiceProbeDrawer,
} from '../src/desktop-chrome.js'

test('desktop chrome primitives render frameless titlebar, status bar, about modal, and probe drawer cleanly', () => {
  const html = renderToStaticMarkup(
    createElement(
      DesktopWindowFrame,
      {
        title: 'Demo Workbench',
        skinId: 'command-deck',
        themeMode: 'dark',
        navItems: [
          { id: 'home', label: 'Overview', group: 'main' },
          { id: 'settings', label: 'Settings', group: 'system' },
        ],
        activeNavId: 'home',
        onSelectNav: () => {},
        windowCaption: {
          maximized: false,
          alwaysOnTop: false,
          onStartDrag: () => {},
          onMinimize: () => {},
          onToggleMaximize: () => {},
          onClose: () => {},
          onToggleAlwaysOnTop: () => {},
        },
        statusBar: createElement(DesktopStatusBar, {
          left: 'Engine Ready',
          right: 'v1.0.0',
        }),
      },
      createElement(AboutDiagnosticsModal, {
        open: true,
        name: 'Demo Workbench',
        version: '1.0.0',
        facts: [['Runtime', 'Native']],
        onClose: () => {},
      }),
      createElement(ServiceProbeDrawer, {
        open: true,
        title: 'Service Health',
        rows: [
          { id: 'alpha', name: 'Alpha API', url: 'https://alpha.example', status: 'ok', latencyMs: 120 },
          { id: 'beta', name: 'Beta API', url: 'https://beta.example', status: 'idle' },
        ],
        targets: [
          { id: 'alpha', name: 'Alpha API', url: 'https://alpha.example', pinned: true, enabled: true },
        ],
        onClose: () => {},
        onTestAll: () => {},
        onSaveTargets: () => {},
      }),
    ),
  )

  assert.match(html, /data-testid="desktop-titlebar"/)
  assert.match(html, /data-testid="desktop-window-controls"/)
  assert.match(html, /data-testid="desktop-statusbar"/)
  assert.match(html, /data-testid="about-diagnostics-modal"/)
  assert.match(html, /data-testid="service-probe-drawer"/)
  assert.match(html, /Alpha API/)
  assert.match(html, /120 ms/)
})
