# styletyper

[![CI](https://github.com/cryptofelon/styletyper/actions/workflows/ci.yml/badge.svg)](https://github.com/cryptofelon/styletyper/actions/workflows/ci.yml)
<!-- Uncomment after the first npm publish (they 404 until then):
[![npm (vite-plugin-styletyper)](https://img.shields.io/npm/v/vite-plugin-styletyper?label=vite-plugin-styletyper)](https://www.npmjs.com/package/vite-plugin-styletyper)
[![npm (styletyper)](https://img.shields.io/npm/v/styletyper?label=styletyper)](https://www.npmjs.com/package/styletyper)
-->

**Type-safe CSS Modules for TypeScript — generated automatically while you
work.** Your class names show up in autocomplete, a typo'd, renamed, or deleted
class is a compile-time error, and **Go to Definition works in any tsserver
editor with zero setup — no editor plugin, no tsconfig edits**: F12 on
`styles.button` lands on the `.button { … }` rule. Broken styles fail the build
— not production.

Covers **SCSS, plain CSS, and indented Sass** (`*.module.{scss,css,sass}`).
Works with **any Vite app** — React, Vue, Svelte, vanilla — via
[`vite-plugin-styletyper`](./packages/vite-plugin-styletyper), and with **any
TypeScript project at all** via the [`styletyper`](./packages/styletyper) CLI's
watch mode: Next.js, webpack, esbuild, plain `tsc`. No framework required, no
manual codegen step, ever.

<!--
  The demos below are self-contained animated SVGs. They can be swapped for
  real screen recordings at any time: GitHub READMEs support drag-and-drop .mp4
  upload in the web editor, which hosts the video and inserts the link for you.
-->
<p align="center">
  <img src="./docs/assets/demo.svg" width="720" alt="Animated demo: typing styles. shows autocomplete of SCSS class names; a typo gets a red squiggle with a TypeScript error; F12 jumps to the .button rule in the .scss file">
</p>

```ts
import styles from "./Button.module.scss";

styles.button;        // ✅ autocompletes — the keys come from your .scss
styles.buttonPrimary; // ✅ `&--primary` works too (camelCase alias)
styles.buton;         // ❌ compile-time error — did you mean 'button'?
// F12 on `styles.button` → Button.module.scss, the `.button { … }` rule
```

## Three things you get

1. **Actually typed.** A named export per class — not a `Record<string, string>`
   that accepts any property name. `styles.buton` is a compile-time error with a
   *"Did you mean 'button'?"*, in the editor and in CI. Rename or delete a class
   and TypeScript lists every usage that just broke.
2. **Fully automatic.** Save — or create — a `.module.scss` while `vite dev` or
   `styletyper --watch` is running and its types are already there. There is no
   codegen command to run, so there are no stale types to debug.
3. **Navigable, with zero editor setup.** F12 on `styles.button` lands on the
   `.button { … }` rule in the stylesheet — natively, in every editor that runs
   tsserver. No editor plugin, no `tsconfig.json` `plugins` entry, no "select
   workspace TypeScript version" ritual. [How?](#how-definition-jumping-works)

Here is the automatic part, end to end — a new stylesheet is created, saved,
and its types just appear:

<p align="center">
  <img src="./docs/assets/autogen-demo.svg" width="720" alt="Animated demo: with a watcher running, saving a new Card.module.scss instantly generates Card.module.scss.d.ts in the file tree, and styles.card autocompletes in Card.tsx — no codegen command was run">
</p>

## If you've tried to type CSS Modules before

| The usual fix | Where it falls down |
|---|---|
| An ambient wildcard — `declare module "*.module.scss"` typed as `Record<string, string>` | **Not typing.** Every property name checks out, so `styles.buton` compiles fine and ships broken. |
| Hand-written `.d.ts` files next to each stylesheet | **Drift.** Correct until the next person edits the SCSS. |
| Typed codegen you run by hand | **Stale.** Real types — until someone forgets the command and the types silently stop matching the stylesheet. |
| A loader- or bundler-specific typing integration | **Locked in.** Works inside one framework's pipeline, with the setup to match. |

styletyper is the remaining square: **actually typed** (a named export per
class), **fully automatic** (regenerated on save while a dev server or watcher
runs), **one line of setup**, and **not tied to a bundler** — the CLI gives
every TypeScript project the same behavior.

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

Run `vite` — typings appear next to each `*.module.{scss,css,sass}` and stay in
sync on save. That's the whole setup: autocomplete, compile-time errors, and
F12 into the stylesheet all work from here. (The plugin pulls in the
[`styletyper`](./packages/styletyper) engine for you.)

## Quick start (no Vite — any TypeScript project)

```sh
npm i -D styletyper
npx styletyper src            # one-shot: types for src/**/*.module.{scss,css,sass}
npx styletyper src --watch    # regenerate on save
```

The CLI never loads Vite — it just writes sibling `.d.ts` files, so it coexists
with whatever builds your app.

## How definition jumping works

Next to each `X.module.scss` the generator writes `X.module.scss.d.ts` and a
declaration source map, `X.module.scss.d.ts.map`, pointing every class
identifier back at its selector — and tsserver follows declaration maps into
*any* file type natively, so F12 needs no plugin at all. The subtle part:
TypeScript silently refuses declaration maps that inline `sourcesContent`, so
the generator deliberately never inlines it. Both behaviors are pinned against
a **real tsserver** in
[`tsserver.integration.test.ts`](./packages/styletyper/test/tsserver.integration.test.ts).

## Compatibility

| | |
|---|---|
| **Stylesheets** | `*.module.scss`, `*.module.css` (incl. native CSS nesting), and `*.module.sass` (indented) — all through the same native pipeline; syntax is picked from the extension. Less is not supported. |
| **Vite** | 5, 6, 7, or 8 (peer of `vite-plugin-styletyper`). Any framework on top — React, Vue, Svelte, Solid, vanilla — the plugin only reacts to module stylesheets and never rewrites your CSS. |
| **No Vite** | The `styletyper` CLI (`styletyper`, `styletyper --watch`) works in any TypeScript project — Next.js, webpack, esbuild, Rollup, plain `tsc` — because it only writes sibling `.d.ts` files; nothing hooks the bundler. |
| **TypeScript** | Any modern TypeScript: the generated `.d.ts` are plain declaration files resolved with zero config, and Go-to-Definition uses tsserver's built-in declaration-map support. |
| **Node** | ≥ 20. CI smoke-tests the packed tarball on Node 20 and runs the full toolchain on 22/24. |
| **Package manager** | npm, pnpm, yarn, or bun — nothing package-manager-specific. |
| **OS** | macOS, Linux, and Windows — `sass-embedded` and `lightningcss` both ship prebuilt binaries for all three. One caveat: `--watch` on Linux needs kernel ≥ 5.14 for recursive file watching; one-shot runs are unaffected. |
| **SCSS & CSS Modules** | Dart Sass via `sass-embedded`: modern `@use`, `loadPaths`, `pkg:` URLs, and cross-package npm imports. Class extraction via Lightning CSS, with css-loader-compatible `localsConvention` — including the default camelCase aliasing of kebab-case classes. |
| **Editors** | Anywhere tsserver runs (VS Code, Cursor, Neovim, …) — with no editor configuration at all. |
| **Monorepos** | Run the CLI per package; the Vite plugin anchors each file at its nearest `package.json` and never walks past the workspace root. |

## Performance

Native compilers and a concurrent pipeline, measured against the committed
[benchmark harness](./bench) (hyperfine medians, realistic BEM fixtures — full
tables, methodology, and fairness footnotes in [`bench/README.md`](./bench/README.md)):

- **Cold, 200 files × 20 classes (SCSS):** 336 ms — the JS-Sass alternatives
  measured 1,156–1,321 ms on the same fixtures.
- **Cold, 1,000 files:** 1,019 ms vs 4,713–5,766 ms.
- **Watch mode, save → types on disk:** 71 ms median (≈50 ms of that is a
  deliberate debounce for editor save bursts).

One honest loss: happy-css-modules' content cache makes its *no-change* rerun
faster than our full recompile (269 ms vs 890 ms at 1,000 files) — a
content-hash cache is on the [roadmap](#roadmap) for exactly that case.

## How it works

`X.module.scss` is compiled by Dart Sass (`sass-embedded`, a native binary),
the resulting CSS-module classes are extracted by Lightning CSS (Rust), and two
files are written next to the stylesheet: `X.module.scss.d.ts` — a named export
per class — and `X.module.scss.d.ts.map`, a declaration source map pointing
each class back at its selector. TypeScript picks the `.d.ts` up through its
normal resolution; tsserver follows the `.d.ts.map` when you hit F12.

```
X.module.scss ──(styletyper: sass-embedded → Lightning CSS)──► X.module.scss.d.ts
                                                               X.module.scss.d.ts.map
                                                                        │
   editor F12 on styles.foo ◄───(tsserver's native declaration maps)───┘
```

The `.d.ts` + `.d.ts.map` pair is a stable file contract, pinned by
[`map-contract.test.ts`](./packages/styletyper/test/map-contract.test.ts).

## Prior art & alternatives

styletyper stands on a decade of prior work — credit where due, and honest
pointers if another tool fits you better:

| | Go to Def | Rename / find-refs | SCSS | Sass (indented) | Plain CSS | Less | Vite plugin | camelCase keys |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| [typed-css-modules](https://github.com/Quramy/typed-css-modules) | 🛑 | 🛑 | 🛑 | 🛑 | ✅ | 🛑 | 🛑 | ✅ |
| [typed-scss-modules](https://github.com/skovy/typed-scss-modules) | 🛑 | 🛑 | ✅ | 🛑 | 🛑 | 🛑 | 🛑 | ✅ |
| [happy-css-modules](https://github.com/mizdra/happy-css-modules) | ✅ | 🛑 | ✅ | 🛑 | ✅ | ✅ | 🛑 | ✅ |
| [css-modules-kit](https://github.com/mizdra/css-modules-kit) | ✅ | ✅ | 🛑 | 🛑 | ✅ | 🛑 | 🛑 | 🛑 |
| **styletyper** | ✅ | 🛑 ([roadmap](#roadmap)) | ✅ | ✅ | ✅ | 🛑 | ✅ | ✅ |

- [`typed-css-modules`](https://github.com/Quramy/typed-css-modules) started
  this whole category; [`typed-scss-modules`](https://github.com/skovy/typed-scss-modules)
  brought it to SCSS.
- [`happy-css-modules`](https://github.com/mizdra/happy-css-modules) proved the
  native declaration-map path that styletyper uses for zero-setup Go to
  Definition. It also covers Less; note its README recommends migrating to its
  successor.
- [`css-modules-kit`](https://github.com/mizdra/css-modules-kit) — that
  successor — offers the richest editor features today (rename,
  find-all-references, hover) via a TypeScript language-service plugin. If
  you're on plain CSS Modules and want those now, use it; it deliberately does
  not support Sass and has no case conversion or Vite plugin.

## Roadmap

Directions we're exploring — no dates, and nothing here will add weight or
runtime cost to the generator:

- **Content-hash cache for no-op reruns** (decided) — skip recompiling modules
  whose content and dependency closure haven't changed; closes the one
  [benchmark](./bench) column we lose today.
- **Unused-class check** — the generator already knows every class and its
  exact position, so a `--check-unused`-style report is a natural extension.
- **CSS-direct fast path** — plain `.module.css` files could skip the Sass
  compile entirely and feed Lightning CSS directly.
- **An optional editor suite** — rename, find-all-references, and unused-class
  diagnostics as a *separate, opt-in* package. The core generator stays
  feather-light either way.

## What's in this repo

| Package | What it is |
|---|---|
| [`styletyper`](./packages/styletyper) | The engine: programmatic API + the `styletyper` CLI. Emits the typed `.d.ts` and its `.d.ts.map`. Everything else builds on this. |
| [`vite-plugin-styletyper`](./packages/vite-plugin-styletyper) | The Vite plugin — the front door for Vite apps. Thin wrapper over `styletyper`; regenerates a file's types on save (dev) and emits all of them on build (CI). |
| [`typescript-plugin-styletyper`](./packages/typescript-plugin-styletyper) | Retired before release (private, unpublished): tsserver follows the generated maps natively, so its remapping is unnecessary. The name is reserved for the roadmap's optional editor suite. |

## Examples

- [`examples/vite-app`](./examples/vite-app) — Vite + vanilla TS, one-line
  plugin setup, committed generated typings.
- [`examples/cli-only`](./examples/cli-only) — the zero-Vite path: CLI scripts
  only.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

[MIT](./LICENSE) © cryptofelon
