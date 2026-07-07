# scss-dts

[![CI](https://github.com/AnterraGG/scss-dts/actions/workflows/ci.yml/badge.svg)](https://github.com/AnterraGG/scss-dts/actions/workflows/ci.yml)
<!-- Uncomment after the first npm publish (they 404 until then):
[![npm](https://img.shields.io/npm/v/%40anterra%2Fscss-dts?label=%40anterra%2Fscss-dts)](https://www.npmjs.com/package/@anterra/scss-dts)
[![npm](https://img.shields.io/npm/v/%40anterra%2Ftypescript-plugin-scss-dts?label=%40anterra%2Ftypescript-plugin-scss-dts)](https://www.npmjs.com/package/@anterra/typescript-plugin-scss-dts)
-->

**Type-safe SCSS modules for TypeScript — generated automatically while you
work.** Your `.scss` class names show up in autocomplete, a typo'd, renamed, or
deleted class is a compile-time error, and Go-to-Definition jumps from
`styles.button` straight into the `.scss` rule. Broken styles fail the build —
not production.

Works with **any Vite app** — React, Vue, Svelte, vanilla — via the Vite
plugin, and with **any TypeScript project at all** via the CLI's watch mode:
Next.js, webpack, esbuild, plain `tsc`. No framework required, no manual
codegen step, ever.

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
   `scss-dts --watch` is running and its types are already there. There is no
   codegen command to run, so there are no stale types to debug.
3. **Navigable.** F12 on `styles.button` lands on the `.button { … }` rule in
   the `.scss` file. That's the editor companion,
   [`@anterra/typescript-plugin-scss-dts`](./packages/typescript-plugin-scss-dts) —
   optional, editor-only, one `tsconfig.json` entry.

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

scss-dts is the remaining square: **actually typed** (a named export per
class), **fully automatic** (regenerated on save while a dev server or watcher
runs), **one line of setup**, and **not tied to a bundler** — the CLI gives
every TypeScript project the same behavior.

## Quick start (Vite)

```sh
npm i -D @anterra/scss-dts
```

```ts
// vite.config.ts
import { scssDts } from "@anterra/scss-dts/vite";
import { defineConfig } from "vite";

export default defineConfig({ plugins: [scssDts()] });
```

Run `vite` — typings appear next to each `*.module.scss` and stay in sync on
save.

**Want F12 to land in the `.scss`?** Add the editor companion:

```sh
npm i -D @anterra/typescript-plugin-scss-dts
```

```jsonc
// tsconfig.json
{
  "compilerOptions": {
    "plugins": [{ "name": "@anterra/typescript-plugin-scss-dts" }]
  }
}
```

Then set your editor to the workspace TypeScript version (VS Code: "TypeScript:
Select TypeScript Version" → "Use Workspace Version") so the tsserver plugin
loads.

## Quick start (no Vite — any TypeScript project)

```sh
npm i -D @anterra/scss-dts
npx scss-dts src            # one-shot: types for src/**/*.module.scss
npx scss-dts src --watch    # regenerate on save
```

The CLI never loads Vite — it just writes sibling `.d.ts` files, so it coexists
with whatever builds your app.

## Compatibility

| | |
|---|---|
| **Vite** | 5, 6, 7, or 8 (optional peer). Any framework on top — React, Vue, Svelte, Solid, vanilla — the plugin only reacts to `.module.scss` files and never rewrites your CSS. |
| **No Vite** | The CLI (`scss-dts`, `scss-dts --watch`) works in any TypeScript project — Next.js, webpack, esbuild, Rollup, plain `tsc` — because it only writes sibling `.d.ts` files; nothing hooks the bundler. |
| **TypeScript** | ≥ 5 for the editor plugin. The generated `.d.ts` are plain declaration files that any modern TypeScript resolves with zero config. |
| **Node** | ≥ 20. CI smoke-tests the packed tarballs on Node 20 and runs the full toolchain on 22/24. |
| **Package manager** | npm, pnpm, yarn, or bun — nothing package-manager-specific. |
| **OS** | macOS, Linux, and Windows — `sass-embedded` and `lightningcss` both ship prebuilt binaries for all three. One caveat: `--watch` on Linux needs kernel ≥ 5.14 for recursive file watching; one-shot runs are unaffected. |
| **SCSS & CSS Modules** | Dart Sass via `sass-embedded`: modern `@use`, `loadPaths`, `pkg:` URLs, and cross-package npm imports. Class extraction via Lightning CSS, with css-loader-compatible `localsConvention` — including the default camelCase aliasing of kebab-case classes. |
| **Editors** | Anywhere tsserver runs (VS Code, Cursor, Neovim, …). VS Code needs "TypeScript: Use Workspace Version". |
| **Monorepos** | Run the CLI per package; the Vite plugin anchors each file at its nearest `package.json` and never walks past the workspace root. |

## How it works

`X.module.scss` is compiled by Dart Sass (`sass-embedded`, a native binary),
the resulting CSS-module classes are extracted by Lightning CSS (Rust), and two
files are written next to the stylesheet: `X.module.scss.d.ts` — a named export
per class — and `X.module.scss.d.ts.map`, a declaration source map pointing
each class back at its selector. TypeScript picks the `.d.ts` up through its
normal resolution; the editor plugin follows the `.d.ts.map` when you hit F12.

```
X.module.scss ──(scss-dts: sass-embedded → Lightning CSS)──► X.module.scss.d.ts
                                                             X.module.scss.d.ts.map
                                                                      │
   editor F12 on styles.foo ◄──(typescript-plugin-scss-dts)──────────┘
```

The generator and the editor plugin never import each other — they meet only at
those generated files, and that file contract is pinned by an integration test.
Full details live in the
[plugin's README](./packages/typescript-plugin-scss-dts/README.md#the-file-contract).

## What's in this repo

| Package | What it is | You need it when |
|---|---|---|
| [`@anterra/scss-dts`](./packages/scss-dts) | The product: programmatic API + `scss-dts` CLI + Vite plugin (`@anterra/scss-dts/vite`). Emits the typed `.d.ts` and its `.d.ts.map`. | Always — this produces the typings. |
| [`@anterra/typescript-plugin-scss-dts`](./packages/typescript-plugin-scss-dts) | The editor companion: a tsserver plugin that makes Go-to-Definition follow the `.d.ts.map` into the `.scss`. | Optional, editor-only — types, autocomplete, and CI work without it. |

## Examples

- [`examples/vite-app`](./examples/vite-app) — Vite + vanilla TS, plugin +
  tsserver plugin, committed generated typings.
- [`examples/cli-only`](./examples/cli-only) — the zero-Vite path: CLI scripts +
  tsserver plugin only.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

[MIT](./LICENSE) © Anterra
