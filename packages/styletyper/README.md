# styletyper

The CLI and programmatic engine for typed CSS Modules. It writes a `.d.ts` and
declaration map beside each `*.module.{scss,css,sass}` file.

Use the integration package when one exists:

- Vite: install [`vite-plugin-styletyper`](https://www.npmjs.com/package/vite-plugin-styletyper) only.
- Next.js: install [`next-plugin-styletyper`](https://www.npmjs.com/package/next-plugin-styletyper) only.
- Other build systems or direct API use: install this package.

```sh
pnpm add -D styletyper
```

## Output

For `Button.module.scss`, styletyper writes:

- `Button.module.scss.d.ts` — exact CSS Module keys as default and valid named exports.
- `Button.module.scss.d.ts.map` — native Go to Definition into the stylesheet.

```ts
import styles from "./Button.module.scss";

styles.button; // typed key; F12 opens the selector
styles.buton;  // TypeScript error
```

Values remain `string`; the keys carry the type safety. No editor plugin is
required.

## CLI

```text
styletyper [dir]                         # default: src
  --watch, -w                            # regenerate on change
  --load-path <path>      (repeatable)   # extra SCSS load path
  --cwd <dir>                            # package-resolution root
  --locals-convention <value>            # asIs | camelCase | dashes | camelCaseOnly | dashesOnly
  --silence-deprecations <id,...>        # Dart Sass deprecation IDs
  --prelude-file <path>                  # SCSS prepended to each .scss file
  --no-cache                             # ignore the content cache
  --help, -h / --version, -v
```

```sh
pnpm exec styletyper
pnpm exec styletyper styles --watch
pnpm exec styletyper src --load-path src/styles
pnpm exec styletyper src --cwd packages/ui
pnpm exec styletyper src --locals-convention camelCaseOnly
```

Unchanged runs use `node_modules/.cache/styletyper/`. Cache keys include each
stylesheet's `@use` closure, so partial changes invalidate dependents. Deleted
or renamed stylesheets lose generated outputs. A missing scan directory is a
hard error.

`--watch` uses recursive `fs.watch`: macOS and Windows, plus Linux kernel 5.14
or newer. One-shot generation has no platform restriction.

## Optional config file

Most Vite and Next.js users do not need this. CLI/API projects may place one
`styletyper.config.mjs` in the working directory:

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

CLI flags override config values. `preludeFile` is SCSS syntax and applies only
to `.scss`. The CLI is bundler-agnostic; mirror any required bundler-injected
prelude here. The Vite plugin reads string `additionalData` automatically.

## Programmatic API

```ts
import { generateStylesheetDts, scanModuleStylesheets } from "styletyper";

for (const file of await scanModuleStylesheets("src")) {
  await generateStylesheetDts(file, { packageDir: process.cwd() });
}
```

Primary exports:

- `generateStylesheetDts(path, options)` — generate one declaration pair.
- `scanModuleStylesheets(dir)` — find supported modules, excluding dependency
  and build directories.
- `extractClasses(path, source, options)` — run the Sass/CSS extraction pipeline.
- `createCache(dir)` — persistent content cache for programmatic callers.
- `removeGeneratedOutputs` / `cleanOrphanDts` — lifecycle cleanup.
- `loadConfig` / `resolveSettings` / `defineConfig` — config-file support.
- `isModuleStylesheet` / `MODULE_SUFFIXES` — supported-file checks.
- `findWorkspaceRoot` / `nearestPackageDir` / `disposeCompiler` — integration helpers.

`GenerateOptions` includes `packageDir`, `loadPaths`, `localsConvention`,
`silenceDeprecations`, `.scss`-only `prelude`, and `cache`.

## Key conventions

| Value | `.size-xs` | `.card__title` |
|---|---|---|
| `asIs` (default) | `"size-xs"` | `card__title` |
| `camelCase` | original + `sizeXs` | original + `cardTitle` |
| `camelCaseOnly` | `sizeXs` | `cardTitle` |
| `dashes` | original + `sizeXs` | `card__title` |
| `dashesOnly` | `sizeXs` | `card__title` |

Match the runtime bundler setting. `asIs` is sound for unconfigured Vite,
css-loader, and Next.js. Camel-case conversion follows the same lodash rules as
postcss-modules and css-loader.

## Resolution and source maps

- Flat, nested, BEM, `@extend`, and imported-partial classes use Sass and
  declaration maps to reach the closest source selector.
- Package `@use` resolution honors Sass/style export conditions, wildcard
  exports, `pkg:` URLs, load paths, and the nearest package boundary.
- Output is deterministic and writes only when changed.

See [Details & compatibility](https://github.com/cryptofelon/styletyper/blob/main/docs/details.md)
for the exact resolution and map contracts.

## Generated files

The outputs are compile-time only and never bundled. Gitignore and regenerate
them in your build:

```gitignore
*.module.*.d.ts
*.module.*.d.ts.map
```

## License

[MIT](https://github.com/cryptofelon/styletyper/blob/main/packages/styletyper/LICENSE)
