import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { build, type ResolvedConfig } from "vite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { disposeCompiler } from "styletyper";
import styletyperDefault, { styletyper } from "../src/index";

// Own tmp dir + fixture (NOT the shared test/fixtures one) so this file can't race
// core.test.ts on the same generated .d.ts when vitest runs files in parallel.
let dir: string;
let scss: string;
let dtsFile: string;
let scssMap: string;

// Minimal ResolvedConfig stub — the plugin only reads root/command/mode/css.
// Loosely typed so tests can hand nested css shapes without replaying Vite's
// full option types.
const cfg = (over: Record<string, unknown> = {}): ResolvedConfig =>
	({
		root: dir,
		command: "serve",
		mode: "development",
		css: {},
		...over,
	}) as unknown as ResolvedConfig;

// Hooks are typed as Vite ObjectHooks; at runtime they're plain methods on the
// returned object (they close over plugin state, no `this`), so call directly.
function hooks(plugin: ReturnType<typeof styletyper>) {
	return plugin as unknown as {
		configResolved: (c: ResolvedConfig) => void | Promise<void>;
		buildStart: () => Promise<void>;
		configureServer: (server: unknown) => void;
		transform: (code: string, id: string) => Promise<unknown>;
		buildEnd: (error?: Error) => Promise<void>;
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
		await p.buildEnd(); // flushes caches + disposes the compiler without throwing
	});

	it("is disabled when the resolved mode is excluded by enabledMode", async () => {
		rmSync(dtsFile, { force: true });
		rmSync(scssMap, { force: true });
		const p = hooks(styletyper({ enabledMode: ["production"] }));
		await p.configResolved(cfg({ mode: "development" })); // excluded → disabled
		expect(await p.transform("", scss)).toBeNull();
		expect(existsSync(dtsFile)).toBe(false);
	});

	it("is enabled in ANY mode by default — custom --mode values included", async () => {
		const p = hooks(styletyper());
		await p.configResolved(cfg({ mode: "staging" }));
		await p.transform("", scss);
		expect(existsSync(dtsFile)).toBe(true);
	});

	it('defaults to "asIs" with an unconfigured Vite: kebab class emits ONLY the original key', async () => {
		const file = path.join(dir, "Conv.module.scss");
		writeFileSync(file, ".size-xs {\n\twidth: 1px;\n}\n");
		const p = hooks(styletyper());
		await p.configResolved(cfg()); // css: {} — no localsConvention configured
		await p.transform("", file);
		const dts = readFileSync(`${file}.d.ts`, "utf8");
		expect(dts).toContain('"size-xs"');
		expect(dts).not.toContain("sizeXs"); // no camelCase alias…
		expect(dts).not.toContain("export const"); // …and no phantom named export
	});

	it("mirrors css.modules.localsConvention (camelCaseOnly → only camelized keys)", async () => {
		const file = path.join(dir, "ConvOnly.module.scss");
		writeFileSync(file, ".size-sm {\n\twidth: 2px;\n}\n");
		const p = hooks(styletyper());
		await p.configResolved(
			cfg({ css: { modules: { localsConvention: "camelCaseOnly" } } }),
		);
		await p.transform("", file);
		const dts = readFileSync(`${file}.d.ts`, "utf8");
		expect(dts).toContain("sizeSm");
		expect(dts).not.toContain("size-sm"); // original key removed
	});

	it("replays a string additionalData as the SCSS prelude", async () => {
		const themeDir = path.join(dir, "theme");
		mkdirSync(themeDir, { recursive: true });
		writeFileSync(path.join(themeDir, "_vars.scss"), "$brand: #b91c1c;\n");
		const file = path.join(dir, "Brand.module.scss");
		// Compiles ONLY if the prelude's `@use "vars" as *;` is prepended.
		writeFileSync(file, ".brand {\n\tcolor: $brand;\n}\n");
		const p = hooks(styletyper());
		await p.configResolved(
			cfg({
				css: {
					preprocessorOptions: {
						scss: {
							additionalData: '@use "vars" as *;',
							loadPaths: [themeDir],
						},
					},
				},
			}),
		);
		await p.transform("", file);
		const dts = readFileSync(`${file}.d.ts`, "utf8");
		expect(dts).toContain("brand");
	});

	it("warns on function-form additionalData and still generates", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		try {
			const file = path.join(dir, "NoPrelude.module.scss");
			writeFileSync(file, ".plain {\n\tcolor: blue;\n}\n");
			const p = hooks(styletyper());
			await p.configResolved(
				cfg({
					css: {
						preprocessorOptions: {
							scss: { additionalData: (source: string) => source },
						},
					},
				}),
			);
			expect(warn).toHaveBeenCalledWith(
				expect.stringContaining("additionalData"),
			);
			await p.transform("", file); // module doesn't need the prelude
			expect(existsSync(`${file}.d.ts`)).toBe(true);
		} finally {
			warn.mockRestore();
		}
	});

	it("resolves null (never rejects) on a syntactically broken stylesheet", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		try {
			const file = path.join(dir, "Broken.module.scss");
			writeFileSync(file, ".broken {\n\tcolor: ;\n}\n");
			const p = hooks(styletyper());
			await p.configResolved(cfg());
			await expect(p.transform("", file)).resolves.toBeNull();
			expect(error).toHaveBeenCalledWith(
				expect.stringContaining("[styletyper]"),
			);
			expect(existsSync(`${file}.d.ts`)).toBe(false);
			rmSync(file); // don't leave it for later scans of `dir`
		} finally {
			error.mockRestore();
		}
	});

	it("configureServer: types upfront, removes typings on unlink, types on add", async () => {
		// Fresh root: the upfront pass scans it, so keep it to exactly one module.
		const devDir = mkdtempSync(path.join(tmpdir(), "styletyper-plugin-dev-"));
		const log = vi.spyOn(console, "log").mockImplementation(() => {});
		try {
			const file = path.join(devDir, "Card.module.scss");
			writeFileSync(file, ".card {\n\tcolor: teal;\n}\n");
			const p = hooks(styletyper());
			await p.configResolved(cfg({ root: devDir }));
			const handlers: Record<string, (f: string) => Promise<unknown>> = {};
			p.configureServer({
				watcher: {
					on: (event: string, cb: (f: string) => Promise<unknown>) => {
						handlers[event] = cb;
					},
				},
			});
			// The startup pass is fire-and-forget (never blocks the server) — wait
			// for its side effects instead of a return value.
			await vi.waitFor(
				() => {
					expect(existsSync(`${file}.d.ts`)).toBe(true);
				},
				{ timeout: 10_000 },
			);
			await vi.waitFor(
				() => {
					expect(log).toHaveBeenCalledWith(
						expect.stringMatching(/^\[styletyper\] typed \d+ stylesheet/),
					);
				},
				{ timeout: 10_000 },
			);
			// Deleting the stylesheet deletes its generated typings.
			rmSync(file);
			await handlers.unlink(file);
			expect(existsSync(`${file}.d.ts`)).toBe(false);
			expect(existsSync(`${file}.d.ts.map`)).toBe(false);
			// A new module is typed as soon as the file exists (before any import).
			const added = path.join(devDir, "New.module.scss");
			writeFileSync(added, ".fresh {\n\tcolor: navy;\n}\n");
			await handlers.add(added);
			expect(existsSync(`${added}.d.ts`)).toBe(true);
		} finally {
			log.mockRestore();
			rmSync(devDir, { recursive: true, force: true });
		}
	});

	it("fails an otherwise-green build when an unimported module cannot be typed", async () => {
		const buildDir = mkdtempSync(path.join(tmpdir(), "styletyper-build-"));
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		try {
			writeFileSync(
				path.join(buildDir, "index.html"),
				'<script type="module" src="/src.ts"></script>',
			);
			writeFileSync(path.join(buildDir, "src.ts"), "console.log('ok');\n");
			const broken = path.join(buildDir, "Broken.module.scss");
			writeFileSync(broken, ".broken {\n\tcolor: ;\n}\n");

			await expect(
				build({
					root: buildDir,
					logLevel: "silent",
					plugins: [styletyper()],
				}),
			).rejects.toThrow("declaration generation failed for 1 stylesheet");
			expect(existsSync(`${broken}.d.ts`)).toBe(false);
		} finally {
			error.mockRestore();
			rmSync(buildDir, { recursive: true, force: true });
		}
	});

	it("preserves Vite's CSS error instead of replacing it with the deferred failure", async () => {
		const buildDir = mkdtempSync(path.join(tmpdir(), "styletyper-build-"));
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		try {
			writeFileSync(
				path.join(buildDir, "index.html"),
				'<script type="module" src="/src.ts"></script>',
			);
			writeFileSync(
				path.join(buildDir, "src.ts"),
				'import "./Broken.module.scss";\n',
			);
			writeFileSync(
				path.join(buildDir, "Broken.module.scss"),
				".broken {\n\tcolor: ;\n}\n",
			);

			let buildError: unknown;
			try {
				await build({
					root: buildDir,
					logLevel: "silent",
					plugins: [styletyper()],
				});
			} catch (err) {
				buildError = err;
			}
			expect(buildError).toBeInstanceOf(Error);
			expect((buildError as Error).message).not.toContain(
				"declaration generation failed",
			);
		} finally {
			error.mockRestore();
			rmSync(buildDir, { recursive: true, force: true });
		}
	});
});
