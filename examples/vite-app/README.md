# Vite example

Minimal vanilla TypeScript integration.

- `vite.config.ts` adds `vite-plugin-styletyper` and sets
  `css.modules.localsConvention: "camelCase"`.
- The plugin reads that Vite setting, types every module, and updates generated
  files on save.
- `src/Button.module.scss.d.ts` is committed only to make the output browsable
  on GitHub. Real apps should gitignore generated declarations.

```sh
pnpm install        # repository root
pnpm build
pnpm --filter example-vite-app dev
```

Open `src/main.ts`: `styles.button` autocompletes, missing classes fail
TypeScript, and Go to Definition opens `Button.module.scss` without an editor
plugin.
