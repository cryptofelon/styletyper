# Example: Vite + React + design tokens

A real-world setup: a React app whose styling runs through a design-token SCSS
architecture — central tokens injected everywhere, shared mixins, BEM-ish class
names — with every `*.module.scss` fully typed by
[`vite-plugin-styletyper`](https://github.com/cryptofelon/styletyper/tree/main/packages/vite-plugin-styletyper).
The plugin takes **zero options**; everything below it needs is read from
`vite.config.ts` itself.

<p align="center">
  <img src="./screenshot.png" width="720" alt="The running example: a featured card with the rose token accent explaining the additionalData injection, a second card demonstrating styles.cardFeatured (the camelCase alias of card--featured), and tone-mapped buttons plus an accent badge generated from the token maps">
</p>

## The token architecture

- **`src/styles/_tokens.scss`** — colors (accent `#d6337f`), a spacing scale,
  radii, plus `$tones` and `$radii` maps. Injected into every stylesheet, so no
  module ever imports it.
- **`src/styles/_mixins.scss`** — `focus-ring` and `surface`, built on the
  tokens. Not injected; stylesheets opt in with `@use "mixins" as m;`.
- **`src/components/*.module.scss`** — BEM-ish names (`.card`,
  `.card--featured`, `.card__title`) consuming tokens and mixins.

## What styletyper reads from `vite.config.ts`

- **`css.preprocessorOptions.scss.additionalData: '@use "tokens" as *;'`** —
  Vite prepends this to every `.scss` compile, so `$accent` and friends exist
  everywhere for free. The plugin (vite-plugin-styletyper 0.2.0+) **replays the
  same prelude** into its own Sass compile — without the replay, every module
  would fail type generation with "Undefined variable".
- **`css.preprocessorOptions.scss.loadPaths`** — makes the bare `@use "tokens"`
  / `@use "mixins"` specifiers resolve into `src/styles`. styletyper passes the
  same load paths through, so explicit `@use "mixins" as m;`
  (`Card.module.scss`) resolves identically in both compiles.
- **`css.modules.localsConvention: "camelCase"`** — Vite exports camelCase
  aliases alongside the original keys, and styletyper mirrors that:
  `styles.cardFeatured` (alias of `"card--featured"`) and `styles.cardTitle`
  (alias of `"card__title"` — underscores camelize too, styletyper 0.3.0+) are
  typed and real. The originals stay typed as well, which is what makes the
  dynamic lookup in `Badge.tsx` (`` styles[`badge--${tone}`] ``) typecheck.

## Run it

```sh
pnpm install && pnpm build     # from the repo root (builds the packages first)
pnpm --filter example-vite-react-tokens dev
```

Then edit any `*.module.scss` — its `.d.ts` updates on save, typos in
`styles.*` are red squiggles, and F12 jumps into the `.scss` selector
(tsserver follows the generated `.d.ts.map` — no editor plugin).

```sh
pnpm --filter example-vite-react-tokens build      # types every module upfront, then bundles
pnpm --filter example-vite-react-tokens typecheck  # tsc against the generated types
```

## Notes

- **`src/components/Unused.module.scss` is imported by nothing — on purpose.**
  `vite build` types it anyway (the plugin's upfront pass covers every module
  under the root, not just the import graph), and since Vite itself never
  compiles it, its `.d.ts` existing is direct proof the `additionalData` replay
  works.
- The generated `.d.ts` / `.d.ts.map` are **committed here only so they're
  browsable on GitHub**. In a real project, gitignore them (`*.module.*.d.ts` +
  `*.module.*.d.ts.map`) — the plugin regenerates them on `dev` and `build`.
