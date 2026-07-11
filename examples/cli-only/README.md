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
| `src/Card.module.scss` | The source stylesheet, with a nested `&__title` / `&--featured`. |
| `src/Card.module.scss.d.ts` (+ `.d.ts.map`) | The generated output, **committed here only so it's visible on GitHub** — a real project would gitignore it and regenerate on build (see below). |
| `src/index.ts` | A typed `import styles from "./Card.module.scss"` — autocomplete on `styles.card`, a compile error on a typo. |

## Run it

```sh
pnpm install && pnpm build                 # from the repo root (builds the packages first)
pnpm --filter example-cli-only gen         # regenerate the typings
pnpm --filter example-cli-only typecheck   # tsc sees the .module.scss import fully typed
```

## Optional: a config file

This example passes a bare `styletyper src`, so it needs no config. If you reach
for persistent options — extra `@use` load paths, a shared SCSS prelude, a
`localsConvention` — drop a [`styletyper.config.mjs`](../../packages/styletyper#config-file-optional)
in the project root and every `styletyper` invocation picks it up (CLI flags
still override it). Most projects never need it.

## Don't commit the generated files

The `.d.ts` / `.d.ts.map` are generated artifacts (and compile-time only — never
bundled). Outside of this demo, **gitignore them and regenerate on build** — a
`"prebuild": "styletyper src"` is near-instant thanks to the cache:

```gitignore
*.module.*.d.ts
*.module.*.d.ts.map
```
