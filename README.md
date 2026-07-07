# scss-dts

**Typed SCSS/CSS modules for TypeScript** — generated `.d.ts` + `.d.ts.map`
next to every `*.module.scss`, plus editor go-to-definition straight into the
`.scss` selector.

```ts
import styles from "./Button.module.scss";

styles.button;        // ✅ typed — autocompletes
styles.buttonPrimary; // ✅ `&--primary`, camelCase alias
styles.buton;         // ❌ compile-time error
// F12 on `styles.button` → Button.module.scss, the `.button { … }` rule
```

Built on **sass-embedded** (SCSS → CSS, Rust) and **Lightning CSS** (CSS-modules
class extraction, Rust) — fast enough to run on every save and on every build.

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

## Quick start (no Vite)

```sh
npm i -D @anterra/scss-dts
npx scss-dts src            # one-shot: types for src/**/*.module.scss
npx scss-dts src --watch    # regenerate on save
```

Works for any TypeScript project — the CLI never loads Vite.

## Examples

- [`examples/vite-app`](./examples/vite-app) — Vite + vanilla TS, plugin +
  tsserver plugin, committed generated typings.
- [`examples/cli-only`](./examples/cli-only) — the zero-Vite path: CLI scripts +
  tsserver plugin only.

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

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

[MIT](./LICENSE) © Anterra
