# styletyper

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
