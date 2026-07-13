# next-plugin-styletyper

## 0.2.1

### Patch Changes

- c4d9f51: docs: README polish + cross-references
- Updated dependencies [c4d9f51]
- Updated dependencies [6390d7b]
  - styletyper@0.4.0

## 0.2.0

### Minor Changes

- c51a3f3: No more startup crashes, stale types, or double work in `next dev`:

  - **No crash on a missing scan directory**: pages-router and `src/`-layout projects previously crashed `next dev` with ENOENT under the default options. The scan dir is now auto-detected (`app/`, then `src/`, then `pages/`), an explicitly configured missing dir warns instead of throwing, and the watcher is guarded.
  - **Editing a partial regenerates dependents**: changes to non-module stylesheets (`_vars.scss` etc.) recheck every module (the content cache keeps this cheap).
  - **Deletion cleanup**: removing a stylesheet removes its generated typings (live in dev, and orphans are swept at startup), so dead imports fail the typecheck.
  - **Watch batches are serialized** — rapid double-saves can no longer race an older compile's output over a newer one.
  - **Single-process generation**: `next dev` evaluates the config in more than one process; only the first now scans, generates, and watches (the rest skip), halving startup and steady-state cost.
  - Concurrent config evaluations now await the same generation run, so types are guaranteed in place before Next compiles for every caller.
  - **Dual ESM + CJS**: works from CJS `next.config.js` on every supported Node — no more `ERR_REQUIRE_ESM`.

### Patch Changes

- Updated dependencies [c51a3f3]
  - styletyper@0.3.0

## 0.1.0

### Minor Changes

- 3d39b72: New package: a Next.js plugin for styletyper. `withStyletyper(nextConfig)` in
  `next.config` generates a typed `.d.ts` (+ `.d.ts.map`) next to every
  `*.module.{scss,css,sass}` — for the whole app on `next build` and live on save in
  `next dev`. Runs in-process via the styletyper engine (no CLI, no extra process),
  hooks Next's awaited async config so it works with both webpack and Turbopack, and
  defaults `localsConvention` to `asIs` so the keys match Next's CSS Modules runtime.
