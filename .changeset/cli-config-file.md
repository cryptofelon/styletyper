---
"styletyper": minor
---

Add an optional `styletyper.config.mjs` config file for the CLI and programmatic
API. One convention, loaded from the working directory; `export default` an
object (or use the new `defineConfig` helper for editor types). It supplies
defaults for `src`, `loadPaths`, `localsConvention`, `silenceDeprecations`,
`preludeFile`, and `cache` — and any CLI flag overrides the config value.

Also adds a `--prelude-file <path>` CLI flag (and `preludeFile` config), the
CLI equivalent of Vite's `additionalData`: a `.scss` prelude injected before
every `.scss` compile. New exports: `defineConfig`, `loadConfig`,
`resolveSettings`, `CONFIG_FILENAME`, and the `StyletyperConfig` type.
