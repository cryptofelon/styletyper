import { defineConfig } from "tsdown";

// One entry: the Vite plugin. ESM only. tsdown auto-externalizes `dependencies`
// (styletyper) and the `vite` peer, so nothing is bundled.
export default defineConfig({
	outExtensions: () => ({ js: ".js" }),
	entry: ["src/index.ts"],
	format: ["esm"],
	platform: "node",
	target: "node20",
	dts: true,
	sourcemap: true,
	clean: true,
});
