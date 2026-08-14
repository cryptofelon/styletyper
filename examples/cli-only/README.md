# CLI-only example

Typed SCSS Modules in a plain TypeScript project, without Vite, Next.js, or a
bundler plugin. The `styletyper` CLI writes declarations for TypeScript and maps
for native Go to Definition.

## Run

```sh
pnpm install                            # repository root
pnpm build
pnpm --filter example-cli-only gen
pnpm --filter example-cli-only typecheck
```

`package.json` also includes `gen:watch` for regeneration on save.

## How the example works

| Path | Role |
|---|---|
| `styletyper.config.mjs` | Supplies a persistent `camelCase` default; CLI flags can override it. |
| `src/Card.module.scss` | Defines nested BEM selectors. |
| `src/Card.module.scss.d.ts` and map | Generated output, committed for GitHub inspection. |
| `src/index.ts` | Imports the stylesheet with typed class keys. |

The config file is optional. Without one, styletyper emits original class names.
This example selects `camelCase` so `&--featured` also appears as
`styles.cardFeatured`, demonstrating how a CLI project can match a bundler that
uses the same runtime convention.

In an application, generated files can be ignored and recreated before the
build:

```gitignore
*.module.*.d.ts
*.module.*.d.ts.map
```

See the [`styletyper` CLI guide](../../packages/styletyper/README.md) for every
flag, config-file precedence, and the programmatic API.
