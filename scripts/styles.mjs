import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'

const sources = await Promise.all([
  readFile(new URL('../node_modules/react-grid-layout/css/styles.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/styles.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/widgets.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/ux-modules.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/cockpit.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/desktop-chrome.css', import.meta.url), 'utf8'),
])
await writeFile(new URL('../dist/styles.css', import.meta.url), sources.join('\n'))
await mkdir(new URL('../dist/licenses/', import.meta.url), { recursive: true })
await copyFile(
  new URL('../node_modules/react-grid-layout/LICENSE', import.meta.url),
  new URL('../dist/licenses/react-grid-layout.txt', import.meta.url),
)
