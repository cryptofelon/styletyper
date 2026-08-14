# CLI-only example

Typed SCSS Modules in a plain TypeScript project: no Vite, Next.js, or bundler
plugin. The `styletyper` CLI writes declarations for TypeScript and declaration
maps for native Go to Definition.

```sh
pnpm install                            # repository root
pnpm build
pnpm --filter example-cli-only gen
pnpm --filter example-cli-only typecheck
```

## Files

| Path | Purpose |
|---|---|
| `package.json` | One-shot `gen` and watched `gen:watch` scripts. |
| `styletyper.config.mjs` | Optional `camelCase` setting. CLI flags still override it. |
| `src/Card.module.scss` | Nested BEM selectors. |
| `src/Card.module.scss.d.ts` and map | Generated output, committed only for GitHub inspection. |
| `src/index.ts` | Typed stylesheet import. |

Most projects need no config file. The default emits original class names. This
example selects `camelCase` to match a hypothetical bundler with the same
runtime convention.

Real projects should gitignore generated files and run styletyper before their
build:

```gitignore
*.module.*.d.ts
*.module.*.d.ts.map
```
