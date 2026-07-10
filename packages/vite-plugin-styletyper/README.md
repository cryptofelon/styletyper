# vite-plugin-styletyper

**Type-safe CSS Modules for Vite — generated automatically while you work.**
Drop the plugin into `vite.config.ts` and every `*.module.{scss,css,sass}` gets
a per-class TypeScript declaration next to it: class names autocomplete, a
typo'd, renamed, or deleted class is a compile-time error, and **Go to
Definition works in any tsserver editor with zero setup** (F12 on
`styles.button` lands on the `.button { … }` rule — no editor plugin, no
tsconfig edits).

Works with **any Vite app** — React, Vue, Svelte, Solid, vanilla — and covers
**SCSS, plain CSS, and indented Sass**. It's a thin wrapper over the
[`styletyper`](https://www.npmjs.com/package/styletyper) engine
(`sass-embedded` + Lightning CSS); full docs, comparison table, and the
compatibility matrix live in
[the repo README](https://github.com/cryptofelon/styletyper#readme).

<!-- Restore when the GitHub repo goes public (raw URLs 404 on a private repo):
<p align="center">
  <img src="https://raw.githubusercontent.com/cryptofelon/styletyper/main/docs/assets/demo.svg" width="720" alt="Animated demo: autocomplete of SCSS class names; a typo gets a red squiggle with a TypeScript error; F12 jumps to the .button rule in the .scss file">
</p>
-->

## Install

```sh
npm i -D vite-plugin-styletyper        # pnpm add -D / yarn add -D
```

`vite` is a peer dependency (5, 6, 7, or 8). The `styletyper` engine is pulled
in for you.

## Usage

```ts
// vite.config.ts
import { defineConfig } from "vite";
import styletyper from "vite-plugin-styletyper";

export default defineConfig({
  plugins: [styletyper()],
});
```

Run `vite` — typings appear next to each `*.module.{scss,css,sass}` and stay in
sync on save. It regenerates one file's types on save (`vite dev`, HMR) and all
of them on `vite build`. Generation is a pure side effect — the plugin never
rewrites the CSS, so Vite's own CSS pipeline is untouched.

```ts
import styles from "./Button.module.scss";

styles.button;        // ✅ autocompletes — the keys come from your .scss
styles.buttonPrimary; // ✅ `&--primary` works too (camelCase alias)
styles.buton;         // ❌ compile-time error — did you mean 'button'?
// F12 on `styles.button` → Button.module.scss, the `.button { … }` rule
```

## Options

By default the plugin reads everything it needs from your existing Vite config
(`css.preprocessorOptions.scss.loadPaths`, `css.modules.localsConvention`), so
`styletyper()` with no arguments is usually all you need.

| Option | Default | Meaning |
|---|---|---|
| `enabledMode` | `["development", "production"]` | Which Vite modes the plugin runs in. Example: `["development"]` to skip generation on CI builds. |
| `loadPaths` | `config.css.preprocessorOptions.scss.loadPaths` | Extra SCSS load paths for bare `@use "theme/…"` imports. Example: `["src/styles"]`. |
| `localsConvention` | `config.css.modules.localsConvention` (else `camelCase`) | Which keys are emitted. Example: `"camelCaseOnly"`. Vite's function form can't be modelled; the plugin warns and falls back to `camelCase`. |
| `silenceDeprecations` | `[]` | Dart Sass deprecation ids to silence. Example: `["import", "global-builtin"]`. |

The plugin `name` is `"styletyper"` (stable, so it can be located or pruned in a
derived Vite config).

## Not using Vite?

The [`styletyper`](https://www.npmjs.com/package/styletyper) package ships a CLI
(`styletyper src --watch`) and a programmatic API that give any TypeScript
project — Next.js, webpack, esbuild, plain `tsc` — the same behavior without a
bundler integration.

## License

[MIT](./LICENSE)
