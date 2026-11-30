import { readFile, writeFile } from 'node:fs/promises'

const sources = await Promise.all([
  readFile(new URL('../node_modules/react-grid-layout/css/styles.css', import.meta.url), 'utf8'),
  readFile(new URL('../node_modules/react-resizable/css/styles.css', import.meta.url), 'utf8').catch(() => ''),
  readFile(new URL('../src/styles.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/widgets.css', import.meta.url), 'utf8'),
])
await writeFile(new URL('../dist/styles.css', import.meta.url), sources.join('\n'))
