import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import styletyper from "vite-plugin-styletyper";

// The design-token folder. Absolute on purpose: Sass resolves relative load
// paths against process.cwd(), which changes with how Vite is launched.
const stylesDir = fileURLToPath(new URL("src/styles", import.meta.url));

export default defineConfig({
	css: {
		preprocessorOptions: {
			scss: {
				// Bare specifiers: `@use "tokens"` / `@use "mixins"` resolve into
				// src/styles from any stylesheet, however deeply nested. styletyper
				// passes the same load paths to its own Sass compile, so the bare
				// specifiers resolve identically during type generation.
				loadPaths: [stylesDir],
				// Prepended to every .scss compile — no stylesheet ever writes the
				// tokens import. styletyper (vite-plugin-styletyper 0.2.0+) replays
				// this exact prelude into type generation; without the replay every
				// module would fail to compile there ("Undefined variable $accent")
				// and no types could be generated.
				additionalData: '@use "tokens" as *;',
			},
		},
		// camelCase aliases at runtime (Vite exports them alongside the original
		// kebab/BEM keys) — styletyper mirrors this, so `styles.cardFeatured` is
		// typed AND real. Runtime and types always agree because both read the
		// same line.
		modules: { localsConvention: "camelCase" },
	},
	// zero config — styletyper reads loadPaths, additionalData, and
	// localsConvention from this file.
	plugins: [react(), styletyper()],
});
