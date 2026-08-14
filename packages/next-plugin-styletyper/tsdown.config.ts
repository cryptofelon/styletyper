import { defineConfig } from "tsdown";

// One entry: the Next config wrapper. Dual ESM+CJS so a `require()`d
// next.config.js works on every Node >= 20 — no ERR_REQUIRE_ESM — alongside
// next.config.mjs. tsdown auto-externalizes `dependencies` (styletyper) and
// the `next` peer, so nothing is bundled.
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
