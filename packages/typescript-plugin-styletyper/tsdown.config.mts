import { defineConfig } from "tsdown";

// A TypeScript language-service plugin: tsserver `require()`s it, so it must be
// CommonJS. The sourcemap-codec decoder is a devDependency (not a dependency), so
// tsdown BUNDLES it — the plugin ships as a single self-contained `.js` with no
// runtime deps to resolve inside the editor's tsserver process. `typescript`
// itself is a type-only import (the tsserver host provides the runtime), hence
// the peer dependency.
export default defineConfig({
	outExtensions: () => ({ js: ".js", dts: ".d.ts" }),
	entry: ["src/index.ts"],
	format: ["cjs"],
	deps: {
		onlyBundle: false,
	},
	platform: "node",
	target: "node20",
	dts: true,
	clean: true,
});
