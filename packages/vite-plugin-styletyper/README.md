# vite-plugin-styletyper

Type-safe CSS Modules for Vite, generated automatically as you work. Add the
plugin and every `*.module.{scss,css,sass}` gets a per-class TypeScript
declaration next to it: class names autocomplete, a typo'd or deleted class is a
compile-time error, and **Go to Definition jumps from `styles.button` to the
`.button` rule** — in any tsserver editor, no editor plugin, no config.

- **Zero configuration.** It reads what it needs from your Vite config. Just add
  the plugin.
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

Run `vite`. Types appear next to each stylesheet and stay in sync on save
(HMR); a build emits them all. Generation is a pure side effect — the plugin
never rewrites your CSS.

```ts
import styles from "./Button.module.scss";

styles.button;        // ✅ autocompletes
styles.buttonPrimary; // ✅ `&--primary` too (camelCase alias)
styles.buton;         // ❌ compile-time error: did you mean 'button'?
// F12 on styles.button → the `.button { … }` rule
```

## Options

`styletyper()` with no arguments is usually all you need — it reads
`css.preprocessorOptions.scss.loadPaths` and `css.modules.localsConvention` from
your Vite config.

| Option | Default | Meaning |
|---|---|---|
| `enabledMode` | `["development", "production"]` | Which Vite modes it runs in. `["development"]` skips CI builds. |
| `loadPaths` | from Vite config | Extra SCSS load paths for bare `@use "theme/…"`. |
| `localsConvention` | from Vite config (else `camelCase`) | Which keys are emitted. Vite's function form isn't supported — the plugin warns and falls back to `camelCase`. |
| `silenceDeprecations` | `[]` | Dart Sass deprecation ids to silence. |

The plugin `name` is `"styletyper"` (stable, so it can be located or pruned in a
derived config).

## Not using Vite?

- **Next.js** → [`next-plugin-styletyper`](https://www.npmjs.com/package/next-plugin-styletyper)
  — the same one-liner, in `next.config`.
- **Anything else** (webpack, esbuild, plain `tsc`) → the
  [`styletyper`](https://www.npmjs.com/package/styletyper) engine's CLI
  (`styletyper src --watch`) and programmatic API.

## License

[MIT](./LICENSE)
