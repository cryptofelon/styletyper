# vite-plugin-styletyper

## 0.2.2

### Patch Changes

- 8e8f945: Fail an otherwise-successful Vite production build when any CSS Module cannot generate its declaration pair. Vite's own CSS errors remain authoritative for imported stylesheets.

## 0.2.1

### Patch Changes

- c4d9f51: docs: README polish + cross-references
- Updated dependencies [c4d9f51]
- Updated dependencies [6390d7b]
  - styletyper@0.4.0

## 0.2.0

### Minor Changes

- c51a3f3: Types that never lie, and generation that can't take your build down:

  - **`additionalData` is honored**: `css.preprocessorOptions.scss.additionalData` (string form) is injected into type generation, so projects using a global vars/mixins prelude generate correctly instead of failing the build. A new `prelude` option overrides it (and covers the function form, which is warned about).
  - **Sound default keys**: with no `css.modules.localsConvention` in your Vite config, generated keys are the original class names only — exactly what Vite exports at runtime. Previously the default emitted camelCase aliases that were `undefined` at runtime. Configured conventions are mirrored automatically, as before.
  - **Generation errors no longer fail your build**: a broken stylesheet gets Vite's own error, not ours.
  - **Upfront generation**: `vite build` types every module stylesheet under the root (imported or not); the dev server does the same in the background at startup, and new files are typed on creation, not first import.
  - **Deletion cleanup**: removing a stylesheet removes its generated typings, so dead imports fail the typecheck.
  - `enabledMode` now matches Vite's actual mode (not the command) and the plugin is enabled in every mode by default.
  - The dev-server content cache is saved incrementally, so a killed session keeps its warm cache.
  - **Dual ESM + CJS** output.

### Patch Changes

- Updated dependencies [c51a3f3]
  - styletyper@0.3.0

## 0.1.1

### Patch Changes

- Updated dependencies [a3fbbac]
- Updated dependencies [1fd2417]
  - styletyper@0.2.0
