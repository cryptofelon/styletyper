# styletyper — details & compatibility

Reference material kept out of the [main README](../README.md) to keep it short.

## How Go to Definition works (no editor plugin)

Next to each `X.module.scss`, styletyper writes two files:

- `X.module.scss.d.ts` — a named export per class.
- `X.module.scss.d.ts.map` — a declaration source map pointing every class
  identifier back at its selector in the stylesheet.

tsserver follows declaration maps into *any* file type natively, so F12 on
`styles.button` lands on the `.button { … }` rule with **no editor plugin and no
`tsconfig` changes**. The one subtlety: TypeScript silently refuses declaration
maps that inline `sourcesContent`, so styletyper never inlines it. Both
behaviors are pinned against a real tsserver in
[`tsserver.integration.test.ts`](../packages/styletyper/test/tsserver.integration.test.ts).

```
X.module.scss ──(styletyper: sass-embedded → Lightning CSS)──► X.module.scss.d.ts
                                                               X.module.scss.d.ts.map
                                                                        │
   editor F12 on styles.foo ◄───(tsserver's native declaration maps)───┘
```

Dart Sass (`sass-embedded`, a native binary) compiles `.scss`/`.sass`; plain
`.css` skips Sass and goes straight to Lightning CSS (Rust), which extracts the
CSS-module class names. The `.d.ts` + `.d.ts.map` pair is a stable file
contract, pinned by
[`map-contract.test.ts`](../packages/styletyper/test/map-contract.test.ts).

## Zero required config (how it reads yours)

There are no styletyper settings to duplicate — each entry point aligns itself
with the configuration your project already has:

- **Vite plugin** — reads what it needs from the resolved Vite config:
  `css.preprocessorOptions.scss.loadPaths` for bare `@use "theme/…"` imports;
  `css.preprocessorOptions.scss.additionalData`, replayed as the compile
  prelude so globals injected there exist during type generation too; and
  `css.modules.localsConvention`, mirrored exactly so the emitted keys are the
  keys Vite exports at runtime. With no Vite config at all, keys are original
  class names only — Vite's own default.
- **Next plugin** — auto-detects the project layout (`app/`, then `src/`, then
  `pages/`) and defaults to the `asIs` key convention, which is what Next's
  CSS Modules export at runtime.
- **CLI / API** — scans `src/` with original-name keys by default; the
  optional [`styletyper.config.mjs`](../packages/styletyper#config-file-optional)
  holds anything persistent (load paths, a prelude, a key convention).

Everything above is overridable — plugin options and CLI flags win over what's
read or detected. The defaults are just chosen so you rarely need to.

## Compatibility

| | |
|---|---|
| **Stylesheets** | `*.module.scss`, `*.module.css` (incl. native nesting), `*.module.sass` (indented). Syntax is detected per file; mix them freely. No Less. |
| **Vite** | 5, 6, 7, or 8 (peer of `vite-plugin-styletyper`). Any framework — React, Vue, Svelte, Solid, vanilla. |
| **Next.js** | ≥ 14 via `next-plugin-styletyper` — one line in `next.config`, in-process on `next dev`/`next build`, webpack + Turbopack. |
| **Anything else** | The `styletyper` CLI / programmatic API works in any TypeScript project — webpack, esbuild, Rollup, plain `tsc`. |
| **TypeScript** | Any modern version; generated `.d.ts` resolve with zero config, and Go to Definition uses built-in declaration-map support. |
| **Node** | ≥ 20. CI smoke-tests the tarball on Node 20 and runs the full toolchain on 22/24. |
| **OS** | macOS, Linux, Windows — `sass-embedded` and `lightningcss` ship prebuilt binaries for all three. `--watch` on Linux needs kernel ≥ 5.14; one-shot runs don't. |
| **SCSS features** | `@use`, `loadPaths`, `pkg:` URLs, cross-package npm imports. css-loader-compatible `localsConvention` (`asIs` by default, so the keys always match what your bundler exports; `camelCase` follows postcss-modules' lodash rules). |
| **Package managers** | npm, pnpm, yarn, bun — nothing package-manager-specific. |
| **Monorepos** | Each file anchors at its nearest `package.json`; the walk never escapes the workspace root. |

## The cache

An unchanged re-run skips the compile entirely (the cost is the compile, not the
writes). The cache lives in `node_modules/.cache/styletyper/`, keyed by each
stylesheet's `@use` closure via size + mtime — so editing a partial regenerates
the modules that depend on it. `--no-cache` (CLI) forces a full recompile. See
the [`styletyper` package README](../packages/styletyper#readme) for the full
API and CLI reference.
