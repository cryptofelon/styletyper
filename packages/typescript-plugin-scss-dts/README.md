# @anterra/typescript-plugin-scss-dts

Makes **"Go to Definition"** work for your styles — F12 on a CSS-module class
member lands on the real `.scss` rule, not a generated `.d.ts`.

It's a tiny TypeScript **language-service plugin**:

```ts
import styles from "./Chip.module.scss";
styles.tooltip; // F12 → Chip.module.scss, the `.tooltip { … }` rule
```

## Why it's needed

TypeScript follows declaration source maps (`.d.ts.map`) for Go-to-Definition
**only when the mapped source has a recognized script extension** (`.ts`,
`.tsx`, `.js`, …). It refuses to navigate to a `.scss`. So the `.d.ts.map` files
emitted by
[`@anterra/scss-dts`](https://github.com/AnterraGG/scss-dts/tree/main/packages/scss-dts)
are correct, but TS won't follow them on its own. Without this plugin, F12 stops
at the generated `*.module.scss.d.ts` (you still get types + autocomplete, just
not the jump).

This plugin closes that one gap: when a definition lands in a
`*.module.scss.d.ts`, it reads the sibling `.d.ts.map`, remaps the position to
the `.scss`, and returns that. It **consumes the maps `@anterra/scss-dts`
already emits** — no sass, no CSS parsing, and the source-map decoder is bundled
(zero runtime dependencies).

It's **editor-only**. Types, autocomplete, type-checking in CI, and AI agents
all keep using the real `.d.ts` — this only improves the click-through.

## Install

```sh
npm i -D @anterra/typescript-plugin-scss-dts   # pnpm add -D / yarn add -D
```

## Usage

1. Register it in your `tsconfig.json`:

   ```jsonc
   {
     "compilerOptions": {
       "plugins": [{ "name": "@anterra/typescript-plugin-scss-dts" }]
     }
   }
   ```

2. Make your editor use the **workspace TypeScript version**. In VS Code: open a
   `.ts`/`.tsx` file → command palette → "TypeScript: Select TypeScript Version"
   → "Use Workspace Version". Language-service plugins run inside `tsserver`, so
   they only take effect with the project's own TypeScript, not an editor's
   bundled copy.

3. Generate the typings with `@anterra/scss-dts` (Vite plugin, CLI, or the
   programmatic API) so the `X.module.scss.d.ts` + `X.module.scss.d.ts.map`
   files exist next to your stylesheets.

## Behavior details

- A class member (`styles.tooltip`, or the named export `tooltip`) jumps to the
  exact `.tooltip` selector — including nested/BEM selectors (`&__title`), which
  the generator resolves through sass's own source map.
- The aggregate `styles` const / default export / import specifier jumps to the
  top of the `.scss` file (there is no single class to target).
- A `*.module.scss.d.ts` without a sibling `.map`, or with a malformed one, is
  passed through untouched.
- Files are cached keyed by mtime with a bounded LRU, so a long-lived tsserver
  session stays fast and never grows without limit.

## License

[MIT](./LICENSE)
