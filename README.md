# styletyper

[![CI](https://github.com/cryptofelon/styletyper/actions/workflows/ci.yml/badge.svg)](https://github.com/cryptofelon/styletyper/actions/workflows/ci.yml)
<!-- Uncomment after the first npm publish (they 404 until then):
[![npm (vite-plugin-styletyper)](https://img.shields.io/npm/v/vite-plugin-styletyper?label=vite-plugin-styletyper)](https://www.npmjs.com/package/vite-plugin-styletyper)
[![npm (styletyper)](https://img.shields.io/npm/v/styletyper?label=styletyper)](https://www.npmjs.com/package/styletyper)
-->

Type-safe CSS Modules for TypeScript, generated automatically as you work.
Class names autocomplete, a typo'd or deleted class is a compile-time error,
and **Go to Definition jumps straight from `styles.button` to the `.button`
rule** — in any tsserver editor, with no editor plugin and no config.

Mix `.scss`, `.css`, and `.sass` freely in one codebase and never think about
it: the syntax is detected per file, there is **nothing to configure**, and it
runs on a native toolchain that's **measurably faster than every other tool in
its class**.

## Three ways to use it

- **Vite plugin** — [`vite-plugin-styletyper`](./packages/vite-plugin-styletyper).
  Zero config; regenerates types on save and on build. Most people want this.
- **CLI** — the `styletyper` command (one-shot or `--watch`), for any project:
  Next.js, webpack, esbuild, plain `tsc`.
- **Programmatic API** — call the generator directly from your own scripts.

The CLI and API live in the [`styletyper`](./packages/styletyper) package; the
Vite plugin wraps it.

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

Run `vite`. Types appear next to each stylesheet and stay in sync on save —
that's the whole setup.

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
- **No codegen step.** Save or create a stylesheet while `vite dev` or
  `styletyper --watch` runs and its types are already there. No command to
  forget, no stale output.
- **Go to Definition, zero setup.** F12 lands on the selector in the stylesheet,
  natively — tsserver follows the generated declaration maps on its own.
  [How that works.](#how-go-to-definition-works)
- **Every style type, mixed freely.** SCSS, plain CSS, and indented Sass side by
  side in the same project. Detected per file — no configuration, ever.
- **Fastest in its class.** Native Dart Sass + Lightning CSS (Rust) — multiples
  faster than the JS-Sass typegen tools at generating types
  ([benchmarks](#performance)).

Here it is end to end — a new stylesheet is saved and its types just appear:

<p align="center">
  <img src="./docs/assets/autogen-demo.svg" width="720" alt="Animated demo: with a watcher running, saving a new Card.module.scss instantly generates Card.module.scss.d.ts, and styles.card autocompletes in Card.tsx — no codegen command was run">
</p>

## Quick start (no Vite)

For any TypeScript project — the CLI only writes sibling `.d.ts` files, so it
coexists with whatever builds your app:

```sh
npm i -D styletyper
npx styletyper src            # one-shot: types for src/**/*.module.{scss,css,sass}
npx styletyper src --watch    # regenerate on save
```

## Why not the usual approaches

| Approach | Problem |
|---|---|
| Ambient wildcard — `declare module "*.module.scss"` as `Record<string, string>` | Not typed. `styles.buton` compiles and ships broken. |
| Hand-written `.d.ts` per stylesheet | Drifts the moment someone edits the SCSS. |
| Codegen you run by hand | Goes stale when someone forgets to run it. |
| Loader- or bundler-specific typing | Locked to one pipeline. |

styletyper is real types, regenerated automatically, one line of setup, and not
tied to a bundler.

## How Go to Definition works

Next to each `X.module.scss`, styletyper writes `X.module.scss.d.ts` plus a
declaration source map (`X.module.scss.d.ts.map`) pointing every class back at
its selector. tsserver follows declaration maps into any file type natively, so
F12 needs no plugin. (One catch it handles for you: TypeScript refuses maps that
inline `sourcesContent`, so styletyper never inlines it.) Both behaviors are
pinned against a real tsserver in
[`tsserver.integration.test.ts`](./packages/styletyper/test/tsserver.integration.test.ts).

## Compatibility

| | |
|---|---|
| **Stylesheets** | `*.module.scss`, `*.module.css` (incl. native nesting), `*.module.sass` (indented). Same pipeline for all three; syntax from the extension. No Less. |
| **Vite** | 5, 6, 7, or 8 (peer of `vite-plugin-styletyper`). Any framework on top — React, Vue, Svelte, Solid, vanilla. |
| **No Vite** | The `styletyper` CLI works anywhere — Next.js, webpack, esbuild, Rollup, plain `tsc`. |
| **TypeScript** | Any modern version; generated `.d.ts` resolve with zero config, and Go to Definition uses built-in declaration-map support. |
| **Node** | ≥ 20. CI smoke-tests the tarball on Node 20 and runs the full toolchain on 22/24. |
| **OS** | macOS, Linux, Windows — `sass-embedded` and `lightningcss` ship prebuilt binaries for all three. `--watch` on Linux needs kernel ≥ 5.14; one-shot runs don't. |
| **SCSS features** | Dart Sass via `sass-embedded`: `@use`, `loadPaths`, `pkg:` URLs, cross-package npm imports. css-loader-compatible `localsConvention` (camelCase by default). |
| **Monorepos** | Each file anchors at its nearest `package.json`; the walk never escapes the workspace root. |

## Performance

Native compilers (Dart Sass binary + Lightning CSS in Rust) and a concurrent
pipeline. Measured against the committed [benchmark harness](./bench) (hyperfine
medians, BEM fixtures — full tables and methodology in
[`bench/README.md`](./bench/README.md)):

- **Cold, 200 files × 20 classes:** 336 ms, vs 1,156–1,321 ms for JS-Sass tools.
- **Cold, 1,000 files:** 1,019 ms, vs 4,713–5,766 ms.
- **Watch, save → types on disk:** 71 ms median (≈50 ms of it a deliberate
  save-burst debounce).

One honest loss: happy-css-modules' content cache beats our full recompile on an
unchanged rerun (269 ms vs 890 ms at 1,000 files). A content-hash cache is on
the [roadmap](#roadmap) for exactly that.

## How it works

```
X.module.scss ──(styletyper: sass-embedded → Lightning CSS)──► X.module.scss.d.ts
                                                               X.module.scss.d.ts.map
                                                                        │
   editor F12 on styles.foo ◄───(tsserver's native declaration maps)───┘
```

Dart Sass compiles the stylesheet, Lightning CSS extracts the CSS-module class
names, and styletyper writes the `.d.ts` (a named export per class) and its
`.d.ts.map`. The file-pair contract is pinned by
[`map-contract.test.ts`](./packages/styletyper/test/map-contract.test.ts).

## Alternatives

Credit where due — and an honest pointer if another tool fits you better:

| | Go to Def | Rename / refs | SCSS | Sass (indented) | CSS | Less | Vite plugin | camelCase |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| [typed-css-modules](https://github.com/Quramy/typed-css-modules) | 🛑 | 🛑 | 🛑 | 🛑 | ✅ | 🛑 | 🛑 | ✅ |
| [typed-scss-modules](https://github.com/skovy/typed-scss-modules) | 🛑 | 🛑 | ✅ | 🛑 | 🛑 | 🛑 | 🛑 | ✅ |
| [happy-css-modules](https://github.com/mizdra/happy-css-modules) | ✅ | 🛑 | ✅ | 🛑 | ✅ | ✅ | 🛑 | ✅ |
| [css-modules-kit](https://github.com/mizdra/css-modules-kit) | ✅ | ✅ | 🛑 | 🛑 | ✅ | 🛑 | 🛑 | 🛑 |
| **styletyper** | ✅ | 🛑 ([roadmap](#roadmap)) | ✅ | ✅ | ✅ | 🛑 | ✅ | ✅ |

styletyper builds on the native declaration-map approach that
[happy-css-modules](https://github.com/mizdra/happy-css-modules) proved. If you
want rename and find-all-references on plain CSS Modules today,
[css-modules-kit](https://github.com/mizdra/css-modules-kit) has the richest
editor features — it just doesn't do Sass or a Vite plugin.

## Roadmap

No dates, and nothing here adds runtime cost to the generator:

- **Content-hash cache** for no-op reruns — closes the one benchmark column we lose.
- **Unused-class check** — the generator already knows every class and position.
- **CSS-direct fast path** — plain `.module.css` could skip the Sass compile.
- **Optional editor suite** — rename, find-refs, unused-class diagnostics as a
  separate opt-in package.

## Packages

| Package | What it is |
|---|---|
| [`styletyper`](./packages/styletyper) | The engine: programmatic API + `styletyper` CLI. |
| [`vite-plugin-styletyper`](./packages/vite-plugin-styletyper) | The Vite plugin — a thin wrapper over the engine. The front door for Vite apps. |
| [`typescript-plugin-styletyper`](./packages/typescript-plugin-styletyper) | Retired (private, unpublished): tsserver follows the maps natively, so its remapping was unnecessary. Name reserved for the roadmap's editor suite. |

## Examples

- [`examples/vite-app`](./examples/vite-app) — Vite + vanilla TS, one-line plugin setup.
- [`examples/cli-only`](./examples/cli-only) — the no-Vite path, CLI scripts only.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

[MIT](./LICENSE) © cryptofelon
