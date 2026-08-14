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

**Typed CSS Modules with native Go to Definition.** styletyper writes a precise
`.d.ts` and declaration map beside each `*.module.{scss,css,sass}` file.
Autocomplete, missing-class errors, and F12 navigation work in any tsserver
editor without an editor plugin.

<p align="center">
  <img src="./docs/assets/demo.svg" width="720" alt="SCSS class autocomplete, a TypeScript error for a typo, Go to Definition into the stylesheet, and automatic declaration generation on save">
</p>

```ts
import styles from "./Button.module.scss";

styles.button;  // typed
styles.primary; // typed
styles.buton;   // TypeScript error
// F12 on styles.button opens the .button selector.
```

## Choose one integration

| Project | Install | Configure |
|---|---|---|
| Vite | `pnpm add -D vite-plugin-styletyper` | Add `styletyper()` to `vite.config.ts`. Do not install `styletyper` separately. |
| Next.js | `pnpm add -D next-plugin-styletyper` | Wrap `next.config` with `withStyletyper`. |
| Other tools / plain TypeScript | `pnpm add -D styletyper` | Run the CLI or use the programmatic API. |

### Vite

```ts
// vite.config.ts
import { defineConfig } from "vite";
import styletyper from "vite-plugin-styletyper";

export default defineConfig({ plugins: [styletyper()] });
```

The plugin reads Vite's `loadPaths`, string `additionalData`, and
`css.modules.localsConvention`. Dev generation stays live on add, edit, and
delete. A production build fails if any module cannot produce both generated
files, including modules outside Vite's import graph.

### Next.js

```js
// next.config.mjs
import withStyletyper from "next-plugin-styletyper";

export default withStyletyper({ /* your Next config */ });
```

### CLI

```sh
styletyper src
styletyper src --watch
```

See the integration-specific README for options and edge cases:

- [`vite-plugin-styletyper`](./packages/vite-plugin-styletyper)
- [`next-plugin-styletyper`](./packages/next-plugin-styletyper)
- [`styletyper` CLI and API](./packages/styletyper)

## Generated files

For `Button.module.scss`, styletyper writes:

- `Button.module.scss.d.ts` — exact runtime keys.
- `Button.module.scss.d.ts.map` — navigation back to selectors.

They are compile-time artifacts and are never bundled. Regenerate them in dev
and build rather than committing them:

```gitignore
*.module.*.d.ts
*.module.*.d.ts.map
```

## Guarantees

- **Runtime-sound keys.** Defaults match unconfigured Vite, css-loader, and
  Next.js. Configured Vite `localsConvention` values are mirrored.
- **Native navigation.** Declaration maps take tsserver directly to flat,
  nested, BEM, and imported-partial selectors where Sass provides a mapping.
- **Mixed syntax.** `.scss`, `.css`, and indented `.sass` can coexist.
- **Clean lifecycle.** New modules are typed immediately; deleted modules lose
  their generated files; unchanged modules use a persistent content cache.
- **No runtime cost.** The engine and generated files never enter application
  bundles.

## Performance

The committed benchmark harness measures the full CLI process, including
startup. On the recorded Apple Silicon run, styletyper generated 1,000 SCSS
modules in 923 ms cold and rechecked them in 94 ms unchanged. It led every cold
and warm generation comparison in that run.

Read the full methodology, versions, ranges, and reproducible commands in
[`bench/README.md`](./bench/README.md). Performance claims without that context
are incomplete.

## Packages

| Package | Purpose |
|---|---|
| [`vite-plugin-styletyper`](./packages/vite-plugin-styletyper) | Vite integration; the Vite front door. |
| [`next-plugin-styletyper`](./packages/next-plugin-styletyper) | Next.js integration for webpack and Turbopack. |
| [`styletyper`](./packages/styletyper) | CLI and programmatic engine for other environments. |
| [`typescript-plugin-styletyper`](./packages/typescript-plugin-styletyper) | Unpublished retired reference; native declaration maps made it unnecessary. |

## Examples

- [`examples/vite-app`](./examples/vite-app) — minimal Vite + vanilla TypeScript.
- [`examples/vite-react-tokens`](./examples/vite-react-tokens) — Vite + React,
  injected tokens, load paths, and camelCase mirroring.
- [`examples/nextjs-app`](./examples/nextjs-app) — Next.js App Router.
- [`examples/cli-only`](./examples/cli-only) — CLI generation without Vite or Next.

Implementation details, compatibility, cache behavior, and source-map design:
[`docs/details.md`](./docs/details.md).

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

[MIT](./LICENSE) © cryptofelon
