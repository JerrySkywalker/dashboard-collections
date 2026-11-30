# Public contracts

The source candidate identifies itself as `@dashboard-collections/framework@0.1.0-rc.4`. Import browser-safe widget and layout APIs from the package root, the stylesheet from `/styles.css`, and optional source registry/query and adapter functions from `/data` and `/integrations`. The explicit `/server` entry has a Node-only export condition. Trusted hosts own endpoint configuration, DNS/egress, permission scopes and credential resolution.

## Dashboard document

The version 1 document contains an id, title, revision, card instances and a sparse profile map. The instance id and source reference are independent. A profile stores integer grid geometry and visibility by instance id. The profile columns are 24 ultrawide, 16 landscape, 8 portrait and 4 compact. Automatic orientation uses the viewport aspect ratio. Container width bounds the column count, including when a host constrains a dashboard on a 4K landscape display. Compact quotas reserve three rows for the source status and summary values. Unsaved profiles derive a usable layout without writing a document.

State changes preserve the base revision. A persistence adapter must compare the expected revision, store a normalized document at the next revision and return that document. Consumers should handle conflict and stale data explicitly. Import uses schema validation and rejects extra control fields, arbitrary endpoints and credential-like settings. Version 0 has an explicit one-step migration to version 1.

## Observation

An observation identifies its source, data quality, and optional source and receipt times. The discriminated model supports metric, series, quota, status, events, goal, workflow, links, table and Markdown. Missing values use null or no model. Quotas retain their unit and window, and goal progress is an actual percentage or unknown. Adapters use injected transport, bounded payloads and documented projections. Unqualified integrations return unavailable or unsupported.

## Verification

Unit and contract tests exercise import, collision resolution, per-profile independence, settings, chart summaries and source failure handling. The Web playground and its visual fixtures require no external data. The Windows desktop package contains the same local UI. Package installation, platform verification and upstream acceptance have separate evidence.
