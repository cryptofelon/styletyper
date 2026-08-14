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

**Typed CSS Modules with native Go to Definition.** styletyper generates a
precise `.d.ts` and declaration map beside each `*.module.{scss,css,sass}` file.
Class names autocomplete, missing classes fail TypeScript, and F12 opens the
source selector in any tsserver editor—without an editor plugin.

<p align="center">
  <img src="./docs/assets/demo.svg" width="720" alt="SCSS class autocomplete, a TypeScript error for a typo, Go to Definition into the stylesheet, and automatic declaration generation on save">
</p>

```ts
import styles from "./Button.module.scss";

styles.button;  // ✅ autocompletes
styles.primary; // ✅ typed from the stylesheet
styles.buton;   // ❌ TypeScript error: did you mean "button"?
// F12 on styles.button opens the .button selector.
```

## Get started

Each integration package includes the `styletyper` engine. Its guide covers the
complete setup, defaults, options, and lifecycle for that environment.

| Project | Package guide |
|---|---|
| Vite | [`vite-plugin-styletyper`](./packages/vite-plugin-styletyper/README.md) |
| Next.js | [`next-plugin-styletyper`](./packages/next-plugin-styletyper/README.md) |
| Other build tools or plain TypeScript | [`styletyper` CLI and API](./packages/styletyper/README.md) |

A minimal Vite setup is one plugin call:

```ts
// vite.config.ts
import { defineConfig } from "vite";
import styletyper from "vite-plugin-styletyper";

export default defineConfig({ plugins: [styletyper()] });
```

The [Vite package guide](./packages/vite-plugin-styletyper/README.md) documents
its Vite-config mirroring, all plugin defaults, and strict build behavior.

## What it generates

For `Button.module.scss`, styletyper writes:

- `Button.module.scss.d.ts` — the CSS Module's runtime keys.
- `Button.module.scss.d.ts.map` — mappings from those keys to source selectors.

These are compile-time artifacts, not application code. Most projects regenerate
them during development and builds instead of committing them:

```gitignore
*.module.*.d.ts
*.module.*.d.ts.map
```

## Why styletyper

- **Runtime-sound keys.** Defaults match unconfigured Vite, css-loader, and
  Next.js. The Vite plugin mirrors supported `localsConvention` settings.
- **Native navigation.** Declaration maps take tsserver to flat, nested, BEM,
  and imported-partial selectors when Sass provides a source mapping.
- **Mixed syntax.** `.scss`, `.css`, and indented `.sass` modules can coexist.
- **Clean lifecycle.** Integrations generate new modules, remove declarations
  for deleted modules, and cache unchanged inputs.
- **No runtime cost.** The engine and generated declarations stay out of the
  application bundle.

## Benchmarks

The committed harness measures the full CLI process, including startup. This
snapshot is the styletyper SCSS result for 20 classes per file on Apple Silicon:

| Files | Cold generation | Unchanged rerun |
|---:|---:|---:|
| 10 | 214 ms | 55 ms |
| 50 | 245 ms | 56 ms |
| 200 | 358 ms | 63 ms |
| 1,000 | 923 ms | 94 ms |
| 2,000 | 2,306 ms | 133 ms |

See [`bench/README.md`](./bench/README.md) for the dated environment, measured
ranges, workload differences, full comparisons, and reproduction commands.

## Packages

| Package | Purpose |
|---|---|
| [`vite-plugin-styletyper`](./packages/vite-plugin-styletyper) | Vite integration. |
| [`next-plugin-styletyper`](./packages/next-plugin-styletyper) | Next.js integration for webpack and Turbopack. |
| [`styletyper`](./packages/styletyper) | CLI and programmatic engine for other environments. |
| [`typescript-plugin-styletyper`](./packages/typescript-plugin-styletyper) | Unpublished reference implementation; native declaration maps made it unnecessary. |

## Examples

- [`examples/vite-app`](./examples/vite-app) — Vite with vanilla TypeScript.
- [`examples/vite-react-tokens`](./examples/vite-react-tokens) — Vite, React,
  injected tokens, load paths, and camelCase aliases.
- [`examples/nextjs-app`](./examples/nextjs-app) — Next.js App Router.
- [`examples/cli-only`](./examples/cli-only) — CLI generation without a framework plugin.

For compatibility, cache behavior, resolution, and source-map details, see
[`docs/details.md`](./docs/details.md).

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

[MIT](./LICENSE) © cryptofelon
