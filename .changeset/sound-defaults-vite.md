---
"vite-plugin-styletyper": minor
---

Types that never lie, and generation that can't take your build down:

- **`additionalData` is honored**: `css.preprocessorOptions.scss.additionalData` (string form) is injected into type generation, so projects using a global vars/mixins prelude generate correctly instead of failing the build. A new `prelude` option overrides it (and covers the function form, which is warned about).
- **Sound default keys**: with no `css.modules.localsConvention` in your Vite config, generated keys are the original class names only — exactly what Vite exports at runtime. Previously the default emitted camelCase aliases that were `undefined` at runtime. Configured conventions are mirrored automatically, as before.
- **Generation errors no longer fail your build**: a broken stylesheet gets Vite's own error, not ours.
- **Upfront generation**: `vite build` types every module stylesheet under the root (imported or not); the dev server does the same in the background at startup, and new files are typed on creation, not first import.
- **Deletion cleanup**: removing a stylesheet removes its generated typings, so dead imports fail the typecheck.
- `enabledMode` now matches Vite's actual mode (not the command) and the plugin is enabled in every mode by default.
- The dev-server content cache is saved incrementally, so a killed session keeps its warm cache.
- **Dual ESM + CJS** output.
