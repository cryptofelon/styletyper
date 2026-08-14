# Vite example

A minimal vanilla TypeScript app using `vite-plugin-styletyper`.

[`vite.config.ts`](./vite.config.ts) registers the plugin and sets
`css.modules.localsConvention: "camelCase"`. Vite exposes camelCase aliases at
runtime, and the plugin reads the same setting when generating types. Without
that setting, both Vite and styletyper use original class names instead.

[`src/main.ts`](./src/main.ts) demonstrates both shapes: `styles.buttonPrimary`
is the camelCase alias for a nested `&--primary` selector, while
`styles["button-lg"]` uses an original kebab-case key. Autocomplete and missing
class errors come from the generated declaration; Go to Definition follows its
map back to the SCSS selector without an editor plugin.

## Run

```sh
pnpm install        # repository root
pnpm build
pnpm --filter example-vite-app dev
```

The generated `Button.module.scss.d.ts` and map are committed here so their
output is visible on GitHub. Applications can gitignore those artifacts and let
the plugin regenerate them during dev and build.

See the [`vite-plugin-styletyper` guide](../../packages/vite-plugin-styletyper/README.md)
for setup, defaults, options, and build behavior.
