import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ResolvedConfig } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { disposeCompiler } from "styletyper";
import styletyperDefault, { styletyper } from "../src/index";

// Own tmp dir + fixture (NOT the shared test/fixtures one) so this file can't race
// core.test.ts on the same generated .d.ts when vitest runs files in parallel.
let dir: string;
let scss: string;
let dtsFile: string;
let scssMap: string;

// Minimal ResolvedConfig stub — the plugin only reads root/command/css.
const cfg = (over: Partial<ResolvedConfig> = {}): ResolvedConfig =>
	({
		root: dir,
		command: "serve",
		css: {},
		...over,
	}) as unknown as ResolvedConfig;

// Hooks are typed as Vite ObjectHooks; at runtime they're plain methods on the
// returned object (they close over plugin state, no `this`), so call directly.
function hooks(plugin: ReturnType<typeof styletyper>) {
	return plugin as unknown as {
		configResolved: (c: ResolvedConfig) => void | Promise<void>;
		transform: (code: string, id: string) => Promise<unknown>;
		buildEnd: () => Promise<void>;
	};
}

beforeAll(() => {
	dir = mkdtempSync(path.join(tmpdir(), "styletyper-plugin-"));
	scss = path.join(dir, "Btn.module.scss");
	dtsFile = `${scss}.d.ts`;
	scssMap = `${scss}.d.ts.map`;
	writeFileSync(scss, ".btn {\n\tcolor: red;\n}\n");
});
afterAll(async () => {
	await disposeCompiler();
	rmSync(dir, { recursive: true, force: true });
});

describe("styletyper() Vite plugin", () => {
	it("exposes a stable name (so consumers can find/prune it by name)", () => {
		expect(styletyper().name).toBe("styletyper");
	});

	it("is exported both as the named `styletyper` and as the default", () => {
		expect(styletyperDefault).toBe(styletyper);
	});

	it("skips \\0 virtual modules and non-.module.scss ids", async () => {
		const p = hooks(styletyper());
		await p.configResolved(cfg());
		expect(await p.transform("", "\0virtual:x")).toBeNull();
		expect(await p.transform("", "/x/y.ts")).toBeNull();
		expect(await p.transform("", "/x/y.scss")).toBeNull(); // .scss, not .module.scss
		expect(existsSync(dtsFile)).toBe(false);
	});

	it("generates .d.ts (+ .d.ts.map) for a .module.scss, stripping the ?query", async () => {
		const p = hooks(styletyper());
		await p.configResolved(cfg());
		const out = await p.transform("", `${scss}?used`);
		expect(out).toBeNull(); // pure side-effect — never rewrites the CSS
		expect(existsSync(dtsFile)).toBe(true);
		expect(existsSync(scssMap)).toBe(true);
		await p.buildEnd(); // disposes the compiler without throwing
	});

	it("is disabled when the current mode is excluded by enabledMode", async () => {
		rmSync(dtsFile, { force: true });
		rmSync(scssMap, { force: true });
		const p = hooks(styletyper({ enabledMode: ["production"] }));
		await p.configResolved(cfg({ command: "serve" })); // development → disabled
		expect(await p.transform("", scss)).toBeNull();
		expect(existsSync(dtsFile)).toBe(false);
	});
});
