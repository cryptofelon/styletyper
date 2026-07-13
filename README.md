<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/logo-dark.svg">
    <img src="./docs/assets/logo-light.svg" alt="styletyper" width="340">
  </picture>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/styletyper"><img src="https://img.shields.io/npm/v/styletyper?label=styletyper&color=d6337f" alt="npm: styletyper"></a>
  <a href="https://www.npmjs.com/package/vite-plugin-styletyper"><img src="https://img.shields.io/npm/v/vite-plugin-styletyper?label=vite-plugin&color=d6337f" alt="npm: vite-plugin-styletyper"></a>
  <a href="https://www.npmjs.com/package/next-plugin-styletyper"><img src="https://img.shields.io/npm/v/next-plugin-styletyper?label=next-plugin&color=d6337f" alt="npm: next-plugin-styletyper"></a>
  <a href="https://github.com/cryptofelon/styletyper/actions/workflows/ci.yml"><img src="https://github.com/cryptofelon/styletyper/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/github/license/cryptofelon/styletyper?color=blue" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A5%2020-brightgreen" alt="Node >= 20">
</p>

**Typed CSS Modules, zero effort.** Save a stylesheet — the types are already
there.

Class names autocomplete. A typo'd or deleted class is a compile-time error.
**F12 jumps from `styles.button` straight to the `.button` rule** — in any
tsserver editor, no editor plugin, no config. And it's the **fastest
CSS-Modules type generator measured**, cold and warm, SCSS and CSS
([benchmarks](#performance)).

```ts
import styles from "./Button.module.scss";

styles.button;  // ✅ autocompletes — keys come straight from your .scss
styles.primary; // ✅ every class, typed
styles.buton;   // ❌ compile-time error: did you mean 'button'?
// F12 on styles.button → the .button { … } rule in the stylesheet
```

<p align="center">
  <img src="./docs/assets/demo.svg" width="720" alt="Animated demo: autocomplete of SCSS class names; a typo gets a red squiggle with a TypeScript error; F12 jumps to the .button rule in the .scss file">
</p>

## Quick start

**Vite** — one line, done:

```sh
npm i -D vite-plugin-styletyper
```

```ts
// vite.config.ts
import { defineConfig } from "vite";
import styletyper from "vite-plugin-styletyper";

export default defineConfig({ plugins: [styletyper()] });
```

**Next.js** — one line in `next.config` (`.js` or `.mjs`, webpack or Turbopack):

```sh
npm i -D next-plugin-styletyper
```

```js
// next.config.mjs
import withStyletyper from "next-plugin-styletyper";

export default withStyletyper({ /* your Next config */ });
```

**Anywhere else** — the CLI writes sibling `.d.ts` files and stays out of your
build:

```sh
npm i -D styletyper
npx styletyper src            # one-shot
npx styletyper src --watch    # regenerate on save
```

`.scss`, `.css`, and `.sass` side by side, syntax detected per file. Zero
required config — your bundler's config *is* the config
([how that works](./docs/details.md#zero-required-config-how-it-reads-yours)).
Options exist when you need them.

## Why this one

- **The types never lie.** Keys are emitted exactly as your bundler exports
  them at runtime — original names by default, camelCase aliases only when
  your config actually produces them. If it typechecks, it exists.
- **Fastest in its class.** Native Dart Sass + Lightning CSS (Rust) and a
  persistent cache: 1,000 stylesheets cold in under a second, unchanged
  re-runs in ~90 ms. [Numbers →](#performance)
- **Nothing goes stale.** Types regenerate on save, and when a stylesheet is
  deleted its types are cleaned up too — a dead import fails the build instead
  of lingering green.
- **F12 works out of the box.** Generated declaration maps land Go to
  Definition on the selector itself; tsserver follows them natively.
  [How →](./docs/details.md#how-go-to-definition-works-no-editor-plugin)

Here it is end to end — a new stylesheet is saved and its types just appear:

<p align="center">
  <img src="./docs/assets/autogen-demo.svg" width="720" alt="Animated demo: with a watcher running, saving a new Card.module.scss instantly generates Card.module.scss.d.ts, and styles.card autocompletes in Card.tsx — no codegen command was run">
</p>

## Performance

Measured with the committed [benchmark harness](./bench) — hyperfine medians on
Apple Silicon, realistic BEM fixtures. Full tables and methodology in
[`bench/README.md`](./bench/README.md).

**SCSS, cold (fresh generation):**

| Files | styletyper | happy-css-modules | typed-scss-modules |
|---|---|---|---|
| 200 | **358 ms** | 1,767 ms | 1,234 ms |
| 1,000 | **923 ms** | 8,422 ms | 4,050 ms |
| 2,000 | **2,306 ms** | 20,672 ms | 8,272 ms |

**Unchanged re-run** (the cache skips the compile) — 1,000 files: **94 ms** vs
happy-css-modules 320 ms vs typed-scss-modules 4,215 ms.

**Plain CSS** (200 files) — cold **158 ms** vs typed-css-modules 357 ms vs
css-modules-kit 389 ms; warm **63 ms** vs 345 ms vs 374 ms.

Against [typed-scss-modules](https://github.com/skovy/typed-scss-modules),
[happy-css-modules](https://github.com/mizdra/happy-css-modules),
[typed-css-modules](https://github.com/Quramy/typed-css-modules), and
[css-modules-kit](https://github.com/mizdra/css-modules-kit): styletyper wins
every generation benchmark — SCSS and CSS, cold and warm.

## Generated files

The `.d.ts` / `.d.ts.map` sit next to each stylesheet, compile-time only —
never bundled. Gitignore them and let the plugin (or a `prebuild` script)
regenerate:

```gitignore
# styletyper output
*.module.*.d.ts
*.module.*.d.ts.map
```

## Packages

| Package | What it is |
|---|---|
| [`vite-plugin-styletyper`](./packages/vite-plugin-styletyper) | The Vite plugin. The front door for Vite apps. |
| [`next-plugin-styletyper`](./packages/next-plugin-styletyper) | The Next.js plugin — in-process, webpack + Turbopack. |
| [`styletyper`](./packages/styletyper) | The engine: CLI + programmatic API. Powers both plugins. |
| [`typescript-plugin-styletyper`](./packages/typescript-plugin-styletyper) | Retired (private, unpublished): tsserver follows the maps natively, so it wasn't needed. |

## Examples

- [`examples/vite-app`](./examples/vite-app) — Vite + vanilla TS, one-line setup.
- [`examples/nextjs-app`](./examples/nextjs-app) — Next.js App Router, one line in `next.config`.
- [`examples/cli-only`](./examples/cli-only) — no bundler, CLI scripts only.

## Learn more

- [Details & compatibility](./docs/details.md) — Go to Definition internals,
  compatibility matrix, the cache.
- [`styletyper` reference](./packages/styletyper#readme) — CLI flags, the
  programmatic API, `localsConvention`, cross-package `@use`, the optional
  [config file](./packages/styletyper#config-file-optional).

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

[MIT](./LICENSE) © cryptofelon
