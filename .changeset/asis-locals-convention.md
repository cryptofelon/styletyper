---
"styletyper": minor
---

Add `localsConvention: "asIs"` — emit only the original class names, with no
camelCase alias. This completes the css-loader `localsConvention` mirror (`asIs`
is css-loader's own default) and is what **Next.js** exports at runtime, so
setting it for Next makes the generated keys match Next's CSS Modules exactly
(the default `camelCase` adds aliases that typecheck but are `undefined` in Next).
The `examples/nextjs-app` example now uses it.
