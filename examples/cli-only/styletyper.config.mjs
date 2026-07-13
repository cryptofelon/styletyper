import { defineConfig } from "styletyper";

// Persistent defaults for every `styletyper` run in this project — CLI flags
// still override. This example opts into camelCase aliases (`cardFeatured`
// for `&--featured`); match whatever convention YOUR bundler is configured
// with, or delete this file to type original class names only (the default).
export default defineConfig({
	localsConvention: "camelCase",
});
