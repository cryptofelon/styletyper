import { defineConfig } from "tsdown";

// One entry: the Vite plugin. Dual ESM+CJS — a `require()`d vite.config chain
// (CJS configs still exist in the wild, and Vitest/other tools load configs
// through CJS hosts too) must be able to load the plugin without
// ERR_REQUIRE_ESM. The `styletyper` core is dual for the same reason, so the
// CJS build's `require("styletyper")` resolves. tsdown auto-externalizes
// `dependencies` (styletyper) and the `vite` peer, so nothing is bundled.
export default defineConfig({
	entry: ["src/index.ts"],
	format: ["esm", "cjs"],
	outExtensions: (ctx) => ({ js: ctx.format === "cjs" ? ".cjs" : ".js" }),
	outputOptions: {
		exports: "named",
	},
	platform: "node",
	target: "node20",
	dts: true,
	sourcemap: true,
	clean: true,
});
