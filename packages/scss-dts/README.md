# @anterra/scss-dts

**Type-safe CSS Modules for TypeScript — generated automatically while you
work.** Your class names show up in autocomplete, a typo'd, renamed, or deleted
class is a compile-time error, and the typings regenerate the moment you save —
there is no codegen command to remember. Covers **SCSS, plain CSS, and indented
Sass** (`*.module.{scss,css,sass}`), and **Go to Definition works in any
tsserver editor with zero setup** — no plugin, no tsconfig edits.

<!-- Restore when the GitHub repo goes public (raw URLs 404 on a private repo):
<p align="center">
  <img src="https://raw.githubusercontent.com/AnterraGG/scss-dts/main/docs/assets/demo.svg" width="720" alt="Animated demo: typing styles. shows autocomplete of SCSS class names; a typo gets a red squiggle with a TypeScript error; F12 jumps to the .button rule in the .scss file">
</p>
-->

Three things you get:

- **Actually typed** — a named export per class, not a `Record<string, string>`
  that accepts any property name. `styles.buton` is a compile-time error with a
  *"Did you mean 'button'?"*, in the editor and in CI.
- **Fully automatic** — save or create a `.module.scss` while `vite dev` or
  `scss-dts --watch` runs and its types are already there. Works with any Vite
  app via the plugin, and with any TypeScript project at all via the CLI —
  Next.js, webpack, esbuild, plain `tsc` — because it only writes sibling
  `.d.ts` files; nothing hooks the bundler.
- **Navigable, zero setup** — F12 on `styles.button` lands on the
  `.button { … }` rule in the stylesheet, natively: tsserver follows the
  generated declaration maps on its own, so there is no editor plugin to
  install and nothing to configure.

<!-- Restore when the GitHub repo goes public (raw URLs 404 on a private repo):
<p align="center">
  <img src="https://raw.githubusercontent.com/AnterraGG/scss-dts/main/docs/assets/autogen-demo.svg" width="720" alt="Animated demo: with a watcher running, saving a new Card.module.scss instantly generates Card.module.scss.d.ts in the file tree, and styles.card autocompletes in Card.tsx — no codegen command was run">
</p>
-->

