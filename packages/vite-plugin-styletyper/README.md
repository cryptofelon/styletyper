# vite-plugin-styletyper

Typed CSS Modules for Vite, generated during development and verified during
production builds. Each `*.module.{scss,css,sass}` gets a sibling `.d.ts` for
TypeScript and `.d.ts.map` for native Go to Definition.

```sh
pnpm add -D vite-plugin-styletyper
```

The plugin includes the `styletyper` engine, so a Vite app only needs this
package. Vite 5 through 8 are supported as peer dependencies.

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

styles.button; // autocomplete; F12 opens the selector
styles.buton;  // TypeScript error
```

No editor plugin or `tsconfig.json` plugin entry is needed. tsserver follows the
generated declaration map into the stylesheet.

## Development and builds

- **`vite dev`** starts without waiting for the initial project scan. That scan
  types every existing module; new modules are typed when added, deleted modules
  lose their declarations, and imported modules regenerate when Vite transforms
  them after an edit. Generation errors are logged without taking down the dev
  server.
- **`vite build`** waits for a full scan, including modules outside Vite's import
  graph. Every module must produce both generated files. An otherwise-successful
  build fails when declaration generation does not complete; when Vite already
  rejects an imported stylesheet, its richer CSS error remains the reported
  failure.
- The plugin does not rewrite CSS or add application runtime code.

An existing module outside Vite's import graph is still covered by the initial
scan and every production build. Because Vite does not transform that module
after an isolated edit, the edit is picked up by the next full scan rather than
the transform hook.

Generated declarations are compile-time artifacts. They can be regenerated in
dev and build rather than committed:

```gitignore
*.module.*.d.ts
*.module.*.d.ts.map
```

## Vite config mirroring

With no plugin options, styletyper reads these resolved Vite settings:

- `css.preprocessorOptions.scss.loadPaths`
- string `css.preprocessorOptions.scss.additionalData`
- `css.modules.localsConvention` when it is `camelCase`, `dashes`,
  `camelCaseOnly`, or `dashesOnly`

An unconfigured Vite exports original class names, so styletyper falls back to
`asIs`. String `additionalData` becomes the SCSS prelude used during declaration
generation. Function forms cannot be replayed statically: the plugin warns and
uses `asIs` for a function `localsConvention`, or no prelude for a function
`additionalData`. Explicit `localsConvention` and `prelude` options can describe
the corresponding static behavior when one exists.

## Options

| Option | Default | Purpose |
|---|---|---|
| `enabledMode` | every resolved Vite mode | Run only for the listed mode names, including custom `--mode` values. |
| `loadPaths` | Vite's SCSS `loadPaths` | Override the Sass search paths used by bare `@use` imports. |
| `localsConvention` | supported Vite value, otherwise `asIs` | Emit the same keys as the runtime CSS Module. |
| `prelude` | string SCSS `additionalData` | Prepend SCSS during type generation. It never applies to `.css` or indented `.sass`. |
| `silenceDeprecations` | `[]` | Dart Sass deprecation IDs to silence. |

```ts
styletyper({
  enabledMode: ["development", "production"],
  prelude: '@use "tokens" as *;',
});
```

The plugin name is stably exposed as `"styletyper"` for derived Vite configs.
The package ships ESM and CommonJS builds.

## More

- [Vite + vanilla TypeScript example](https://github.com/cryptofelon/styletyper/tree/main/examples/vite-app)
- [Vite + React design-token example](https://github.com/cryptofelon/styletyper/tree/main/examples/vite-react-tokens)
- [Next.js integration](https://www.npmjs.com/package/next-plugin-styletyper)
- [CLI and programmatic API](https://www.npmjs.com/package/styletyper)

## License

[MIT](https://github.com/cryptofelon/styletyper/blob/main/packages/vite-plugin-styletyper/LICENSE)
