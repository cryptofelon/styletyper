# Vite + React design-token example

A runnable React app with injected SCSS tokens, shared mixins, BEM-style class
names, and typed CSS Modules. `vite-plugin-styletyper` receives no options; it
reads the effective CSS settings from `vite.config.ts`.

<p align="center">
  <img src="./screenshot.png" width="720" alt="Cards, token-mapped buttons, and an accent badge rendered by the example app">
</p>

## What the Vite config proves

- String `additionalData` injects `@use "tokens" as *;` into each `.scss`
  compile. styletyper replays it during type generation.
- `loadPaths` resolves bare `@use "tokens"` and `@use "mixins"` imports in both
  Vite and styletyper.
- `localsConvention: "camelCase"` emits runtime-sound aliases such as
  `styles.cardFeatured` and `styles.cardTitle` while retaining original keys.
- `Unused.module.scss` is intentionally unimported. `vite build` still types it,
  proving the plugin scans beyond Vite's import graph.

## Run

```sh
pnpm install        # repository root
pnpm build
pnpm --filter example-vite-react-tokens dev
```

```sh
pnpm --filter example-vite-react-tokens build
pnpm --filter example-vite-react-tokens typecheck
```

Edit a module to see declarations update, TypeScript reject missing classes,
and Go to Definition open the SCSS selector.

Generated declarations are committed only for inspection on GitHub. Real apps
should gitignore `*.module.*.d.ts` and `*.module.*.d.ts.map`.
