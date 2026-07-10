# Example: CLI only (zero Vite)

Typed SCSS modules in a plain TypeScript project — no Vite, no bundler plugin.
The `styletyper` CLI generates the typings; `tsc` and your editor consume them.

- **`package.json`** — `"gen": "styletyper src"` (one-shot) and
  `"gen:watch": "styletyper src --watch"` (regenerate on save).
- **`src/Card.module.scss.d.ts`** (+ `.d.ts.map`) is committed so the typed
  import in `src/index.ts` is visible right here on GitHub. "Go to Definition"
  on `styles.card__title` lands on the `&__title` line in `Card.module.scss`
  natively — tsserver follows the generated `.d.ts.map`, so there is nothing to
  configure in your editor or tsconfig.

```sh
pnpm install && pnpm build                 # from the repo root (builds the packages first)
pnpm --filter example-cli-only gen         # regenerate the typings
pnpm --filter example-cli-only typecheck   # tsc sees the .module.scss import fully typed
```
