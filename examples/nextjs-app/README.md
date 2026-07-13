# Example: Next.js (plugin)

A real, runnable Next.js App Router app. Next has first-class CSS Modules but no
**types** for them — `styles.button` is `any`, and a typo fails silently.
[`next-plugin-styletyper`](../../packages/next-plugin-styletyper) fills that gap:
one line in `next.config`, and every `*.module.{scss,css,sass}` gets a typed sibling
`.d.ts` (+ `.d.ts.map` for native Go to Definition) — for the whole app on
`next build`, and live on save in `next dev`. No CLI, no extra process; it runs
in-process and works with both webpack and Turbopack.

## Run it

```sh
pnpm install                          # from the repo root (once)
pnpm --filter example-nextjs-app dev  # → http://localhost:3000
```

Open the page, then **edit `app/Button.module.scss`** — add a class or rename
`&--primary`. The `.d.ts` updates on save, so `styles.*` autocompletes in
`app/Button.tsx` and a typo is a red squiggle. F12 on `styles.button` jumps to the
selector in the `.scss` (tsserver follows the `.d.ts.map` — no editor plugin).

## How it's wired

- **`next.config.mjs`** — the whole setup:

  ```js
  import withStyletyper from "next-plugin-styletyper";
  export default withStyletyper(nextConfig);
  ```

  `localsConvention` defaults to **`asIs`** so the generated keys match Next's
  CSS Modules exactly (Next doesn't camelCase — `styles["button--primary"]` is
  typed and real, with no camelCase alias that would typecheck but be `undefined`
  at runtime). Pass `{ src, loadPaths, localsConvention, … }` to override.
- **`app/Button.module.scss`** pulls shared variables via a **relative `@use`**
  (`app/styles/_vars.scss`), which resolves natively in both Next's Sass compile
  and styletyper — so no load-path or prelude config is needed.
- **`app/Badge.module.css`** is a plain CSS module beside the SCSS one — mix
  freely.

## Notes

- Uses the `sass` package (Next's requirement for `.scss`); styletyper uses its
  own bundled `sass-embedded` for the type generation.
- The generated `.d.ts` / `.d.ts.map` are **committed here only so they're
  browsable on GitHub**. In a real project, gitignore them (`*.module.*.d.ts` +
  `*.module.*.d.ts.map`) — the plugin regenerates them on `dev` and `build`.
