---
"next-plugin-styletyper": minor
---

No more startup crashes, stale types, or double work in `next dev`:

- **No crash on a missing scan directory**: pages-router and `src/`-layout projects previously crashed `next dev` with ENOENT under the default options. The scan dir is now auto-detected (`app/`, then `src/`, then `pages/`), an explicitly configured missing dir warns instead of throwing, and the watcher is guarded.
- **Editing a partial regenerates dependents**: changes to non-module stylesheets (`_vars.scss` etc.) recheck every module (the content cache keeps this cheap).
- **Deletion cleanup**: removing a stylesheet removes its generated typings (live in dev, and orphans are swept at startup), so dead imports fail the typecheck.
- **Watch batches are serialized** — rapid double-saves can no longer race an older compile's output over a newer one.
- **Single-process generation**: `next dev` evaluates the config in more than one process; only the first now scans, generates, and watches (the rest skip), halving startup and steady-state cost.
- Concurrent config evaluations now await the same generation run, so types are guaranteed in place before Next compiles for every caller.
- **Dual ESM + CJS**: works from CJS `next.config.js` on every supported Node — no more `ERR_REQUIRE_ESM`.
