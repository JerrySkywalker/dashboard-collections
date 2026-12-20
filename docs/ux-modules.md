# UX, Visualization, Observability & HUD Modules (`0.4.0-rc.1`)

All modules introduced in `0.4.0-rc.1` are additive, domain-agnostic, MIT-licensed, and 100% backward-compatible with `0.3.0-rc.2` exports and native desktop files.

## Subpath Exports

| Subpath | Exports | Purpose |
| --- | --- | --- |
| `./motion` | `motionTokens`, `resolveMotionPreference`, `useReducedMotion`, `validateSkinLayoutSpec`, `SkinRegistry` | Semantic motion modes (`system \| off \| standard`), `prefers-reduced-motion`, and declarative safe skin layout validation |
| `./shell` | `AppShell`, `CollapsibleSidebar`, `NavRail`, `Breadcrumbs` | Responsive shell supporting `topbar`, `sidebar`, `hud`, and `minimal` structures with 180ms sidebar collapse/expand, keyboard nav, and 390px drawer |
| `./overlays` | `Modal`, `Drawer`, `Tooltip`, `Popover`, `ToastProvider`, `useToast`, `Skeleton`, `AsyncAction`, `StatusBadge`, `EmptyState`, `ErrorState`, `PermissionBoundary` | Accessible dialogs (focus trap/restore, ESC), live notifications, and explicit semantic status truth badges |
| `./table` | `DataTable`, `MetricCard`, `DetailGrid`, `KeyValueList`, `CopyField` | Search/filter/sort/pagination/read-only-selection tables, missing-vs-zero metric cards, and explicit copy fields |
| `./charts` | `TimeSeriesChart`, `Sparkline`, `downsampleSeriesPoints`, `formatUnitValue` | Typed multi-unit time series built on bundled `echarts/core` SVG renderer (zero CDN, strict CSP), null-gap breaks, accessible table toggle |
| `./graph` | `computeGraphLayout`, `GraphView` | Deterministic bounded layout supporting DAGs, cycles, parallel multi-edges, and isolated nodes with zoom/fit, keyboard navigation, and accessible list view |
| `./observability` | `EventTimeline`, `AlertList`, `DiagnosticsPanel`, `useLiveDataSource`, `createFixtureLiveDataSource` | Sanitized event timelines, local-ack alerts, expandable raw diagnostics, and generic `LiveDataSource` contract |
| `./hud` | `HudFrame`, `SegmentedGauge`, `TelemetryReadout`, `HudReticle`, `TechGridBackdrop` | Original geometric FUI primitives respecting light/dark/OLED contrast and reduced-motion |

## Safe Upgrade from `0.3.0-rc.2`

- Existing imports (`.`, `./contracts`, `./document`, `./theme`, `./theme-react`, `./i18n`, `./i18n-react`, `./settings`, `./preferences`, `./bindings`, `./data`, `./integrations`, `./server`, `./desktop`, `./layout`, `./styles.css`) and `native/*.rs` are unchanged.
- Importing `@dashboard-collections/framework/styles.css` automatically includes the new module styles with zero external fonts, scripts, or CDN requests.
