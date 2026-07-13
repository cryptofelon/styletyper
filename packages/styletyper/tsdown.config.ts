import { defineConfig } from "tsdown";

// Two entries, one core:
//   - index.ts → the programmatic API (generate/extract/scan). Dual ESM+CJS so
//     CJS-loaded configs (a `require()`d next.config.js chain) can consume it
//     on every Node >= 20 — no ERR_REQUIRE_ESM.
//   - cli.ts   → the `styletyper` bin. ESM only (top-level await; executed
//     directly by node, never require()d).
// tsdown auto-externalizes `dependencies` (sass-embedded, lightningcss,
// sourcemap-codec), so nothing is bundled. The Vite plugin lives in the
// separate `vite-plugin-styletyper` package.
export default defineConfig([
	{
		entry: ["src/index.ts"],
		format: ["esm", "cjs"],
		outExtensions: (ctx) => ({ js: ctx.format === "cjs" ? ".cjs" : ".js" }),
		platform: "node",
		target: "node20",
		dts: true,
		sourcemap: true,
		clean: true,
	},
	{
		entry: ["src/cli.ts"],
		format: ["esm"],
		outExtensions: () => ({ js: ".js" }),
		platform: "node",
		target: "node20",
		dts: false,
		sourcemap: true,
		clean: false, // keep the index build's output
	},
]);
