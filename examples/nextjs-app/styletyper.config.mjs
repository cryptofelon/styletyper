import { defineConfig } from "styletyper";

// Optional — this is what lets every `styletyper` script here run with no flags.
// `defineConfig` is just an identity helper for editor autocomplete.
export default defineConfig({
	src: "app", // the App Router lives in app/, not src/
	// Next's CSS Modules use css-loader's `asIs` convention — original class names
	// only, no camelCasing. Matching it here means the generated keys are EXACTLY
	// what Next exports at runtime: `styles["button--primary"]` is typed and real,
	// with no camelCase alias that would typecheck but be undefined in Next.
	localsConvention: "asIs",
	// Also settable: loadPaths, preludeFile (Vite's `additionalData` equivalent),
	// silenceDeprecations. This example shares SCSS via a relative `@use`.
});
