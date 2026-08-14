# typescript-plugin-styletyper

> Retired before release. This package is not published.

A TypeScript language-service plugin is unnecessary for styletyper's core
navigation. tsserver follows the generated declaration maps from
`styles.button` to CSS, SCSS, and indented-Sass selectors without a
`tsconfig.json` plugin entry or editor-specific setup.

## Why it was retired

The original implementation assumed tsserver would not follow a declaration
map into `.scss`. The real-tsserver integration test now verifies navigation
into `.scss`, `.css`, `.sass`, and an imported SCSS partial. The map contract
also deliberately omits `sourcesContent`, because TypeScript refuses to follow
declaration maps that inline source content.

- [`tsserver.integration.test.ts`](https://github.com/cryptofelon/styletyper/blob/main/packages/styletyper/test/tsserver.integration.test.ts)
- [`map-contract.test.ts`](https://github.com/cryptofelon/styletyper/blob/main/packages/styletyper/test/map-contract.test.ts)

## Why the code remains

The reference plugin remaps a definition from `X.module.scss.d.ts`, through its
sibling `X.module.scss.d.ts.map`, to the stylesheet. Its tests continue to pin
that implementation and the generated-file contract, even though normal
styletyper users do not load the plugin.

[happy-css-modules](https://github.com/mizdra/happy-css-modules) demonstrated the
native declaration-map approach before styletyper adopted it.

## License

[MIT](./LICENSE)
