import { defineConfig } from "tsdown";

// Two entries, one core:
//   - index.ts → the programmatic API (generate/extract/scan).
//   - cli.ts   → the `styletyper` bin.
// ESM only. tsdown auto-externalizes `dependencies` (sass-embedded,
// lightningcss, sourcemap-codec), so nothing is bundled. The Vite plugin lives
// in the separate `vite-plugin-styletyper` package.
export default defineConfig({
	outExtensions: () => ({ js: ".js" }),
	entry: ["src/index.ts", "src/cli.ts"],
	format: ["esm"],
	platform: "node",
	target: "node20",
	dts: true,
	sourcemap: true,
	clean: true,
});
