import { defineConfig } from 'vite'

export default defineConfig({
  root: 'apps/playground',
  base: './',
  build: { outDir: '../../web-dist', emptyOutDir: true },
  server: { host: '127.0.0.1', port: 4174, strictPort: true },
})
