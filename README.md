# Dashboard Collections

[简体中文](README.zh-CN.md)

Dashboard Collections is a composable dashboard framework and widget library for React on the Web and in Tauri. Cards have an independent identity, settings and layout for each form factor. The playground provides a card editor, Theme Studio, six color schemes, multilingual labels and local JSON import and export with synthetic data.

## Development candidate

Use Node 22.12 or newer and pnpm 11.25. Run commands from the checkout root.

```text
pnpm install --frozen-lockfile
pnpm run dev
pnpm run typecheck
pnpm test
pnpm run build
pnpm run storybook
pnpm run build:desktop
```

The local playground binds to loopback port 4174. Storybook uses loopback port 6006. The package build produces ESM, declaration files and the framework stylesheet. `pnpm run build:desktop` builds the local asset bundle and a Windows NSIS candidate on a qualified build host. Set `CARGO_TARGET_DIR` to the intended build artifact directory.

## Package interface

```tsx
import { DashboardSurface, createDashboard } from '@dashboard-collections/framework'
import '@dashboard-collections/framework/styles.css'

const initial = createDashboard('overview', 'Overview', [
  { id: 'requests', type: 'metric', title: 'Requests', sourceRef: 'request-count' },
])
```

Pass a `DashboardDocument`, an `onChange` handler, and normalized `dataBySource` to `DashboardSurface`. Observations carry a source identifier, a quality state and an optional timestamped read model. Embedders can subscribe to visible source references. Persistence uses revision checks and validates imported documents. See [contracts and integration](docs/contracts.md).

Share a document policy between the editor and persistence layer through the `./document` entry point. See [theme packs and presets](docs/theme-packs.md) and [locale packs](docs/locales.md).

Dashboard Collections first-party source is available under the [MIT License](LICENSE). Dependencies and separately licensed assets retain their own terms. Package publication requires separate approval. See [third-party notices](NOTICE.md).
