# Example: CLI only (zero Vite)

Typed SCSS modules in a plain TypeScript project — no Vite, no bundler plugin.
The `styletyper` CLI writes the typings next to each stylesheet; `tsc` and your
editor consume them, and F12 on `styles.card__title` jumps to the `&__title` line
in the `.scss` natively (tsserver follows the generated `.d.ts.map` — nothing to
configure in your editor or tsconfig).

## Files

| Path | What it shows |
|---|---|
| `package.json` | `gen` (one-shot) and `gen:watch` (regenerate on save) scripts. |
| `styletyper.config.mjs` | Persistent defaults — here, camelCase aliases (`styles.cardFeatured`) to match a bundler configured that way. |
| `src/Card.module.scss` | The source stylesheet, with a nested `&__title` / `&--featured`. |
| `src/Card.module.scss.d.ts` (+ `.d.ts.map`) | The generated output, **committed here only so it's visible on GitHub** — a real project would gitignore it and regenerate on build (see below). |
| `src/index.ts` | A typed `import styles from "./Card.module.scss"` — autocomplete on `styles.card`, a compile error on a typo. |

## Run it

```sh
pnpm install && pnpm build                 # from the repo root (builds the packages first)
pnpm --filter example-cli-only gen         # regenerate the typings
pnpm --filter example-cli-only typecheck   # tsc sees the .module.scss import fully typed
```

## The config file (optional)

This example keeps its one setting in a
[`styletyper.config.mjs`](../../packages/styletyper#config-file-optional):
`localsConvention: "camelCase"`, so `styles.cardFeatured` is typed for the
nested `&--featured`. Every `styletyper` invocation picks the file up and CLI
flags still override it. The default (no config at all) types original class
names only — the sound choice for an unconfigured bundler; most projects never
need the file.

## Don't commit the generated files

The `.d.ts` / `.d.ts.map` are generated artifacts (and compile-time only — never
bundled). Outside of this demo, **gitignore them and regenerate on build** — a
`"prebuild": "styletyper src"` is near-instant thanks to the cache:

```gitignore
*.module.*.d.ts
*.module.*.d.ts.map
```
