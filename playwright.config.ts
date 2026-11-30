import { defineConfig } from '@playwright/test'

const executablePath = process.env.DASHBOARD_TEST_BROWSER
const launchOptions = executablePath ? {
  executablePath,
  args: ['--disable-background-networking', '--no-proxy-server'],
} : undefined

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: 'http://127.0.0.1:4174',
    channel: executablePath ? undefined : 'msedge',
    launchOptions,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  webServer: process.env.DASHBOARD_E2E_EXTERNAL === '1' ? undefined : {
    command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4174 --strictPort', url: 'http://127.0.0.1:4174/',
    reuseExistingServer: false,
  },
})
