# styletyper

The engine behind [styletyper](https://github.com/cryptofelon/styletyper):
generates a per-class `.d.ts` (plus a declaration source map for Go to
Definition) next to every `*.module.{scss,css,sass}`. This package is the
**programmatic API and the `styletyper` CLI**.

Using **Vite**? Install
[`vite-plugin-styletyper`](https://www.npmjs.com/package/vite-plugin-styletyper)
instead — it wraps this package and wires generation into dev and build.

Built on `sass-embedded` (Dart Sass, native binary) and
[Lightning CSS](https://lightningcss.dev/) (Rust) — the fastest toolchain of any
CSS-Modules typegen we've measured ([benchmarks](https://github.com/cryptofelon/styletyper#performance)).
ESM-only. Mix `.scss`, `.css`, and `.sass` freely: the syntax is detected from
the extension, so there's nothing to configure about which language a file is.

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
  --locals-convention <c>                # camelCase (default) | dashes | camelCaseOnly | dashesOnly
  --silence-deprecations <a,b,…>         # Dart Sass deprecation ids to silence
  --no-cache                             # force a full recompile (ignore the on-disk cache)
```

Runs are cached: an unchanged re-run skips the compile and finishes in
milliseconds. The cache lives in `node_modules/.cache/styletyper/` and is keyed
by each stylesheet's `@use` closure (size + mtime), so editing any partial
regenerates the modules that depend on it.

```sh
styletyper                                        # src/**/*.module.{scss,css,sass}
styletyper styles --watch                         # a different directory
styletyper src --load-path src/styles             # bare `@use "theme/…"`
styletyper src --cwd packages/ui                  # per-package in a monorepo
styletyper src --locals-convention camelCaseOnly  # only the camelCased keys
```

`--watch` uses `fs.watch(recursive)` — macOS and Windows always, Linux on kernel
≥ 5.14. One-shot runs are unaffected.

## Programmatic API

```ts
import { generateDts, scanModuleStylesheets } from "styletyper";

for (const file of await scanModuleStylesheets("src")) {
  await generateDts(file, { packageDir: process.cwd() });
}
```

- `generateDts(path, opts)` — compile one stylesheet and write its `.d.ts` +
  `.d.ts.map` (skips writing when unchanged, so watchers don't loop).
- `scanModuleStylesheets(dir)` — recursively collect `*.module.{scss,css,sass}`
  (skips `node_modules` / build dirs).
- `extractClasses(path, source, opts)` — the raw pipeline: class names, compiled
  CSS, and sass's CSS→source map.
- `isModuleStylesheet(name)` / `MODULE_SUFFIXES` — the accepted-suffix predicate.
- `findWorkspaceRoot` / `nearestPackageDir` / `disposeCompiler` — the resolution
  helpers and embedded-Sass teardown that `vite-plugin-styletyper` builds on.

`opts` (`GenerateOptions`): `packageDir`, `loadPaths`, `localsConvention`,
`silenceDeprecations`, and `prelude` (`.scss`-only injected SCSS).

## `localsConvention`

Mirrors css-loader / Vite's `css.modules.localsConvention`:

| Value | Keys emitted for `.size-xs` |
|---|---|
| `camelCase` (default) | `"size-xs"` **and** `sizeXs` |
| `dashes` | same as `camelCase` for class names |
| `camelCaseOnly` | `sizeXs` only |
| `dashesOnly` | `sizeXs` only |

Non-identifier keys become quoted object members; reserved words (e.g. a
`.switch` class) stay on the default export but aren't emitted as named exports.

## Nested / BEM selectors

Flat classes are located directly in the source (comment- and string-aware, so a
class named in a comment or `content: ".btn"` isn't mistaken for a selector).
Classes whose final name isn't literal in the source — `&__title`, `&--active`,
`@extend` — are traced through sass's CSS→SCSS source map back to the exact line,
including into an `@use`d partial. Anything untraceable falls back to the top of
the file.

## Cross-package `@use`

`@use "@scope/pkg/theme/tokens"` resolves in a workspace with no extra config: a
package-specifier importer honors the target's `exports` map, sass's
`NodePackageImporter` handles `pkg:` URLs, and `loadPaths` handles bare relative
imports. Resolution anchors at the file's nearest `package.json` (or `--cwd`) and
never walks above the workspace root.

## Notes

- `.d.ts` / `.d.ts.map` are compile-time only — never bundled. They're written
  next to the stylesheet; commit or gitignore them as you like.
- Output is deterministic (keys sorted), so reruns don't churn the files.
- When bumping `sass-embedded`: `silenceDeprecations` is cast to sass's literal
  union once in `src/extract.ts`; unknown ids fail at runtime, not compile time.

## License

[MIT](./LICENSE)
