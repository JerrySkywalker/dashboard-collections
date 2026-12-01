# Public contracts

The source candidate identifies itself as `@dashboard-collections/framework@0.3.0-rc.2`. Import browser-safe widget and layout APIs from the package root, the stylesheet from `/styles.css`, and optional source registry/query and adapter functions from `/data` and `/integrations`. The explicit `/server` entry has a Node-only export condition. Trusted hosts own endpoint configuration, DNS/egress, permission scopes and credential resolution.

Use the /bindings export to parse a version 1 binding. A binding identifies a source, an entity, and a measurement by registered IDs.
The host supplies a subject-scoped registry with supported, authorized, and observed capabilities. Query options are bounded and declarative.
The visual editor accepts that registry and delegates preview to the host. Any bound telemetry is validated against its binding and provenance.
Widgets can hold a structured binding or a legacy source reference. Apply explicit host mappings with migrateSourceBindings to retain geometry,
revision, widget IDs, and any legacy references that have no approved mapping. Apply template slot mappings with instantiateBoundDashboard.

## Dashboard document

The version 1 document contains an id, title, revision, card instances and a sparse profile map. The instance id and source reference are independent. A profile stores integer grid geometry and visibility by instance id. The profile columns are 24 ultrawide, 16 landscape, 8 portrait and 4 compact. Automatic orientation uses the viewport aspect ratio. Container width bounds the column count, including when a host constrains a dashboard on a 4K landscape display. Compact quotas reserve three rows for the source status and summary values. Unsaved profiles derive a usable layout without writing a document.

State changes preserve the base revision. A persistence adapter must compare the expected revision, store a normalized document at the next revision and return that document. Consumers should handle conflict and stale data explicitly. Import uses schema validation and rejects extra control fields, arbitrary endpoints and credential-like settings. Version 0 has an explicit one-step migration to version 1.

## Observation

An observation identifies its source, data quality, and optional source and receipt times. The discriminated model supports metric, series, quota, status, events, goal, workflow, links, table and Markdown. Missing values use null or no model. Quotas retain their unit and window, and goal progress is an actual percentage or unknown. Adapters use injected transport, bounded payloads and documented projections. Unqualified integrations return unavailable or unsupported.

## Verification

Unit and contract tests exercise import, collision resolution, per-profile independence, settings, chart summaries and source failure handling. The Web playground and its visual fixtures require no external data. The Windows desktop package contains the same local UI. Package installation, platform verification and upstream acceptance have separate evidence.
# Widget settings and host limits

Use `parseDashboard(input, policy)` from `@dashboard-collections/framework/document` for both imported documents and persistence. Pass the same policy to `DashboardSurface` so the editor enforces the host's card limit before adding or duplicating a widget. The standalone limit is 100 cards. Hosts can choose a smaller limit, stricter identity rules, and bounded, nonoverlapping saved placement.

Known widget types persist only their documented settings. Multiline Markdown is bounded to 8,192 characters. Links persist `href`; a v1 `url` field migrates when it has an admissible HTTPS destination and no conflicting `href`. User info, IP literals, localhost, query strings and fragments are refused. A widget destination opens through the client and is never an upstream data source. Unknown or unsupported fields in a known widget are refused with the document intact.
# Portable templates

Use a version 1 `DashboardTemplate` for declarative layout and widget capability slots. Instantiate the template with a new dashboard identity and explicit bindings that satisfy each mapped slot. Template documents carry no live source IDs and begin at revision zero. Appearance settings and display profiles use their own contracts.
