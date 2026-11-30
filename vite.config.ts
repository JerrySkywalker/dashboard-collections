import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  root: 'apps/playground',
  base: './',
  build: { outDir: '../../web-dist', emptyOutDir: true, rollupOptions: { input: {
    playground: fileURLToPath(new URL('./apps/playground/index.html', import.meta.url)),
    install: fileURLToPath(new URL('./apps/playground/install/index.html', import.meta.url)),
  } } },
  server: { host: '127.0.0.1', port: 4174, strictPort: true },
})
