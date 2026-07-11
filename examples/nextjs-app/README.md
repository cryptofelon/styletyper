# Example: Next.js (via the CLI)

Next.js has first-class CSS Modules but no built-in **types** for them —
`styles.button` is `any`, and a typo fails silently. `styletyper` fills that gap:
run its CLI in Next's `dev` / `build` lifecycle and every `*.module.{scss,css}`
gets a typed sibling `.d.ts` (+ `.d.ts.map` for native Go to Definition). No Vite,
no webpack plugin, nothing in `next.config`.

This example is deliberately light — no `next` / `react` install — so it stays
fast in CI. The typed-styles mechanics are identical to a real app; the wiring you
copy into one is below.

## What's here

- **`styletyper.config.mjs`** — the point of this example. It sets `src: "app"`
  and a shared **`preludeFile`**, so every `.scss` can use `$brand` / `$radius`
  with no `@use` (the CLI equivalent of Vite's `additionalData`). Put it here once
  instead of repeating flags in every script.
- **`app/Button.module.scss`** — uses `$brand` from the prelude; its
  `Button.module.scss.d.ts(.map)` is committed so the typed import in
  `app/verify.ts` is visible right here on GitHub.
- **`app/Badge.module.css`** — a plain CSS module beside the SCSS one (mix
  freely); compiled without the prelude, since `preludeFile` is SCSS-only.

## Wire it into a real Next.js project

Add the CLI to the `dev` and `build` lifecycles — generate once up front, and run
a watcher alongside `next dev` so saving a stylesheet refreshes its types:

```jsonc
// package.json
{
  "scripts": {
    "predev": "styletyper",              // one-shot before dev
    "dev": "styletyper --watch & next dev",
    "prebuild": "styletyper",            // one-shot before the production build
    "build": "next build"
  }
}
```

(Use [`concurrently`](https://www.npmjs.com/package/concurrently) or
`npm-run-all` instead of `&` if you want clean cross-platform process handling.)
With `styletyper.config.mjs` present, every `styletyper` invocation above needs no
flags. **Gitignore** the generated `.d.ts` / `.d.ts.map` (`*.module.*.d.ts` +
`*.module.*.d.ts.map`) — the `prebuild`/`predev` steps regenerate them, so
there's no need to commit them. (This example commits them only so they're
browsable on GitHub.)

## Run this example

```sh
pnpm install && pnpm build                   # from the repo root (builds the packages)
pnpm --filter example-nextjs-app gen         # regenerate the typings (uses the config)
pnpm --filter example-nextjs-app typecheck   # tsc sees the .module.scss/.css imports typed
```
