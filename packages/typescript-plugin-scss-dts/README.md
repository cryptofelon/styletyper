# @anterra/typescript-plugin-scss-dts

> **Status: retired before its first release — not published to npm.**
>
> Go-to-Definition on CSS-module classes works **natively** in every tsserver
> editor with the files `@anterra/scss-dts` generates. No plugin, no
> `tsconfig.json` `plugins` entry, no "use workspace TypeScript version" step.
> This package's remapping is therefore unnecessary, and it is kept in-repo
> (code + tests) only as reference. The name is reserved for a possible future
> **editor suite** (rename, find-all-references, unused-class diagnostics) —
> a separate opt-in package that would never add weight to the generator.

## Why it existed, and why it's retired

This plugin was built on the belief that TypeScript follows declaration source
maps (`.d.ts.map`) for Go-to-Definition only when the mapped source has a
recognized script extension (`.ts`, `.tsx`, …) and refuses to navigate to a
`.scss`. **That belief was wrong.** tsserver follows `.d.ts.map` files into any
file type — including `.scss` — with one documented-in-code exception: it
refuses maps that inline `sourcesContent` (`services/sourcemaps.ts` in the
TypeScript repo returns `undefined` for them).

`@anterra/scss-dts` used to inline `sourcesContent` into its maps, which
silently disabled the native path and made this plugin look necessary. The
generator no longer inlines it, and native navigation is pinned by a
real-tsserver integration test:
[`packages/scss-dts/test/tsserver.integration.test.ts`](https://github.com/AnterraGG/scss-dts/blob/main/packages/scss-dts/test/tsserver.integration.test.ts).

Credit where due: [happy-css-modules](https://github.com/mizdra/happy-css-modules)
proved the native declaration-map path in production years before we did.

## What the code does (for reference)

A TypeScript language-service plugin that intercepts definition results landing
in a `*.module.scss.d.ts`, reads the sibling `.d.ts.map`, remaps the position
to the `.scss`, and returns that. It consumes exactly the file contract the
generator emits — that contract is pinned by
[`packages/scss-dts/test/map-contract.test.ts`](https://github.com/AnterraGG/scss-dts/blob/main/packages/scss-dts/test/map-contract.test.ts):

- `X.module.scss.d.ts` — sibling of the `.scss`; default export object +
  `export const` per valid-identifier class; ends with
  `//# sourceMappingURL=X.module.scss.d.ts.map`.
- `X.module.scss.d.ts.map` — source map v3; `sources: ["X.module.scss"]`
  (relative to the map's directory); **no inlined `sourcesContent`**; one
  segment per emitted class identifier pointing at the class's selector
  position in the SCSS.

Its unit and contract tests still run in CI so the reference implementation
stays honest.

## License

[MIT](./LICENSE)
