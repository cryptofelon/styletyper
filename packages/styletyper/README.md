# styletyper

The engine behind [styletyper](https://github.com/cryptofelon/styletyper):
generates a per-class `.d.ts` (plus a declaration source map for Go to
Definition) next to every `*.module.{scss,css,sass}`. This package is the
**programmatic API and the `styletyper` CLI**.

Using **Vite**? Install
[`vite-plugin-styletyper`](https://www.npmjs.com/package/vite-plugin-styletyper)
instead — it wraps this package and wires generation into dev and build. On
**Next.js**, same idea:
[`next-plugin-styletyper`](https://www.npmjs.com/package/next-plugin-styletyper)
is one line in `next.config`.

Built on `sass-embedded` (Dart Sass, native binary) and
[Lightning CSS](https://lightningcss.dev/) (Rust) — the fastest toolchain of any
CSS-Modules typegen we've measured ([benchmarks](https://github.com/cryptofelon/styletyper#performance)).
Ships both ESM and CJS (the CLI itself runs as ESM). Mix `.scss`, `.css`, and
`.sass` freely: the syntax is detected from the extension, so there's nothing to
configure about which language a file is.

## Install

```sh
npm i -D styletyper
```

## What it writes

Next to `X.module.scss` (or `.css` / `.sass`):

- `X.module.scss.d.ts` — a named export per class, so `import styles from
  "./X.module.scss"` autocompletes `styles.foo` and type-errors on a missing
  class.
- `X.module.scss.d.ts.map` — a declaration source map, so F12 on `styles.foo`
  jumps to the selector. tsserver follows it natively (the map never inlines
  `sourcesContent`, which TypeScript refuses to follow).

Both import shapes are typed:

```ts
import styles from "./X.module.scss";        // default export, all keys
import * as styles from "./X.module.scss";   // named export per valid-id class
```

Values are `string` (the scoped class name); the type-safety is in the **keys**.

## CLI

```
styletyper [dir]                         # default dir: src
  --watch, -w                            # regenerate on change
  --load-path <p>         (repeatable)   # extra SCSS loadPaths (relative to cwd)
  --cwd <dir>                            # package root (NodePackageImporter anchor)
  --locals-convention <c>                # asIs (default) | camelCase | dashes | camelCaseOnly | dashesOnly
  --silence-deprecations <a,b,…>         # Dart Sass deprecation ids to silence
  --prelude-file <p>                     # .scss injected before every .scss compile (like Vite's additionalData)
  --no-cache                             # force a full recompile (ignore the on-disk cache)
  --help, -h / --version, -v
```

Runs are cached: an unchanged re-run skips the compile and finishes in
milliseconds. The cache lives in `node_modules/.cache/styletyper/` and is keyed
by each stylesheet's `@use` closure (size + mtime), so editing any partial
regenerates the modules that depend on it — in `--watch` too.

Stale output never lingers: typings whose stylesheet was deleted or renamed are
removed on every run (only files matching the generated shape are touched). A
nonexistent scan directory is a hard error — a typo'd path can't silently pass
in CI.

```sh
styletyper                                        # src/**/*.module.{scss,css,sass}
styletyper styles --watch                         # a different directory
styletyper src --load-path src/styles             # bare `@use "theme/…"`
styletyper src --cwd packages/ui                  # per-package in a monorepo
styletyper src --locals-convention camelCaseOnly  # only the camelCased keys
styletyper src --prelude-file src/_prelude.scss   # inject shared vars/mixins into every .scss
```

`--watch` uses `fs.watch(recursive)` — macOS and Windows always, Linux on kernel
≥ 5.14. One-shot runs are unaffected.

## Config file (optional)

**Do you need this?** Probably not. If you pass no flags, or you're on Vite (the
plugin takes options directly), skip it. It exists so a CLI/API project can put
its load paths, a shared prelude, etc. in one place instead of retyping flags on
every run.

There's exactly one convention — a **`styletyper.config.mjs`** in the working
directory that `export default`s an object. `.mjs` is loaded by Node as ESM on
any project (CommonJS or ESM), so it works everywhere on Node ≥ 20:

```js
// styletyper.config.mjs
import { defineConfig } from "styletyper";

export default defineConfig({
  src: "src",                          // dir to scan (default "src")
  loadPaths: ["src/styles"],           // extra @use load paths
  preludeFile: "src/styles/_prelude.scss", // injected before each .scss compile
  localsConvention: "camelCaseOnly",
  silenceDeprecations: ["import"],
  // cache: false,                     // opt out of the on-disk cache
});
```

`defineConfig` is an identity helper purely for editor autocomplete — a plain
object works too. **Any CLI flag overrides the config value**, so the config is
your default and flags are one-off overrides:

```sh
styletyper                     # uses styletyper.config.mjs
styletyper packages/ui/src     # positional dir overrides config.src
styletyper --no-cache          # overrides config.cache for this run
```

The `preludeFile` is SCSS-syntax, so it's applied to `.scss` files only; `.css`
and `.sass` in the same project compile without it. Programmatic callers can load
the same file with `loadConfig(cwd)` and merge it with `resolveSettings`.

**Coming from a bundler-injected prelude?** If your build injects globals via
Vite's `css.preprocessorOptions.scss.additionalData` (or an equivalent) and
your module stylesheets *use* those globals, mirror the injection here with
`preludeFile` / `--prelude-file` — the CLI is deliberately bundler-agnostic
and never reads another tool's config, so it won't inherit the injection on
its own. On Vite itself, prefer
[`vite-plugin-styletyper`](https://www.npmjs.com/package/vite-plugin-styletyper),
which replays `additionalData` automatically: environment inheritance is the
plugins' job; the CLI's job is to behave identically everywhere.

## Programmatic API

```ts
import { generateStylesheetDts, scanModuleStylesheets } from "styletyper";

for (const file of await scanModuleStylesheets("src")) {
  await generateStylesheetDts(file, { packageDir: process.cwd() });
}
```

- `generateStylesheetDts(path, opts)` — compile one stylesheet and write its
  `.d.ts` + `.d.ts.map` (skips writing when unchanged, so watchers don't loop).
  A deprecated `generateDts` alias remains until 1.0.
- `scanModuleStylesheets(dir)` — recursively collect `*.module.{scss,css,sass}`
  (skips `node_modules` / build dirs).
- `extractClasses(path, source, opts)` — the raw pipeline: class names, compiled
  CSS, and sass's CSS→source map.
- `isModuleStylesheet(name)` / `MODULE_SUFFIXES` — the accepted-suffix predicate.
- `findWorkspaceRoot` / `nearestPackageDir` / `disposeCompiler` — the resolution
  helpers and embedded-Sass teardown that `vite-plugin-styletyper` builds on.
- `loadConfig(cwd)` / `resolveSettings(cwd, flags, config)` / `defineConfig` — the
  optional [config file](#config-file-optional) loader and flag-merge used by the CLI.

`opts` (`GenerateOptions`): `packageDir`, `loadPaths`, `localsConvention`,
`silenceDeprecations`, `prelude` (`.scss`-only injected SCSS), and `cache` —
pass `createCache(dir)`'s result to skip unchanged files like the CLI does.

## `localsConvention`

Mirrors css-loader / Vite's `css.modules.localsConvention`:

| Value | Keys emitted for `.size-xs` | …and for BEM `.card__title` |
|---|---|---|
| `asIs` (default) | `"size-xs"` only | `card__title` only |
| `camelCase` | `"size-xs"` **and** `sizeXs` | both, alias `cardTitle` |
| `camelCaseOnly` | `sizeXs` only | `cardTitle` only |
| `dashes` | `"size-xs"` **and** `sizeXs` | `card__title` only (dashes camelize, underscores don't) |
| `dashesOnly` | `sizeXs` only | `card__title` only |

The `camelCase*` conventions follow lodash rules — exactly what postcss-modules
(Vite) and css-loader apply at runtime, underscores included. Non-identifier
keys become quoted object members; reserved words (e.g. a `.switch` class) stay
on the default export but aren't emitted as named exports.

**Match your bundler.** The default `asIs` matches an *unconfigured* bundler —
Vite with no `localsConvention` set, css-loader's default, and Next.js all
export original class names only, so the default types are always sound. If
your bundler is configured with a convention, set the same one here and the
aliases become real. (The [Vite plugin](https://www.npmjs.com/package/vite-plugin-styletyper)
reads it from your Vite config automatically; [`next-plugin-styletyper`](https://www.npmjs.com/package/next-plugin-styletyper)
defaults to `asIs` — see [`examples/nextjs-app`](https://github.com/cryptofelon/styletyper/tree/main/examples/nextjs-app).)

## Nested / BEM selectors

Flat classes are located directly in the source (comment- and string-aware, so a
class named in a comment or `content: ".btn"` isn't mistaken for a selector).
Classes whose final name isn't literal in the source — `&__title`, `&--active`,
`@extend` — are traced through sass's CSS→SCSS source map back to the exact line,
including into an `@use`d partial. Anything untraceable falls back to the top of
the file.

## Cross-package `@use`

`@use "@scope/pkg/theme/tokens"` resolves in a workspace with no extra config: a
package-specifier importer honors the target's `exports` map with the sass
ecosystem's conditions (`sass`, `style`, then `default` — including wildcard
subpaths and the legacy `sass`/`style` package.json fields), sass's
`NodePackageImporter` handles `pkg:` URLs, and `loadPaths` handles bare relative
imports. A specifier whose export resolves to JS is left alone (clean sass
error, never a mystery load). Resolution anchors at the file's nearest
`package.json` (or `--cwd`) and never walks above the workspace root.

## Notes

- `.d.ts` / `.d.ts.map` are compile-time only — never bundled. They're written
  next to the stylesheet; the tidy default is to **gitignore them and regenerate
  on build** (`"prebuild": "styletyper src"`, near-instant thanks to the cache)
  rather than commit generated files. Ignore with `*.module.*.d.ts` +
  `*.module.*.d.ts.map`.
- Output is deterministic (keys sorted), so reruns don't churn the files.
- When bumping `sass-embedded`: `silenceDeprecations` is cast to sass's literal
  union once in `src/extract.ts`; unknown ids fail at runtime, not compile time.

## License

[MIT](https://github.com/cryptofelon/styletyper/blob/main/packages/styletyper/LICENSE)
