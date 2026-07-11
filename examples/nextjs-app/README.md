# Example: Next.js (via the CLI)

A real, runnable Next.js App Router app. Next has first-class CSS Modules but no
**types** for them — `styles.button` is `any`, and a typo fails silently.
`styletyper` fills that gap from the CLI: run it in Next's `dev` / `build`
lifecycle and every `*.module.{scss,css}` gets a typed sibling `.d.ts` (+
`.d.ts.map` for native Go to Definition). No Vite, no webpack plugin, nothing in
`next.config`.

## Run it

```sh
pnpm install                          # from the repo root (once)
pnpm --filter example-nextjs-app dev  # → http://localhost:3000
```

`dev` runs two things with [`concurrently`](https://www.npmjs.com/package/concurrently):
`styletyper --watch` (regenerates types on save) and `next dev`. Open the page,
then **edit `app/Button.module.scss`** — add a class or rename `&--primary`. The
`.d.ts` updates on save, so `styles.*` autocompletes in `app/Button.tsx` and a
typo is a red squiggle. F12 on `styles.button` jumps to the selector in the
`.scss` (tsserver follows the generated `.d.ts.map` — no editor plugin).

## How it's wired

- **`package.json`** — `predev` / `prebuild` run a one-shot `styletyper` before
  `next dev` / `next build`; `dev` also runs the watcher alongside the server.
- **`styletyper.config.mjs`** — sets `src: "app"` so every `styletyper` invocation
  needs no flags. (It's optional; this is the natural home for load paths, a
  shared prelude, etc.)
- **`app/Button.module.scss`** pulls shared variables via a **relative `@use`**
  (`app/styles/_vars.scss`), which resolves natively in both Next's Sass compile
  and styletyper — so no load-path or prelude config is needed anywhere.
- **`app/Badge.module.css`** is a plain CSS module beside the SCSS one — mix
  freely.

## Notes

- Uses the `sass` package (Next's requirement for `.scss`); styletyper uses its
  own bundled `sass-embedded` for the type generation.
- The generated `.d.ts` / `.d.ts.map` are **committed here only so they're
  browsable on GitHub**. In a real project, gitignore them (`*.module.*.d.ts` +
  `*.module.*.d.ts.map`) and let `predev` / `prebuild` regenerate them.
