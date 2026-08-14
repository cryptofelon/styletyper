# typescript-plugin-styletyper

> Retired before release. This package is not published.

styletyper's generated declaration maps already give every tsserver editor
native Go to Definition from `styles.button` to the stylesheet. No TypeScript
language-service plugin, `tsconfig.json` entry, or workspace TypeScript switch
is required.

## Why the code remains

The original implementation assumed tsserver would not follow a declaration
map into `.scss`. That assumption was wrong. tsserver accepts any mapped source
extension; it rejects maps that inline `sourcesContent`. styletyper stopped
inlining source content and now verifies native navigation with a real tsserver
integration test:

- [`tsserver.integration.test.ts`](https://github.com/cryptofelon/styletyper/blob/main/packages/styletyper/test/tsserver.integration.test.ts)
- [`map-contract.test.ts`](https://github.com/cryptofelon/styletyper/blob/main/packages/styletyper/test/map-contract.test.ts)

The retained reference plugin remaps definitions from
`X.module.scss.d.ts` through `X.module.scss.d.ts.map` to the stylesheet. Its
tests keep the implementation and file contract honest. The reserved package
name may later hold opt-in editor features such as rename, references, or
unused-class diagnostics; those do not belong in the generator.

Credit: [happy-css-modules](https://github.com/mizdra/happy-css-modules) proved
the native declaration-map path earlier.

## License

[MIT](./LICENSE)
