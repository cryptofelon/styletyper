# next-plugin-styletyper

## 0.1.0

### Minor Changes

- 3d39b72: New package: a Next.js plugin for styletyper. `withStyletyper(nextConfig)` in
  `next.config` generates a typed `.d.ts` (+ `.d.ts.map`) next to every
  `*.module.{scss,css,sass}` — for the whole app on `next build` and live on save in
  `next dev`. Runs in-process via the styletyper engine (no CLI, no extra process),
  hooks Next's awaited async config so it works with both webpack and Turbopack, and
  defaults `localsConvention` to `asIs` so the keys match Next's CSS Modules runtime.
