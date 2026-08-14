# vite-plugin-styletyper

Typed CSS Modules for Vite. The plugin writes a `.d.ts` and `.d.ts.map` beside
every `*.module.{scss,css,sass}` file, keeps them current in dev, and verifies
them during production builds.

```sh
pnpm add -D vite-plugin-styletyper
```

Install only this package. It already includes the `styletyper` engine. Vite is
a peer dependency (versions 5 through 8).

## Setup

```ts
// vite.config.ts
import { defineConfig } from "vite";
import styletyper from "vite-plugin-styletyper";

export default defineConfig({
  plugins: [styletyper()],
});
```

```ts
import styles from "./Button.module.scss";

styles.button; // autocomplete and Go to Definition
styles.buton;  // TypeScript error
```

No editor plugin or `tsconfig.json` plugin entry is required. tsserver follows
the generated declaration map into the stylesheet.

## Lifecycle

- `vite dev` scans every module without blocking startup, then updates types on
  module add, edit, and delete. Generation errors are reported while the dev
  server remains available.
- `vite build` awaits a full scan, including unimported modules. The build fails
  if any module cannot produce both generated files. If Vite itself rejects an
  imported stylesheet, Vite's richer CSS diagnostic remains the reported error.
- The plugin never rewrites CSS and adds no application runtime code.

Generated files are compile-time artifacts. Gitignore them and let dev/build
regenerate them:

```gitignore
*.module.*.d.ts
*.module.*.d.ts.map
```

## Vite config mirroring

With no plugin options, styletyper reads:

- `css.preprocessorOptions.scss.loadPaths`
- string `css.preprocessorOptions.scss.additionalData`
- string `css.modules.localsConvention`

An unconfigured Vite exports original class names, so the default is `asIs`.
If Vite uses `camelCase`, `dashes`, `camelCaseOnly`, or `dashesOnly`, generated
keys match it. Function-form `additionalData` and `localsConvention` cannot be
replayed; the plugin warns, and explicit options can provide the equivalent
static behavior.

## Options

| Option | Default | Purpose |
|---|---|---|
| `enabledMode` | all modes | Restrict generation to resolved Vite modes such as `development` or `production`. |
| `loadPaths` | Vite SCSS config | Extra SCSS paths for bare `@use` imports. |
| `localsConvention` | Vite config, else `asIs` | Runtime key convention to emit. |
| `prelude` | string `additionalData` | SCSS prepended before `.scss` compilation. Never applied to `.css` or `.sass`. |
| `silenceDeprecations` | `[]` | Dart Sass deprecation IDs to silence. |

```ts
styletyper({
  enabledMode: ["development", "production"],
  prelude: '@use "tokens" as *;',
});
```

The plugin name is stably exposed as `"styletyper"` for derived Vite configs.
The package ships ESM and CommonJS builds.

## Other environments

- Next.js: [`next-plugin-styletyper`](https://www.npmjs.com/package/next-plugin-styletyper)
- CLI or programmatic use: [`styletyper`](https://www.npmjs.com/package/styletyper)
- Runnable Vite examples: [`examples/vite-app`](https://github.com/cryptofelon/styletyper/tree/main/examples/vite-app) and [`examples/vite-react-tokens`](https://github.com/cryptofelon/styletyper/tree/main/examples/vite-react-tokens)

## License

[MIT](https://github.com/cryptofelon/styletyper/blob/main/packages/vite-plugin-styletyper/LICENSE)
