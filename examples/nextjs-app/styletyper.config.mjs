import { defineConfig } from "styletyper";

// Optional — this is what lets every `styletyper` script here run with no flags.
// `defineConfig` is just an identity helper for editor autocomplete.
export default defineConfig({
	src: "app", // the App Router lives in app/, not src/
	// Also settable here: loadPaths, preludeFile (Vite's `additionalData`
	// equivalent), localsConvention, silenceDeprecations. This example shares SCSS
	// via a relative `@use`, so it needs none of them.
});
