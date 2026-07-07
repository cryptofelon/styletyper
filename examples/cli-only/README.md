# Example: CLI only (zero Vite)

Typed SCSS modules in a plain TypeScript project — no Vite, no bundler plugin.
The `scss-dts` CLI generates the typings; `tsc` and your editor consume them.

- **`package.json`** — `"gen": "scss-dts src"` (one-shot) and
  `"gen:watch": "scss-dts src --watch"` (regenerate on save).
- **`tsconfig.json`** registers `@anterra/typescript-plugin-scss-dts` so "Go to
  Definition" on `styles.card__title` lands on the `&__title` line in
  `Card.module.scss` (use the workspace TypeScript version in your editor).
- **`src/Card.module.scss.d.ts`** (+ `.d.ts.map`) is committed so the typed
  import in `src/index.ts` is visible right here on GitHub.

```sh
pnpm install && pnpm build                 # from the repo root (builds the packages first)
pnpm --filter example-cli-only gen         # regenerate the typings
pnpm --filter example-cli-only typecheck   # tsc sees the .module.scss import fully typed
```
