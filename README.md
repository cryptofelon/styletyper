# scss-dts

[![CI](https://github.com/AnterraGG/scss-dts/actions/workflows/ci.yml/badge.svg)](https://github.com/AnterraGG/scss-dts/actions/workflows/ci.yml)
<!-- Uncomment after the first npm publish (they 404 until then):
[![npm](https://img.shields.io/npm/v/%40anterra%2Fscss-dts?label=%40anterra%2Fscss-dts)](https://www.npmjs.com/package/@anterra/scss-dts)
[![npm](https://img.shields.io/npm/v/%40anterra%2Ftypescript-plugin-scss-dts?label=%40anterra%2Ftypescript-plugin-scss-dts)](https://www.npmjs.com/package/@anterra/typescript-plugin-scss-dts)
-->

**Type-safe SCSS modules for TypeScript.** Your `.scss` class names show up in
autocomplete. A typo'd, renamed, or deleted class becomes a compile-time error.
And Go-to-Definition jumps from `styles.button` straight into the `.scss` rule.

Works with **any Vite app** — React, Vue, Svelte, vanilla — via the Vite
plugin, and with **any TypeScript project at all** via the CLI. No framework
required, no framework assumed.

<!--
  The demo below is a self-contained animated SVG. It can be swapped for a real
  screen recording at any time: GitHub READMEs support drag-and-drop .mp4
  upload in the web editor, which hosts the video and inserts the link for you.
-->
<p align="center">
  <img src="./docs/assets/demo.svg" width="720" alt="Animated demo: typing styles. shows autocomplete of SCSS class names; a typo gets a red squiggle with a TypeScript error; F12 jumps to the .button rule in the .scss file">
</p>

```ts
import styles from "./Button.module.scss";

styles.button;        // ✅ autocompletes — the keys come from your .scss
styles.buttonPrimary; // ✅ `&--primary` works too (camelCase alias)
styles.buton;         // ❌ compile-time error — did you mean 'button'?
// F12 on `styles.button` → Button.module.scss, the `.button { … }` rule
```

## Why

- **Broken styles fail the build, not production.** Today a typo'd class name
  ships silently — the element just renders unstyled. With scss-dts it's a red
  squiggle in the editor and a failed typecheck in CI.
- **Refactor SCSS fearlessly.** Delete or rename a class and TypeScript lists
  every usage that just broke.
- **Zero hand-written declaration files.** The typings are generated from the
  SCSS itself, so they never drift from the real stylesheet.
- **Fast enough to run on every save.** Native compilers under the hood: Dart
  Sass (via `sass-embedded`, shipped as a native binary) and Lightning CSS
  (Rust).

## Quick start (Vite)

```sh
npm i -D @anterra/scss-dts @anterra/typescript-plugin-scss-dts
```

```ts
// vite.config.ts
import { scssDts } from "@anterra/scss-dts/vite";
import { defineConfig } from "vite";

export default defineConfig({ plugins: [scssDts()] });
```

```jsonc
// tsconfig.json
{
  "compilerOptions": {
    "plugins": [{ "name": "@anterra/typescript-plugin-scss-dts" }]
  }
}
```

Run `vite` — typings appear next to each `*.module.scss` and stay in sync on
save. Set your editor to the workspace TypeScript version so the tsserver
plugin loads.

## Quick start (no Vite — any TypeScript project)

```sh
npm i -D @anterra/scss-dts
npx scss-dts src            # one-shot: types for src/**/*.module.scss
npx scss-dts src --watch    # regenerate on save
```

Works for any TypeScript project — the CLI never loads Vite.

## The two packages

| Package | What it is | You need it when |
|---|---|---|
| [`@anterra/scss-dts`](./packages/scss-dts) | The **generator**: programmatic API + `scss-dts` CLI + Vite plugin (`@anterra/scss-dts/vite`). Emits `X.module.scss.d.ts` (typed class keys) and `X.module.scss.d.ts.map` (declaration source map). | Always — this produces the typings. |
| [`@anterra/typescript-plugin-scss-dts`](./packages/typescript-plugin-scss-dts) | A **tsserver plugin**: makes "Go to Definition" follow the `.d.ts.map` into the `.scss` (TypeScript won't navigate to a non-script extension on its own). | Optional, editor-only — types/autocomplete/CI work without it. |

```
X.module.scss ──(scss-dts: sass-embedded → Lightning CSS)──► X.module.scss.d.ts
                                                             X.module.scss.d.ts.map
                                                                      │
   editor F12 on styles.foo ◄──(typescript-plugin-scss-dts)──────────┘
```

## The contract between the two packages

The packages **never import each other**. They are coupled solely by the file
convention the generator emits and the tsserver plugin consumes:

- `X.module.scss.d.ts` — sibling of the `.scss`; default export object +
  `export const` per valid-identifier class; ends with
  `//# sourceMappingURL=X.module.scss.d.ts.map`.
- `X.module.scss.d.ts.map` — source map v3; `sources: ["X.module.scss"]`
  (relative to the map's directory); one segment per emitted class identifier
  pointing at the class's selector position in the SCSS.

That contract is pinned by an integration test
([`packages/typescript-plugin-scss-dts/test/contract.test.ts`](./packages/typescript-plugin-scss-dts/test/contract.test.ts))
that generates real files with `@anterra/scss-dts` and asserts the plugin's
remapping lands on the right `.scss` selector. Either package can be adopted,
upgraded, or replaced independently as long as the files keep this shape.

## Examples

- [`examples/vite-app`](./examples/vite-app) — Vite + vanilla TS, plugin +
  tsserver plugin, committed generated typings.
- [`examples/cli-only`](./examples/cli-only) — the zero-Vite path: CLI scripts +
  tsserver plugin only.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

[MIT](./LICENSE) © Anterra
