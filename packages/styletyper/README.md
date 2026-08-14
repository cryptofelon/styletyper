# styletyper

The CLI and programmatic engine for typed CSS Modules. It writes a `.d.ts` and
declaration map beside each `*.module.{scss,css,sass}` file.

Framework integrations already include this engine:

- Vite projects use [`vite-plugin-styletyper`](https://www.npmjs.com/package/vite-plugin-styletyper).
- Next.js projects use [`next-plugin-styletyper`](https://www.npmjs.com/package/next-plugin-styletyper).
- Other build systems and direct API consumers use this package.

```sh
pnpm add -D styletyper
```

## Output

For `Button.module.scss`, styletyper writes:

- `Button.module.scss.d.ts` — a default-export object with every runtime key,
  plus named exports for keys that are valid bindings.
- `Button.module.scss.d.ts.map` — mappings from generated keys to source
  selectors for native Go to Definition.

```ts
import styles from "./Button.module.scss";

styles.button; // typed key; F12 opens the selector
styles.buton;  // TypeScript error
```

Runtime values remain `string`; the keys provide the type safety. No editor
plugin is required.

## CLI

```text
styletyper [dir]                         # default: src
  --watch, -w                            # regenerate on change
  --load-path <path>      (repeatable)   # extra SCSS load path
  --cwd <dir>                            # working and package-resolution root
  --locals-convention <value>            # asIs | camelCase | dashes | camelCaseOnly | dashesOnly
  --silence-deprecations <id,...>        # Dart Sass deprecation IDs
  --prelude-file <path>                  # SCSS prepended to each .scss file
  --no-cache                             # disable the content cache
  --help, -h / --version, -v
```

```sh
pnpm exec styletyper
pnpm exec styletyper styles --watch
pnpm exec styletyper src --load-path src/styles
pnpm exec styletyper src --cwd packages/ui
pnpm exec styletyper src --locals-convention camelCaseOnly
```

The on-disk cache lives at `node_modules/.cache/styletyper/`. A cache key covers
the module and its loaded `@use` closure, so a changed partial invalidates the
modules that depend on it while unchanged work is skipped. Deleted or renamed
stylesheets lose their generated outputs. A missing scan directory is a hard
error rather than a successful no-op.

Watch mode uses recursive `fs.watch`: macOS and Windows, plus Linux kernel 5.14
or newer. One-shot generation has no platform restriction.

## Optional config file

The CLI reads persistent defaults from one `styletyper.config.mjs` in the
working directory. Programmatic callers can opt into the same file with
`loadConfig` and `resolveSettings`:

```js
import { defineConfig } from "styletyper";

export default defineConfig({
  src: "src",
  loadPaths: ["src/styles"],
  preludeFile: "src/styles/_prelude.scss",
  localsConvention: "camelCaseOnly",
  silenceDeprecations: ["import"],
  // cache: false,
});
```

Command-line values take precedence over the config. `defineConfig` is an
identity helper for editor types, so a plain default-exported object also works.

`preludeFile` contains SCSS syntax and applies only to `.scss` modules. It is
useful when a bundler injects shared variables or mixins: the CLI is deliberately
bundler-agnostic, so the equivalent prelude must be supplied here. The Vite
plugin mirrors string `additionalData` automatically.

## Programmatic API

```ts
import { generateStylesheetDts, scanModuleStylesheets } from "styletyper";

for (const file of await scanModuleStylesheets("src")) {
  await generateStylesheetDts(file, { packageDir: process.cwd() });
}
```

Primary exports:

- `generateStylesheetDts(path, options)` — generate one declaration pair.
- `scanModuleStylesheets(dir)` — find supported modules while excluding
  dependency and build directories.
- `extractClasses(path, source, options)` — run the Sass or CSS extraction
  pipeline without writing declarations.
- `createCache(dir)` — create a persistent content cache for callers that reuse
  it across files.
- `removeGeneratedOutputs` / `cleanOrphanDts` — remove lifecycle artifacts.
- `loadConfig` / `resolveSettings` / `defineConfig` — load and merge config-file
  settings.
- `isModuleStylesheet` / `MODULE_SUFFIXES` — identify supported files.
- `findWorkspaceRoot` / `nearestPackageDir` / `disposeCompiler` — integration
  helpers for package resolution and compiler teardown.

`GenerateOptions` includes `packageDir`, `loadPaths`, `localsConvention`,
`silenceDeprecations`, an `.scss`-only `prelude`, and an optional `cache`.

## Runtime key conventions

| Value | `.size-xs` | `.card__title` |
|---|---|---|
| `asIs` (default) | `"size-xs"` | `card__title` |
| `camelCase` | original + `sizeXs` | original + `cardTitle` |
| `camelCaseOnly` | `sizeXs` | `cardTitle` |
| `dashes` | original + `sizeXs` | `card__title` |
| `dashesOnly` | `sizeXs` | `card__title` |

The convention must match the application's runtime CSS Module setting.
`asIs` matches unconfigured Vite, css-loader, and Next.js. The `camelCase`
variants follow the lodash-style conversion used by postcss-modules and
css-loader; `dashes` variants transform dashes but leave underscores intact.

## Resolution and source maps

- Flat, nested, BEM, `@extend`, and imported-partial classes map to the closest
  source selector that Sass exposes.
- Package `@use` resolution supports Sass and style export conditions, wildcard
  exports, `pkg:` URLs, load paths, and the nearest package boundary.
- Output is deterministic and files are rewritten only when their content
  changes.

See [Details & compatibility](https://github.com/cryptofelon/styletyper/blob/main/docs/details.md)
for the exact resolution and mapping contracts.

## Generated files

Generated declarations are compile-time artifacts. They can be gitignored and
regenerated before the application build:

```gitignore
*.module.*.d.ts
*.module.*.d.ts.map
```

## License

[MIT](https://github.com/cryptofelon/styletyper/blob/main/packages/styletyper/LICENSE)
