# Example: Vite app

Minimal vanilla-TS Vite app showing the full setup:

- **`vite.config.ts`** registers the plugin from `@anterra/scss-dts/vite` — it
  regenerates `*.module.scss.d.ts` (+ `.d.ts.map`) on save in dev and for every
  module on build. That's the whole setup: "Go to Definition" on
  `styles.button` lands in `Button.module.scss` natively, because tsserver
  follows the generated declaration map — no editor plugin, no tsconfig
  `plugins` entry.
- **`src/Button.module.scss.d.ts`** is committed so the typed import in
  `src/main.ts` is visible right here on GitHub — note the camelCase alias
  (`buttonPrimary` for `&--primary`) and the original kebab key (`"button-lg"`).

```sh
pnpm install && pnpm build   # from the repo root (builds the packages first)
pnpm --filter example-vite-app dev
```
