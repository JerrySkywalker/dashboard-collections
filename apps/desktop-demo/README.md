# Desktop demo

Run the root `pnpm run build:desktop` command from a checkout with the installed Tauri toolchain. Set `CARGO_TARGET_DIR` to the intended artifact directory before building. The UI is built from the same fixture playground used on the Web. The candidate uses local application assets, system tray controls, optional always-on-top, read-only monitor geometry, and window geometry persistence.

The Windows target is per-user NSIS. This candidate enables no update feed, signing, or autostart service. Always-on-top is a session choice. Application startup still requires a user launch.
