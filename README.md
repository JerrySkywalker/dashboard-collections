<p align="center">
  <img src="docs/assets/brand/dashboard-collections-logo.svg" width="420" alt="Dashboard Collections" />
</p>
<p align="center"><strong>Composable dashboards, reusable widgets.</strong></p>
<p align="center">English · <a href="README.zh-CN.md">简体中文</a></p>
<p align="center"><a href="#quick-start">Quick start</a> · <a href="docs/README.md">Documentation</a> · <a href="LICENSE">MIT license</a></p>

Dashboard Collections gives React applications an editable dashboard surface for Web and Tauri. Applications supply their own data access, authentication and persistence.

## Playground

![Dashboard Collections Playground with an Operations dashboard and its Synthetic data label.](docs/assets/screenshots/playground-en.png)

The running Web Playground uses deterministic synthetic readings. It offers Operations, Activity and Analysis templates and keeps its workspace in local browser storage.

## Features

- 21 reusable widgets with per-card settings, four responsive layout profiles and keyboard editing.
- A visual binding editor for registered sources, entities and measurements. Preview support, authorization and freshness separately.
- Theme Studio with six color schemes, light, dark and OLED modes, and configurable appearance presets and motion.
- English and Simplified Chinese, with on-demand Traditional Chinese and Japanese candidates pending independent language review.
- Versioned dashboard documents, JSON import and export, and revision checks for host persistence.

## Quick start

Use pnpm 11.25.0 with Node.js 26.13.1, the versions used for candidate verification. The framework declares Node.js 22.12 or newer.

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

Open [the local Playground](http://127.0.0.1:4174). Use `pnpm run storybook` for the component gallery on loopback port 6006. From the repository root, run `pnpm run typecheck`, `pnpm test`, `pnpm run build` and `pnpm run test:e2e` for the standard checks.

### Embed the framework

Use a verified candidate tarball for `@dashboard-collections/framework@0.3.0-rc.2` with React 19 and React DOM 19. The candidate is delivered by exact tarball and is private in package metadata. Registry publication requires separate approval.

```tsx
import { useState } from 'react'
import { createDashboard, DashboardSurface } from '@dashboard-collections/framework'
import '@dashboard-collections/framework/styles.css'

export function Overview() {
  const [dashboard, setDashboard] = useState(() => createDashboard('overview', 'Overview', [
    { id: 'requests', type: 'metric', title: 'Requests', sourceRef: 'request-count' },
  ]))
  return <DashboardSurface dashboard={dashboard} onChange={setDashboard} />
}
```

Supply normalized readings with `dataBySource` or `dataByBinding`. Use the same document policy for editing, import and persistence. [Integration contracts](docs/contracts.md)

## How it works

```mermaid
flowchart LR
  Host[Host application] --> Contracts[Documents and typed observations]
  Contracts --> Surface[React dashboard surface]
  Theme[Appearance and locale] --> Surface
  Surface --> Web[Web host]
  Surface --> Tauri[Tauri host]
```

Host applications handle network transport, authorization, credentials and durable state. The framework renders authorized, normalized observations. Its optional Node entry point has a separate export.

## Support and safety

| Surface | Repository scope |
| --- | --- |
| React and Web | ESM, TypeScript declarations and CSS. The Playground is a local synthetic workspace. |
| Windows x64 and Tauri | Local demo and unsigned current-user NSIS build. Qualification depends on the target and its WebView2 Runtime. |
| Playground install entry | Scoped installable Web candidate. Offline navigation displays an unavailable page and uses no CacheStorage. |

Widget input is validated. Keep secrets and credentials in the host and pass the framework typed source IDs and readings. Imports restrict destination and settings fields. Missing observations remain explicitly unavailable. [Document and source safety](docs/contracts.md)

## Documentation

- [Documentation portal](docs/README.md)
- [Theme packs and appearance presets](docs/theme-packs.md)
- [Locale packs](docs/locales.md)
- [Windows candidate build](docs/desktop-build.md)
- [Brand and bilingual terminology](docs/terminology.md)

Contributions start from a focused branch and a pull request. Run the relevant checks and use synthetic inputs for public fixtures and images. First-party source uses the [MIT license](LICENSE). See [third-party notices](NOTICE.md) for dependency terms.
