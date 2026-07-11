<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/logo-dark.svg">
    <img src="./docs/assets/logo-light.svg" alt="styletyper" width="340">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/cryptofelon/styletyper/actions/workflows/ci.yml"><img src="https://github.com/cryptofelon/styletyper/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/github/license/cryptofelon/styletyper?color=blue" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A5%2020-brightgreen" alt="Node >= 20">
  <!-- Uncomment after the first npm publish (they 404 until then):
  <a href="https://www.npmjs.com/package/vite-plugin-styletyper"><img src="https://img.shields.io/npm/v/vite-plugin-styletyper?label=vite-plugin-styletyper" alt="npm: vite-plugin-styletyper"></a>
  <a href="https://www.npmjs.com/package/styletyper"><img src="https://img.shields.io/npm/v/styletyper?label=styletyper" alt="npm: styletyper"></a>
  -->
</p>

Type-safe CSS Modules for TypeScript, generated automatically as you work.
Class names autocomplete, a typo'd or deleted class is a compile-time error, and
**F12 jumps from `styles.button` straight to the `.button` rule** — in any
tsserver editor, with no editor plugin and no config.

Mix `.scss`, `.css`, and `.sass` in one codebase and forget about it: the syntax
is detected per file, there's **nothing to configure**, and it's the **fastest
CSS-Modules type generator measured** — faster than every alternative in every
category ([benchmarks](#performance)).

## Ways to use it

- **Vite plugin** — [`vite-plugin-styletyper`](./packages/vite-plugin-styletyper).
  Zero config; regenerates types on save and on build. Most Vite users want this.
- **Next.js plugin** — [`next-plugin-styletyper`](./packages/next-plugin-styletyper).
  One line in `next.config`; generates on `next build` and live in `next dev`,
  in-process (works with webpack and Turbopack).
- **CLI** — the `styletyper` command (one-shot or `--watch`), for any other
  project: webpack, esbuild, plain `tsc`.
- **Programmatic API** — call the generator from your own scripts.

The CLI and API are the [`styletyper`](./packages/styletyper) package; the Vite
and Next plugins wrap it.

## Quick start (Vite)

```sh
npm i -D vite-plugin-styletyper
```

```ts
// vite.config.ts
import { defineConfig } from "vite";
import styletyper from "vite-plugin-styletyper";

export default defineConfig({ plugins: [styletyper()] });
```

Run `vite`. That's the whole setup — no options, no codegen step. Types appear
next to each stylesheet and stay in sync on save.

## Quick start (Next.js)

```sh
npm i -D next-plugin-styletyper
```

```js
// next.config.mjs
import withStyletyper from "next-plugin-styletyper";

export default withStyletyper({ /* your Next config */ });
```

Run `next dev` or `next build`. It generates in-process (no CLI, no extra
process), and defaults to the `asIs` key convention so the types match Next's CSS
Modules exactly. See [`examples/nextjs-app`](./examples/nextjs-app).

<!--
  The demos below are self-contained animated SVGs. Swap them for real screen
  recordings anytime: GitHub READMEs accept drag-and-drop .mp4 in the web editor.
-->
<p align="center">
  <img src="./docs/assets/demo.svg" width="720" alt="Animated demo: autocomplete of SCSS class names; a typo gets a red squiggle with a TypeScript error; F12 jumps to the .button rule in the .scss file">
</p>

```ts
import styles from "./Button.module.scss";

styles.button;        // ✅ autocompletes — keys come from your .scss
styles.buttonPrimary; // ✅ `&--primary` too (camelCase alias)
styles.buton;         // ❌ compile-time error: did you mean 'button'?
// F12 on styles.button → the `.button { … }` rule in Button.module.scss
```

## What you get

- **Real types.** A named export per class, not a `Record<string, string>` that
  swallows every typo. Rename or delete a class and TypeScript flags every use.
- **Zero configuration.** No options to set, no language to declare. Drop in the
  plugin (or point the CLI at a folder) and every `*.module.{scss,css,sass}` is
  typed — SCSS, plain CSS, and indented Sass, side by side.
- **No codegen step.** Save or create a stylesheet while `vite dev` or
  `styletyper --watch` runs and its types are already there. Nothing to forget,
  nothing to go stale.
- **Go to Definition, zero setup.** F12 lands on the selector in the stylesheet,
  natively — tsserver follows the generated declaration maps on its own. No
  editor plugin, ever. [How it works →](./docs/details.md#how-go-to-definition-works-no-editor-plugin)
- **Fastest in its class.** Native Dart Sass + Lightning CSS (Rust), plus a
  cache that makes an unchanged re-run near-instant. [Numbers →](#performance)

Here it is end to end — a new stylesheet is saved and its types just appear:

<p align="center">
  <img src="./docs/assets/autogen-demo.svg" width="720" alt="Animated demo: with a watcher running, saving a new Card.module.scss instantly generates Card.module.scss.d.ts, and styles.card autocompletes in Card.tsx — no codegen command was run">
</p>

## Quick start (no Vite)

The CLI only writes sibling `.d.ts` files, so it coexists with whatever builds
your app:

```sh
npm i -D styletyper
npx styletyper src            # one-shot: types for src/**/*.module.{scss,css,sass}
npx styletyper src --watch    # regenerate on save
```

Need persistent options (load paths, a shared prelude)? Drop a one-off
[`styletyper.config.mjs`](./packages/styletyper#config-file-optional). Most
projects don't.

## Generated files

The `.d.ts` / `.d.ts.map` sit next to each stylesheet and are **compile-time only
— never bundled** into your app. The tidy default is to **gitignore them and
regenerate on build** rather than commit them: generation is fast and cached, so
there's no reason to carry generated files in your repo or history.

```gitignore
# styletyper output
*.module.*.d.ts
*.module.*.d.ts.map
```

On **Vite**, the plugin already regenerates on `dev` and `build` — gitignoring is
all you need. Without Vite, add a one-shot step before your build:

```jsonc
{ "scripts": { "prebuild": "styletyper src", "build": "tsc" } }
```

(The examples in this repo commit the generated files anyway, only so they're
browsable on GitHub.)

## Performance

Native compilers (Dart Sass binary + Lightning CSS in Rust), a concurrent
pipeline, and a persistent cache. Measured on Apple Silicon against the committed
[benchmark harness](./bench) — hyperfine medians, realistic BEM fixtures; full
tables and methodology in [`bench/README.md`](./bench/README.md).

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

Benchmarked against [typed-scss-modules](https://github.com/skovy/typed-scss-modules),
[happy-css-modules](https://github.com/mizdra/happy-css-modules),
[typed-css-modules](https://github.com/Quramy/typed-css-modules), and
[css-modules-kit](https://github.com/mizdra/css-modules-kit) — styletyper leads
every category (SCSS and CSS, cold and warm).

## Packages

| Package | What it is |
|---|---|
| [`styletyper`](./packages/styletyper) | The engine: programmatic API + the `styletyper` CLI. |
| [`vite-plugin-styletyper`](./packages/vite-plugin-styletyper) | The Vite plugin — a thin wrapper over the engine. The front door for Vite apps. |
| [`next-plugin-styletyper`](./packages/next-plugin-styletyper) | The Next.js plugin — one line in `next.config`, in-process generation (webpack + Turbopack). |
| [`typescript-plugin-styletyper`](./packages/typescript-plugin-styletyper) | Retired (private, unpublished): tsserver follows the maps natively, so its remapping was unnecessary. |

## Examples

- [`examples/vite-app`](./examples/vite-app) — Vite + vanilla TS, one-line plugin setup.
- [`examples/nextjs-app`](./examples/nextjs-app) — Next.js App Router with the one-line `next-plugin-styletyper`.
- [`examples/cli-only`](./examples/cli-only) — the no-Vite path, CLI scripts only.

## Learn more

- [Details & compatibility](./docs/details.md) — how Go to Definition works, the
  full compatibility matrix, and the cache.
- [`styletyper` reference](./packages/styletyper#readme) — CLI flags, the
  programmatic API, `localsConvention`, cross-package `@use`.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

[MIT](./LICENSE) © cryptofelon
