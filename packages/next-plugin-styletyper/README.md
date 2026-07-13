# next-plugin-styletyper

Type-safe CSS Modules for Next.js, generated automatically as you work. Add one
line to `next.config` and every `*.module.{scss,css,sass}` gets a per-class
TypeScript declaration next to it: class names autocomplete, a typo'd or deleted
class is a compile-time error, and **Go to Definition jumps from `styles.button`
to the `.button` rule** — in any tsserver editor, no editor plugin, no config.

- **In-process, no CLI.** It runs the [`styletyper`](https://www.npmjs.com/package/styletyper)
  engine from your config — generation on `next build`, live on save in
  `next dev`. No second process, no `concurrently`, no `predev`/`prebuild`.
- **webpack *and* Turbopack.** It hooks Next's awaited async config, not the
  bundler, so it works under both (a webpack plugin would be ignored by
  Turbopack).
- **Next-sound types by default.** Defaults `localsConvention` to `"asIs"`, so the
  generated keys match Next's CSS Modules exactly (Next doesn't camelCase class
  names).
- **Stays in sync, both directions.** Editing a shared partial (`_vars.scss`,
  any non-module stylesheet) regenerates the modules that use it; deleting a
  stylesheet removes its `.d.ts`, so imports of dead styles fail the typecheck
  instead of passing against stale types.

Thin wrapper over the [`styletyper`](https://www.npmjs.com/package/styletyper)
engine. Full docs: [the repo README](https://github.com/cryptofelon/styletyper#readme).

## Install

```sh
npm i -D next-plugin-styletyper
```

`next` is a peer dependency (≥14) — you already have it. The `styletyper` engine
and Next's `sass` requirement come along as usual (`npm i -D sass` if you use
`.scss`).

## Usage

ESM config:

```js
// next.config.mjs
import withStyletyper from "next-plugin-styletyper";

/** @type {import('next').NextConfig} */
const nextConfig = {
  /* your Next config */
};

export default withStyletyper(nextConfig);
```

CommonJS config works too — the package ships both ESM and CJS builds:

```js
// next.config.js
const { withStyletyper } = require("next-plugin-styletyper");

/** @type {import('next').NextConfig} */
const nextConfig = {
  /* your Next config */
};

module.exports = withStyletyper(nextConfig);
```

Run `next dev` or `next build`. Types appear next to each stylesheet and stay in
sync on save; a build emits them all before Next compiles and typechecks (the
config is awaited, so the types are always in place first).

```tsx
import styles from "./Button.module.scss";

styles.button;              // ✅ autocompletes
styles["button--primary"];  // ✅ `&--primary` (Next doesn't camelCase — use the original key)
styles.buton;               // ❌ compile-time error: did you mean 'button'?
// F12 on styles.button → the `.button { … }` rule
```

## Options

`withStyletyper(nextConfig)` with no options is usually all you need.

| Option | Default | Meaning |
|---|---|---|
| `src` | auto-detect | Directory to scan for `*.module.{scss,css,sass}`. Defaults to the first of `app/`, `src/`, `pages/` that exists — App Router, `src/` layouts (incl. `src/app`), and Pages Router all work with no config. If the directory is missing, the plugin warns and skips; it never breaks `next dev`. |
| `localsConvention` | `"asIs"` | Which keys are emitted. `asIs` matches Next's runtime (original names, no camelCase). |
| `loadPaths` | `[]` | Extra SCSS load paths for bare `@use "theme/…"`. |
| `silenceDeprecations` | `[]` | Dart Sass deprecation ids to silence. |

`nextConfig` may be an object or Next's `(phase, { defaultConfig }) => config`
function — both are passed through unchanged.

## Notes

- **`asIs` is deliberate.** Next's CSS Modules export original class names, not
  camelCased ones. With the default `asIs`, `styles["button--primary"]` is typed
  and real; there's no `styles.buttonPrimary` alias that would typecheck but be
  `undefined` at runtime. (The Vite plugin defaults to `asIs` too — it emits
  aliases only when your Vite config sets a `localsConvention`.)
- **Partial edits propagate.** In `next dev`, saving a non-module stylesheet
  (`_mixins.scss`, a theme file) rechecks every module; the content cache skips
  the unaffected ones, so it stays fast.
- **Deletions clean up after themselves.** Removing a stylesheet removes its
  `.d.ts` and `.d.ts.map` — live in dev, and orphaned typings are swept on every
  startup.
- **One generator per dev server.** Next evaluates the config in more than one
  process; the plugin makes sure exactly one of them generates and watches.
- **Dev watch** uses `fs.watch(recursive)` — macOS and Windows always, Linux on
  kernel ≥ 5.14.
- See the runnable [`examples/nextjs-app`](https://github.com/cryptofelon/styletyper/tree/main/examples/nextjs-app).

## Not using Next?

The [`styletyper`](https://www.npmjs.com/package/styletyper) engine also ships a
CLI and a programmatic API, and [`vite-plugin-styletyper`](https://www.npmjs.com/package/vite-plugin-styletyper)
covers Vite.

## License

[MIT](https://github.com/cryptofelon/styletyper/blob/main/packages/next-plugin-styletyper/LICENSE)
