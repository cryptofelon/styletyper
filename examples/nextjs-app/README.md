# Next.js example

Runnable App Router integration using `next-plugin-styletyper`. One wrapper in
`next.config.mjs` generates typed siblings for every CSS, SCSS, or indented-Sass
module in dev and build. It works with webpack and Turbopack without a separate
CLI process.

```sh
pnpm install                           # repository root
pnpm --filter example-nextjs-app dev   # http://localhost:3000
```

Edit `app/Button.module.scss`. The declaration updates, missing classes fail
TypeScript, and Go to Definition opens the selector.

## Wiring

```js
import withStyletyper from "next-plugin-styletyper";

export default withStyletyper(nextConfig);
```

- Next keeps original CSS Module names, so `asIs` is the sound default:
  `styles["button--primary"]` exists; an invented camelCase alias does not.
- `Button.module.scss` uses a relative `@use`; no load path is needed.
- `Badge.module.css` shows plain CSS and SCSS modules side by side.
- `sass` remains Next's SCSS compiler. styletyper uses its own
  `sass-embedded` dependency for declaration generation.

Generated declarations are committed only for inspection on GitHub. Real apps
should gitignore `*.module.*.d.ts` and `*.module.*.d.ts.map`.
