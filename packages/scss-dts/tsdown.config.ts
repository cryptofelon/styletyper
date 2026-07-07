import { defineConfig } from "tsdown";

// Three entries, one core:
//   - index.ts → the programmatic API (generate/extract/scan) — never touches vite.
//   - vite.ts  → the Vite plugin (`@anterra/scss-dts/vite`).
//   - cli.ts   → the `scss-dts` bin.
// ESM only. tsdown auto-externalizes `dependencies` + `peerDependencies`
// (sass-embedded, lightningcss, sourcemap-codec, and the optional `vite` peer),
// so nothing is bundled — the CLI and core paths never load vite.
export default defineConfig({
	outExtensions: () => ({ js: ".js" }),
	entry: ["src/index.ts", "src/vite.ts", "src/cli.ts"],
	format: ["esm"],
	platform: "node",
	target: "node20",
	dts: true,
	sourcemap: true,
	clean: true,
});