Built on a native-speed toolchain:
[`sass-embedded`](https://www.npmjs.com/package/sass-embedded) (the Dart Sass
compiler, shipped as a native binary; SCSS → CSS) + [Lightning
CSS](https://lightningcss.dev/) (Rust; CSS-modules class extraction). No
prettier, no postcss, ESM-only. Full docs, comparison table, and compatibility
matrix: [the repo README](https://github.com/AnterraGG/scss-dts#readme).

It generates, next to each `X.module.scss` (or `.module.css` / `.module.sass` —
the syntax is picked from the extension):

- `X.module.scss.d.ts` — fully typed class names, so `import styles from
  "./X.module.scss"` autocompletes `styles.foo` and **type-errors** on a class
  that doesn't exist.
- `X.module.scss.d.ts.map` — a declaration source map, so **"Go to Definition"**
  on `styles.foo` jumps to the real class selector. tsserver follows it
  natively (the map deliberately never inlines `sourcesContent`, which
  TypeScript refuses to follow) — pinned against a real tsserver in
  [`test/tsserver.integration.test.ts`](https://github.com/AnterraGG/scss-dts/blob/main/packages/scss-dts/test/tsserver.integration.test.ts).

Both import shapes are typed:

```ts
import styles from "./X.module.scss";        // default export (object of all keys)
import * as styles from "./X.module.scss";   // named export per valid-id class
```

Values are typed `string` (the runtime value is the *scoped* class name) —
type-safety comes from the **keys**.

## Install

```sh
npm i -D @anterra/scss-dts        # pnpm add -D / yarn add -D
```

`vite` is an **optional** peer dependency: the CLI and the programmatic API work
without it; only the `/vite` subpath needs it.

## Usage

### 1. Vite plugin

```ts
// vite.config.ts
import { scssDts } from "@anterra/scss-dts/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [scssDts()],
});
```

Regenerates one file's types on save (`vite dev`, HMR) and all of them on
`vite build`. The generation is a pure side effect — the plugin never rewrites
the CSS, so Vite's own CSS pipeline is untouched.

| Option | Default | Meaning |
|---|---|---|
| `enabledMode` | `["development", "production"]` | Which Vite modes the plugin runs in. Example: `["development"]` to skip generation on CI builds. |
| `loadPaths` | `config.css.preprocessorOptions.scss.loadPaths` | Extra SCSS load paths for bare `@use "theme/…"` imports. Example: `["src/styles"]`. |
| `localsConvention` | `config.css.modules.localsConvention` (else `camelCase`) | Which keys are emitted — see below. Example: `"camelCaseOnly"`. Vite's function form can't be modelled; the plugin warns and falls back to `camelCase`. |
| `silenceDeprecations` | `[]` | Dart Sass deprecation ids to silence. Example: `["import", "global-builtin"]`. |

The plugin `name` is `"scss-dts"` (stable, so it can be located or pruned in a
derived Vite config).

### 2. CLI — no Vite required

```jsonc
// package.json
{
  "scripts": {
    "gen": "scss-dts src",
    "gen:watch": "scss-dts src --watch"
  }
}
```

```
scss-dts [dir]                           # scan <cwd>/src/**/*.module.{scss,css,sass} (default: src)
  --watch, -w                            # regenerate on change
  --load-path <p>         (repeatable)   # extra SCSS loadPaths (relative to cwd)
  --cwd <dir>                            # package root (NodePackageImporter anchor)
  --locals-convention <c>                # camelCase (default) | dashes | camelCaseOnly | dashesOnly
  --silence-deprecations <a,b,…>         # Dart Sass deprecation ids to silence
```

Examples:

```sh
scss-dts                                        # types for src/**/*.module.{scss,css,sass}
scss-dts styles --watch                         # watch a non-default directory
scss-dts src --load-path src/styles             # bare `@use "theme/…"` imports
scss-dts src --cwd packages/ui                  # per-package run in a monorepo
scss-dts src --locals-convention camelCaseOnly  # emit only the camelCased keys
scss-dts src --silence-deprecations import      # quiet Dart Sass's @import warnings
```

`--watch` uses `fs.watch(recursive)`: supported on macOS and Windows, and on
Linux only since kernel 5.14 (older kernels silently watch the top level only).
One-shot runs are unaffected.

### 3. Programmatic API

```ts
import { generateScssDts, extractClasses, scanModuleScss } from "@anterra/scss-dts";

for (const file of await scanModuleScss("src")) {
  await generateScssDts(file, { packageDir: process.cwd() });
}
```

- `generateScssDts(path, opts)` — compile one `*.module.{scss,css,sass}` and
  write its `.d.ts` + `.d.ts.map` (skip-if-unchanged, so watchers don't loop).
- `extractClasses(path, source, opts)` — the raw pipeline: returns the class
  names, the compiled CSS, and sass's CSS→source map.
- `scanModuleScss(dir)` — recursively collect `*.module.{scss,css,sass}` (skips
  `node_modules`/build output).
- `isModuleStylesheet(fileName)` / `MODULE_SUFFIXES` — the accepted-suffix
  predicate the CLI and Vite plugin share.

## `localsConvention` semantics

Mirrors css-loader / Vite's `css.modules.localsConvention`:

| Value | Keys emitted for `.size-xs` |
|---|---|
| `camelCase` (default) | `"size-xs"` **and** `sizeXs` — both exist at runtime |
| `dashes` | same as `camelCase` for class names (only dashes are camelized) |
| `camelCaseOnly` | `sizeXs` only — the original key is removed |
| `dashesOnly` | `sizeXs` only (dashes camelized, original removed) |

Keys that aren't valid identifiers are typed as quoted object members; reserved
words (e.g. a `.switch` class) stay reachable via the default export but are not
emitted as named exports (`export const switch` would be illegal).

## Source-map accuracy (nested/BEM selectors included)

Flat classes are located directly in the SCSS — comment- and string-aware, so a
class *mentioned* in `/* use .btn */` or `content: ".btn"` is never mistaken for
its real selector.

Classes whose final name is **not literal in the source** — `&__title`,
`&--active`, `@extend` output — are resolved through a **chained source map**:
the compiled CSS contains the final class name, and sass's own CSS→SCSS map
(`sourceMap: true`) traces it back to the exact `&__title` line in the SCSS.
A class defined in an `@use`d **partial** traces all the way into the partial:
the partial is added to the declaration map's `sources`, so Go-to-Definition
lands on the selector in `_theme.scss` itself. Anything genuinely untraceable
falls back to the top of the file.

## Cross-package `@use` resolution

`@use "@scope/pkg/theme/tokens"` in a workspace resolves with no extra config:

1. A package-specifier importer resolves bare specifiers via Node package
   resolution, honoring the target package's `exports` map (the piece
   `NodePackageImporter` doesn't cover — and `loadPaths` can't, since it does
   plain filesystem resolution without the `exports` remap).
2. sass's `NodePackageImporter` handles explicit `pkg:` URLs.
3. `loadPaths` handles bare relative imports (`@use "theme/…"`).

Resolution is anchored at the file's nearest `package.json` directory (Vite
plugin) or `--cwd` (CLI). The upward walk is bounded by the workspace root —
detected as the nearest `pnpm-workspace.yaml`, lockfile (`package-lock.json`,
`yarn.lock`, `bun.lock`/`bun.lockb`), `.git`, or `package.json` with a
`workspaces` field.

## Notes

- `.d.ts` / `.d.ts.map` are compile-time only — never imported at runtime, so
  never bundled. They are written **next to the `.scss`**; commit them or
  gitignore them as you prefer (committing makes typed imports visible without a
  generate step).
- TS resolves `import "./X.module.scss"` to `X.module.scss.d.ts` via its
  extension-append lookup — no `allowArbitraryExtensions` needed.
- Output is deterministic (class keys are sorted), so repeated runs never churn
  the generated files.

## Maintenance — upgrading `sass-embedded`

`silenceDeprecations` accepts plain strings at this package's API boundary,
while `sass-embedded` types it as a union of known deprecation-id literals. The
cast happens once in `src/extract.ts`. When bumping `sass-embedded`, be aware
that a renamed or removed id won't fail the build — sass reports unknown ids at
runtime — and a newly introduced deprecation simply starts warning until callers
opt to silence it.

## License

[MIT](./LICENSE)
