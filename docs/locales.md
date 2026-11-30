# Locale packs

The browser-safe `@dashboard-collections/framework/i18n` API resolves BCP 47 preferences and provides per-locale number, date and time-zone formatters. The application can register additional message namespaces in its own registry. Register each namespace once, with the complete English message ID set, and provide a local loader for each supported locale. Pack loading checks the key set and message placeholder signatures.

English and Simplified Chinese remain available synchronously for standalone rendering and existing consumers. Traditional Chinese and Japanese are loaded on demand. Both are translation candidates pending independent language review. The synthetic `en-XA` and `ar-XB` locales exercise expanded text and right-to-left layout.

Message patterns support named string and numeric arguments, and an ICU cardinal plural subset with named arguments in branches, exact integer matches, and a required `other` branch. Formatters use the local Intl implementation. Message evaluation takes plain values. React keeps formatted text separate from markup. Source units and currencies retain their original meaning.

Generate the Rust tray message table with `pnpm build:package` and `node scripts/native-messages.mjs`. Use `node scripts/native-messages.mjs --check` to compare the tracked source with the current catalog. A host can include the table directly from the exact framework package.
