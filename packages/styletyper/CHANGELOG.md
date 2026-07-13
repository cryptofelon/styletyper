# styletyper

## 0.4.0

### Minor Changes

- 6390d7b: Rename `generateDts` → `generateStylesheetDts`. The old name was generic enough to import by accident from an unrelated toolchain; the new one matches the `scanModuleStylesheets` / `isModuleStylesheet` family. `generateDts` remains as a `@deprecated` alias (same function, editor strikethrough) and will be removed before 1.0.

### Patch Changes

- c4d9f51: docs: README polish + cross-references

## 0.3.0

### Minor Changes

- c51a3f3: Types now match your bundler's runtime exports exactly, plus a hardened CLI and smarter resolution:

  - **`localsConvention` defaults to `asIs`** — the only convention that's correct against an unconfigured bundler (Vite, css-loader, and Next.js all export original class names only). Set `camelCase` etc. to match your bundler's configuration.
  - **`camelCase`/`camelCaseOnly` now follow lodash rules** (what postcss-modules and css-loader actually apply): underscores camelize too (`card__title` → `cardTitle`), leading capitals lower, accents strip. `dashes`/`dashesOnly` still camelize dash separators only.
  - A class named `.styles` no longer emits a colliding named export (previously produced a `.d.ts` that failed to compile).
  - **Stale typings are cleaned up**: one-shot runs and `--watch` remove generated `.d.ts`/`.d.ts.map` for deleted or renamed stylesheets (signature-checked — hand-written declarations are never touched), so imports of dead stylesheets fail the typecheck.
  - **`--watch` hardening**: batches are serialized (rapid double-saves can no longer race an older compile over a newer one), editing a non-module partial regenerates dependents, and scanner exclusions (node_modules, dist) now apply to watch events.
  - **CLI UX**: `--help`/`--version`, clean errors (with usage) for unknown flags, a hard error for a nonexistent scan directory (a typo'd path no longer exits 0 in CI), a clean error for a missing `--prelude-file`, and honest summaries on partial failure.
  - **Package `exports` resolution honors the `sass`/`style` conditions** (like Vite and sass's own NodePackageImporter), including wildcard subpaths and the legacy `sass`/`style` package.json fields — and never resolves a specifier to a JS file.
  - `resolveSettings`, `CliFlags`, `ResolvedSettings`, `cleanOrphanDts`, `removeGeneratedOutputs`, and `hasSkippedSegment` are now exported.
  - Config file values are type-validated with clean errors; the on-disk cache prunes entries for deleted stylesheets.
  - **Dual ESM + CJS**: the library now ships CJS too, so `require("styletyper")` works from CJS configs on every supported Node.

## 0.2.0

### Minor Changes

- a3fbbac: Add `localsConvention: "asIs"` — emit only the original class names, with no
  camelCase alias. This completes the css-loader `localsConvention` mirror (`asIs`
  is css-loader's own default) and is what **Next.js** exports at runtime, so
  setting it for Next makes the generated keys match Next's CSS Modules exactly
  (the default `camelCase` adds aliases that typecheck but are `undefined` in Next).
  The `examples/nextjs-app` example now uses it.
- 1fd2417: Add an optional `styletyper.config.mjs` config file for the CLI and programmatic
  API. One convention, loaded from the working directory; `export default` an
  object (or use the new `defineConfig` helper for editor types). It supplies
  defaults for `src`, `loadPaths`, `localsConvention`, `silenceDeprecations`,
  `preludeFile`, and `cache` — and any CLI flag overrides the config value.

  Also adds a `--prelude-file <path>` CLI flag (and `preludeFile` config), the
  CLI equivalent of Vite's `additionalData`: a `.scss` prelude injected before
  every `.scss` compile. New exports: `defineConfig`, `loadConfig`,
  `resolveSettings`, `CONFIG_FILENAME`, and the `StyletyperConfig` type.
