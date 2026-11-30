# Theme Pack and Appearance Preset

The `@dashboard-collections/framework/theme` entry point resolves presentation without a browser or access to dashboard state. Use `theme-react` to follow the local operating-system appearance and reduced-motion preferences.

A Theme Pack identifies a color scheme by ID and version. Each variant provides a complete token dictionary or declares `inherits: "base"` to add or override tokens from the shared base. A missing variant uses Graphite in the requested mode and reports the fallback. OLED variants always use a pure-black canvas. System mode chooses light or dark locally.

This interchange format supports an allowlisted subset of DTCG concepts. Each token is an object with `$type` and `$value`. Accepted values are six-digit sRGB colors, bounded pixel dimensions and opacity, registered font profiles, and same-type references such as `{primitive.accent}`. It supports localized metadata for four shipped locales. Import rejects unsupported versions, unknown fields or references, cyclic graphs, markup and nonliteral CSS. The maximum JSON size is 64 KiB.

An Appearance Preset combines an exact Theme Pack version with mode, optional accent, chart palette and version, typography, density, contrast and motion settings. Compose the default, global selection, dashboard override, local override and temporary preview in that order. Neither document includes widget content, source configuration or display geometry. Export uses sorted keys and deterministic formatting.

Check the resolved contrast pairs before applying or saving an imported preset. The supported contrast thresholds depend on the role of each foreground. Chart series preserve stable ordering and retain their text labels and data alternatives.
