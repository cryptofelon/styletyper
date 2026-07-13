import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { disposeCompiler } from "../src/compiler";
import {
	CONFIG_FILENAME,
	defineConfig,
	loadConfig,
	resolveSettings,
} from "../src/config";
import { generateStylesheetDts } from "../src/generate";

let dir: string;

beforeEach(() => {
	dir = mkdtempSync(path.join(tmpdir(), "styletyper-config-"));
});
afterAll(async () => {
	await disposeCompiler();
});

const writeConfig = (body: string): void => {
	writeFileSync(path.join(dir, CONFIG_FILENAME), body);
};
const write = (name: string, content: string): string => {
	const p = path.join(dir, name);
	writeFileSync(p, content);
	return p;
};

describe("loadConfig", () => {
	it("returns {} when no config file is present (the common case)", async () => {
		expect(await loadConfig(dir)).toEqual({});
	});

	it("loads a `styletyper.config.mjs` that exports a config object", async () => {
		writeConfig(
			'export default { src: "app", loadPaths: ["styles"], localsConvention: "camelCaseOnly" };\n',
		);
		const config = await loadConfig(dir);
		expect(config).toEqual({
			src: "app",
			loadPaths: ["styles"],
			localsConvention: "camelCaseOnly",
		});
	});

	it("evaluates JS in the config (computed values, not just static JSON)", async () => {
		// The win of .mjs over .json: real JavaScript. Prove it runs.
		writeConfig(
			'export default { loadPaths: ["a", "b"].map((d) => `src/${d}`) };\n',
		);
		expect((await loadConfig(dir)).loadPaths).toEqual(["src/a", "src/b"]);
	});

	it("throws a clear error when the default export is not an object", async () => {
		writeConfig("export default 42;\n");
		await expect(loadConfig(dir)).rejects.toThrow(
			/must .*export default.* object/,
		);
	});

	it("throws a clear error when the config module fails to evaluate", async () => {
		writeConfig('throw new Error("boom");\nexport default {};\n');
		await expect(loadConfig(dir)).rejects.toThrow(/failed to load/);
	});
});

describe("defineConfig", () => {
	it("is an identity helper (returns its argument)", () => {
		const cfg = { loadPaths: ["src/styles"] };
		expect(defineConfig(cfg)).toBe(cfg);
	});
});

describe("resolveSettings — flags override config over defaults", () => {
	const cwd = "/project";

	it("falls back to built-in defaults when nothing is set", () => {
		const s = resolveSettings(cwd, {}, {});
		expect(s.srcDir).toBe(path.resolve(cwd, "src"));
		expect(s.loadPaths).toEqual([path.resolve(cwd, "src")]);
		expect(s.localsConvention).toBeUndefined();
		expect(s.preludeFile).toBeUndefined();
		expect(s.cacheEnabled).toBe(true);
	});

	it("takes the scan dir and load paths from config when no flags given", () => {
		const s = resolveSettings(cwd, {}, { src: "app", loadPaths: ["styles"] });
		expect(s.srcDir).toBe(path.resolve(cwd, "app"));
		expect(s.loadPaths).toEqual([
			path.resolve(cwd, "app"),
			path.resolve(cwd, "styles"),
		]);
	});

	it("lets a positional dir flag override config.src", () => {
		const s = resolveSettings(cwd, { dir: "packages/ui/src" }, { src: "app" });
		expect(s.srcDir).toBe(path.resolve(cwd, "packages/ui/src"));
	});

	it("replaces configured load paths when --load-path is passed (srcDir stays first)", () => {
		const s = resolveSettings(
			cwd,
			{ loadPaths: ["vendor"] },
			{ loadPaths: ["styles", "tokens"] },
		);
		expect(s.loadPaths).toEqual([
			path.resolve(cwd, "src"),
			path.resolve(cwd, "vendor"),
		]);
	});

	it("lets --locals-convention override config.localsConvention", () => {
		const s = resolveSettings(
			cwd,
			{ localsConvention: "dashesOnly" },
			{ localsConvention: "camelCase" },
		);
		expect(s.localsConvention).toBe("dashesOnly");
	});

	it("rejects an invalid locals-convention from either source", () => {
		expect(() =>
			resolveSettings(cwd, { localsConvention: "nope" }, {}),
		).toThrow(/invalid locals-convention/);
		expect(() =>
			resolveSettings(cwd, {}, { localsConvention: "bad" as never }),
		).toThrow(/invalid locals-convention/);
	});

	it("splits --silence-deprecations CSV and overrides config", () => {
		const s = resolveSettings(
			cwd,
			{ silenceDeprecations: "import, global-builtin" },
			{ silenceDeprecations: ["color-functions"] },
		);
		expect(s.silenceDeprecations).toEqual(["import", "global-builtin"]);
	});

	it("resolves preludeFile to an absolute path, flag over config", () => {
		expect(
			resolveSettings(cwd, {}, { preludeFile: "src/_prelude.scss" })
				.preludeFile,
		).toBe(path.resolve(cwd, "src/_prelude.scss"));
		expect(
			resolveSettings(
				cwd,
				{ preludeFile: "flag.scss" },
				{ preludeFile: "cfg.scss" },
			).preludeFile,
		).toBe(path.resolve(cwd, "flag.scss"));
	});

	it("honors config.cache=false and --no-cache", () => {
		expect(resolveSettings(cwd, {}, {}).cacheEnabled).toBe(true);
		expect(resolveSettings(cwd, {}, { cache: false }).cacheEnabled).toBe(false);
		// --no-cache wins even when config enables it
		expect(
			resolveSettings(cwd, { noCache: true }, { cache: true }).cacheEnabled,
		).toBe(false);
	});
});

describe("prelude (the --prelude-file / preludeFile feature) via the pipeline", () => {
	it("injects the prelude so a `.scss` module can use its variables", async () => {
		const prelude = readFileSync(
			write("_prelude.scss", "$brand: #f06;\n"),
			"utf8",
		);
		const file = write("Btn.module.scss", ".btn { color: $brand; }\n");
		const { classNames } = await generateStylesheetDts(file, {
			packageDir: dir,
			prelude, // this is exactly what the CLI passes for a .scss file
		});
		expect(classNames).toEqual(["btn"]);
		// The declared class made it into the emitted .d.ts.
		expect(readFileSync(`${file}.d.ts`, "utf8")).toContain("btn");
	});

	it("rejects a prelude on non-.scss input (it is SCSS-syntax only)", async () => {
		const file = write("Panel.module.css", ".panel { color: red; }\n");
		await expect(
			generateStylesheetDts(file, {
				packageDir: dir,
				prelude: "$brand: #f06;\n",
			}),
		).rejects.toThrow(/prelude.*only supported for .scss/);
	});
});
