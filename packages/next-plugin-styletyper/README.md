# next-plugin-styletyper

Type-safe CSS Modules for Next.js, generated automatically as you work. Add one
line to `next.config` and every `*.module.{scss,css}` gets a per-class TypeScript
declaration next to it: class names autocomplete, a typo'd or deleted class is a
compile-time error, and **Go to Definition jumps from `styles.button` to the
`.button` rule** — in any tsserver editor, no editor plugin, no config.

- **In-process, no CLI.** It runs the [`styletyper`](https://www.npmjs.com/package/styletyper)
  engine from your config — generation on `next build`, live on save in
  `next dev`. No second process, no `concurrently`, no `predev`/`prebuild`.
- **webpack *and* Turbopack.** It hooks Next's awaited async config, not the
  bundler, so it works under both (a webpack plugin would be ignored by
  Turbopack).
- **Next-sound types by default.** Defaults `localsConvention` to `"asIs"`, so the
  generated keys match Next's CSS Modules exactly (Next doesn't camelCase class
  names).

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

```js
// next.config.mjs
import withStyletyper from "next-plugin-styletyper";

/** @type {import('next').NextConfig} */
const nextConfig = {
  /* your Next config */
};

export default withStyletyper(nextConfig);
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
| `src` | `"app"` | Directory to scan for `*.module.{scss,css,sass}`. Use `"src"` for `src/`-based projects. |
| `localsConvention` | `"asIs"` | Which keys are emitted. `asIs` matches Next's runtime (original names, no camelCase). |
| `loadPaths` | `[]` | Extra SCSS load paths for bare `@use "theme/…"`. |
| `silenceDeprecations` | `[]` | Dart Sass deprecation ids to silence. |

`nextConfig` may be an object or Next's `(phase, { defaultConfig }) => config`
function — both are passed through unchanged.

## Notes

- **`asIs` is deliberate.** Next's CSS Modules export original class names, not
  camelCased ones. With the default `asIs`, `styles["button--primary"]` is typed
  and real; there's no `styles.buttonPrimary` alias that would typecheck but be
  `undefined` at runtime. (The Vite plugin defaults to `camelCase`, matching
  Vite.)
- **Dev watch** uses `fs.watch(recursive)` — macOS and Windows always, Linux on
  kernel ≥ 5.14.
- See the runnable [`examples/nextjs-app`](https://github.com/cryptofelon/styletyper/tree/main/examples/nextjs-app).

## Not using Next?

The [`styletyper`](https://www.npmjs.com/package/styletyper) engine also ships a
CLI and a programmatic API, and [`vite-plugin-styletyper`](https://www.npmjs.com/package/vite-plugin-styletyper)
covers Vite.

## License

[MIT](./LICENSE)
