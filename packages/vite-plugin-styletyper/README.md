# vite-plugin-styletyper

Type-safe CSS Modules for Vite, generated automatically as you work. Add the
plugin and every `*.module.{scss,css,sass}` gets a per-class TypeScript
declaration next to it: class names autocomplete, a typo'd or deleted class is a
compile-time error, and **Go to Definition jumps from `styles.button` to the
`.button` rule** — in any tsserver editor, no editor plugin, no config.

- **Zero configuration.** It reads what it needs from your Vite config —
  `loadPaths`, `additionalData`, `localsConvention`. Just add the plugin.
- **Types always match your runtime keys.** Emitted keys mirror your
  `css.modules.localsConvention` exactly; with no Vite config they're the
  original class names — precisely what an unconfigured Vite exports.
- **Every style type, mixed freely.** SCSS, plain CSS, and indented Sass in the
  same app — detected per file, nothing to set.
- **Fastest in its class.** Native Dart Sass + Lightning CSS (Rust). See the
  [benchmarks](https://github.com/cryptofelon/styletyper#performance).

Works with any Vite app — React, Vue, Svelte, Solid, vanilla. Thin wrapper over
the [`styletyper`](https://www.npmjs.com/package/styletyper) engine. Full docs:
[the repo README](https://github.com/cryptofelon/styletyper#readme).

## Install

```sh
npm i -D vite-plugin-styletyper
```

`vite` is a peer dependency (5, 6, 7, or 8) — you already have it in a Vite app.
The `styletyper` engine is pulled in automatically as a dependency of this
plugin, so you don't install it separately. (Vite lives only in this package;
the engine itself has no dependency on it.)

## Usage

```ts
// vite.config.ts
import { defineConfig } from "vite";
import styletyper from "vite-plugin-styletyper";

export default defineConfig({ plugins: [styletyper()] });
```

Run `vite`. Every module under the project root is typed at startup (without
delaying the server), stays in sync on save, and a brand-new stylesheet is
typed the moment the file exists — before anything imports it. Deleting a
stylesheet deletes its generated typings too, so imports of a dead module fail
the typecheck instead of silently passing. `vite build` types everything the
same way, imported or not.

Generation is a pure side effect: the plugin never rewrites your CSS, and a
stylesheet that fails to compile never fails your build — Vite's own CSS
pipeline reports that error properly.

```ts
import styles from "./Button.module.scss";

styles.button; // ✅ autocompletes
styles.buton;  // ❌ compile-time error: did you mean 'button'?
// F12 on styles.button → the `.button { … }` rule
```

Keys are emitted exactly as your app sees them at runtime. An unconfigured Vite
exports the original class names only, so that's the default. Configure
`css.modules.localsConvention: "camelCase"` and the plugin mirrors it —
`&--primary` then types as `styles.buttonPrimary` too. If your config injects
SCSS globals via `css.preprocessorOptions.scss.additionalData` (a string), the
plugin replays it before every `.scss` compile, so modules that lean on
injected variables and mixins type-check.

## Options

`styletyper()` with no arguments is usually all you need — it reads
`css.preprocessorOptions.scss` (`loadPaths`, `additionalData`) and
`css.modules.localsConvention` from your Vite config.

| Option | Default | Meaning |
|---|---|---|
| `enabledMode` | all modes | Vite modes the plugin runs in, matched against the resolved `config.mode` — e.g. `"development"`, `"production"`, `"staging"`, or any custom `--mode`. Unset = always on; `["development"]` skips production builds. |
| `loadPaths` | from Vite config | Extra SCSS load paths for bare `@use "theme/…"`. |
| `localsConvention` | from Vite config (else `asIs`) | Which keys are emitted. `asIs` = original keys only, matching an unconfigured Vite. Vite's function form can't be replayed — the plugin warns and emits `asIs`. |
| `prelude` | from Vite config | SCSS prepended before every `.scss` compile (never `.css`/`.sass`). Defaults to your `additionalData` when it's a string; the function form can't be replayed — the plugin warns, and you set the equivalent SCSS here. |
| `silenceDeprecations` | `[]` | Dart Sass deprecation ids to silence. |

The plugin `name` is `"styletyper"` (stable, so it can be located or pruned in
a derived config). It ships dual ESM + CJS, so a `require()`d config chain
loads it without ceremony.

## Not using Vite?

- **Next.js** → [`next-plugin-styletyper`](https://www.npmjs.com/package/next-plugin-styletyper)
  — the same one-liner, in `next.config`.
- **Anything else** (webpack, esbuild, plain `tsc`) → the
  [`styletyper`](https://www.npmjs.com/package/styletyper) engine's CLI
  (`styletyper src --watch`) and programmatic API.

## License

[MIT](https://github.com/cryptofelon/styletyper/blob/main/packages/vite-plugin-styletyper/LICENSE)
