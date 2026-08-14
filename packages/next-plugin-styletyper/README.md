# next-plugin-styletyper

Typed CSS Modules for Next.js without a separate generator process. The plugin
writes a `.d.ts` and `.d.ts.map` beside every `*.module.{scss,css,sass}` file for
webpack and Turbopack.

```sh
pnpm add -D next-plugin-styletyper
pnpm add -D sass # only when the app uses SCSS
```

Install only the plugin. It includes the `styletyper` engine. Next.js 14 or
newer is a peer dependency.

## Setup

ESM:

```js
// next.config.mjs
import withStyletyper from "next-plugin-styletyper";

export default withStyletyper({
  /* your Next config */
});
```

CommonJS:

```js
// next.config.js
const { withStyletyper } = require("next-plugin-styletyper");

module.exports = withStyletyper({
  /* your Next config */
});
```

`nextConfig` may also be Next's `(phase, { defaultConfig }) => config` function.
The wrapper preserves either form.

```tsx
import styles from "./Button.module.scss";

styles.button;             // typed; F12 opens the selector
styles["button--primary"]; // Next keeps original class names
styles.buton;              // TypeScript error
```

No editor plugin is required.

## Behavior

- `next build` generates all declarations before Next compiles and typechecks.
- `next dev` updates declarations on module and shared-partial changes.
- Deleted stylesheets lose their generated files.
- Exactly one generator runs when Next evaluates config in multiple processes.
- `localsConvention` defaults to `asIs`, matching Next's runtime keys.

The integration runs through Next's awaited config rather than a webpack-only
hook, so the same setup works with Turbopack.

## Options

```js
export default withStyletyper(nextConfig, {
  src: "src",
  loadPaths: ["src/styles"],
});
```

| Option | Default | Purpose |
|---|---|---|
| `src` | first existing `app`, `src`, or `pages` | Directory to scan. A missing directory warns and skips in dev. |
| `localsConvention` | `asIs` | Runtime key convention to emit. Keep `asIs` for standard Next.js. |
| `loadPaths` | `[]` | Extra SCSS paths for bare `@use` imports. |
| `silenceDeprecations` | `[]` | Dart Sass deprecation IDs to silence. |

Dev watching uses recursive `fs.watch`: macOS and Windows, plus Linux kernel
5.14 or newer.

## Generated files

Generated declarations are compile-time only. Gitignore and regenerate them:

```gitignore
*.module.*.d.ts
*.module.*.d.ts.map
```

Runnable example: [`examples/nextjs-app`](https://github.com/cryptofelon/styletyper/tree/main/examples/nextjs-app).

## Other environments

- Vite: [`vite-plugin-styletyper`](https://www.npmjs.com/package/vite-plugin-styletyper)
- CLI or programmatic use: [`styletyper`](https://www.npmjs.com/package/styletyper)

## License

[MIT](https://github.com/cryptofelon/styletyper/blob/main/packages/next-plugin-styletyper/LICENSE)
