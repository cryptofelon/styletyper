import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	afterAll,
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";
import { disposeCompiler } from "styletyper";
import withStyletyperDefault, { withStyletyper } from "../src/index";

const BUILD = "phase-production-build";
const DEV = "phase-development-server";
const ctx = { defaultConfig: {} } as never;

let dir: string;
let scss: string;

beforeEach(() => {
	// The plugin sets this sentinel so a second process skips generation; tests
	// all share one process, so clear it for isolation.
	delete process.env.__STYLETYPER_NEXT__;
	dir = mkdtempSync(path.join(tmpdir(), "next-styletyper-"));
	scss = path.join(dir, "Card.module.scss");
	writeFileSync(scss, ".card-title {\n\tcolor: red;\n}\n");
});
afterEach(() => {
	delete process.env.__STYLETYPER_NEXT__;
});
afterAll(async () => {
	await disposeCompiler();
});

/**
 * Poll until `predicate()` is true (~100ms steps). macOS FSEvents can drop
 * events written immediately after `fs.watch()` returns, so every 5th
 * iteration `retrigger()` re-applies the change until the watcher sees it.
 */
async function pollWatcher(
	predicate: () => boolean,
	retrigger: () => void,
	iterations = 40,
): Promise<boolean> {
	for (let i = 0; i < iterations; i++) {
		if (predicate()) return true;
		if (i % 5 === 4) retrigger();
		await new Promise((r) => setTimeout(r, 100));
	}
	return predicate();
}

describe("withStyletyper()", () => {
	it("returns a function, and default export === named export", () => {
		expect(typeof withStyletyper({})).toBe("function");
		expect(withStyletyperDefault).toBe(withStyletyper);
	});

	it("generates a .d.ts for every module on the build phase and returns the config", async () => {
		const wrapped = withStyletyper(
			{ poweredByHeader: false },
			{ cwd: dir, src: "." },
		);
		const config = await wrapped(BUILD, ctx);
		expect(config).toEqual({ poweredByHeader: false }); // passthrough
		expect(existsSync(`${scss}.d.ts`)).toBe(true);
		expect(existsSync(`${scss}.d.ts.map`)).toBe(true);
	});

	it("defaults to `asIs` — original keys only, no camelCase alias (Next-sound)", async () => {
		const wrapped = withStyletyper({}, { cwd: dir, src: "." });
		await wrapped(BUILD, ctx);
		const dts = readFileSync(`${scss}.d.ts`, "utf8");
		expect(dts).toContain('readonly "card-title": string;');
		expect(dts).not.toContain("cardTitle"); // the alias that'd be undefined in Next
	});

	it("honors localsConvention when overridden", async () => {
		const wrapped = withStyletyper(
			{},
			{ cwd: dir, src: ".", localsConvention: "camelCase" },
		);
		await wrapped(BUILD, ctx);
		const dts = readFileSync(`${scss}.d.ts`, "utf8");
		expect(dts).toContain('readonly "card-title": string;');
		expect(dts).toContain("readonly cardTitle: string;");
	});

	it("resolves a function-form next config", async () => {
		const wrapped = withStyletyper((phase) => ({ env: { PHASE: phase } }), {
			cwd: dir,
			src: ".",
		});
		const config = await wrapped(BUILD, ctx);
		expect(config).toEqual({ env: { PHASE: BUILD } });
	});

	it("does NOT generate on non-dev/build phases (e.g. production server)", async () => {
		const wrapped = withStyletyper({}, { cwd: dir, src: "." });
		const config = await wrapped("phase-production-server", ctx);
		expect(config).toEqual({});
		expect(existsSync(`${scss}.d.ts`)).toBe(false); // nothing generated
	});

	it("regenerates a changed stylesheet in the dev phase (watch)", async () => {
		const wrapped = withStyletyper({}, { cwd: dir, src: "." });
		await wrapped(DEV, ctx); // initial gen + starts the watcher
		expect(existsSync(`${scss}.d.ts`)).toBe(true);

		// Add a class, then poll for the regenerated d.ts to include it.
		const changed =
			".card-title {\n\tcolor: red;\n}\n.big {\n\tfont: 2rem;\n}\n";
		writeFileSync(scss, changed);
		const updated = await pollWatcher(
			() => readFileSync(`${scss}.d.ts`, "utf8").includes("big"),
			() => writeFileSync(scss, changed),
		);
		expect(updated).toBe(true);
		await disposeCompiler();
		rmSync(dir, { recursive: true, force: true }); // stop the watcher touching a live dir
	});

	it("regenerates dependents when a non-module partial changes (dev watch)", async () => {
		writeFileSync(path.join(dir, "_mixins.scss"), "@mixin extras {\n}\n");
		const mod = path.join(dir, "Panel.module.scss");
		writeFileSync(
			mod,
			'@use "mixins";\n.panel {\n\tcolor: red;\n}\n@include mixins.extras;\n',
		);
		const wrapped = withStyletyper({}, { cwd: dir, src: "." });
		await wrapped(DEV, ctx);
		expect(readFileSync(`${mod}.d.ts`, "utf8")).toContain("panel");
		expect(readFileSync(`${mod}.d.ts`, "utf8")).not.toContain("extra");

		// Edit ONLY the partial so the module gains a class through the mixin.
		const grown = "@mixin extras {\n\t.extra {\n\t\tcolor: blue;\n\t}\n}\n";
		writeFileSync(path.join(dir, "_mixins.scss"), grown);
		const updated = await pollWatcher(
			() => readFileSync(`${mod}.d.ts`, "utf8").includes("extra"),
			() => writeFileSync(path.join(dir, "_mixins.scss"), grown),
		);
		expect(updated).toBe(true);
		await disposeCompiler();
		rmSync(dir, { recursive: true, force: true });
	});
});

describe("missing scan directory", () => {
	it("warns and still resolves the config when an explicit src is missing (build)", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		const wrapped = withStyletyper(
			{ poweredByHeader: false },
			{ cwd: dir, src: "styles" },
		);
		const config = await wrapped(BUILD, ctx);
		expect(config).toEqual({ poweredByHeader: false });
		expect(warn).toHaveBeenCalledWith(
			expect.stringContaining("scan dir not found"),
		);
		expect(existsSync(`${scss}.d.ts`)).toBe(false);
		warn.mockRestore();
	});

	it("warns and still resolves the config when an explicit src is missing (dev — no fs.watch ENOENT crash)", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		const wrapped = withStyletyper({}, { cwd: dir, src: "styles" });
		const config = await wrapped(DEV, ctx); // used to throw ENOENT from fs.watch
		expect(config).toEqual({});
		expect(warn).toHaveBeenCalledWith(
			expect.stringContaining("scan dir not found"),
		);
		expect(existsSync(`${scss}.d.ts`)).toBe(false);
		warn.mockRestore();
	});

	it("warns and skips when no src is given and no app/src/pages exists", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		const wrapped = withStyletyper({}, { cwd: dir }); // dir has no app/src/pages
		const config = await wrapped(DEV, ctx);
		expect(config).toEqual({});
		expect(warn).toHaveBeenCalledWith(
			expect.stringContaining("scan dir not found"),
		);
		warn.mockRestore();
	});
});

describe("src auto-detection", () => {
	it("finds a src/ layout when no src option is given (no app/)", async () => {
		const srcDir = path.join(dir, "src");
		mkdirSync(srcDir);
		const mod = path.join(srcDir, "Hero.module.scss");
		writeFileSync(mod, ".hero {\n\tcolor: blue;\n}\n");
		const wrapped = withStyletyper({}, { cwd: dir });
		await wrapped(BUILD, ctx);
		expect(existsSync(`${mod}.d.ts`)).toBe(true);
		expect(existsSync(`${scss}.d.ts`)).toBe(false); // outside src/ — not scanned
	});

	it("prefers app/ over src/ when both exist", async () => {
		mkdirSync(path.join(dir, "app"));
		mkdirSync(path.join(dir, "src"));
		const inApp = path.join(dir, "app", "A.module.scss");
		const inSrc = path.join(dir, "src", "B.module.scss");
		writeFileSync(inApp, ".a {\n\tcolor: red;\n}\n");
		writeFileSync(inSrc, ".b {\n\tcolor: red;\n}\n");
		const wrapped = withStyletyper({}, { cwd: dir });
		await wrapped(BUILD, ctx);
		expect(existsSync(`${inApp}.d.ts`)).toBe(true);
		expect(existsSync(`${inSrc}.d.ts`)).toBe(false);
	});
});

describe("deletion cleanup", () => {
	it("sweeps orphan .d.ts at startup on the build phase", async () => {
		await withStyletyper({}, { cwd: dir, src: "." })(BUILD, ctx);
		expect(existsSync(`${scss}.d.ts`)).toBe(true);

		// Delete the stylesheet; the next startup (fresh process in real life)
		// removes the now-orphaned typings.
		rmSync(scss);
		delete process.env.__STYLETYPER_NEXT__;
		await withStyletyper({}, { cwd: dir, src: "." })(BUILD, ctx);
		expect(existsSync(`${scss}.d.ts`)).toBe(false);
		expect(existsSync(`${scss}.d.ts.map`)).toBe(false);
	});

	it("sweeps orphan .d.ts at startup on the dev phase", async () => {
		const other = path.join(dir, "Kept.module.scss");
		writeFileSync(other, ".kept {\n\tcolor: red;\n}\n");
		await withStyletyper({}, { cwd: dir, src: "." })(BUILD, ctx);
		expect(existsSync(`${scss}.d.ts`)).toBe(true);

		rmSync(scss);
		delete process.env.__STYLETYPER_NEXT__;
		await withStyletyper({}, { cwd: dir, src: "." })(DEV, ctx);
		expect(existsSync(`${scss}.d.ts`)).toBe(false); // orphan removed
		expect(existsSync(`${other}.d.ts`)).toBe(true); // live module kept
		await disposeCompiler();
		rmSync(dir, { recursive: true, force: true }); // stop the dev watcher
	});
});

describe("process/evaluation guards", () => {
	it("sets the env sentinel and skips generation on a second wrapper (worker simulation)", async () => {
		expect(process.env.__STYLETYPER_NEXT__).toBeUndefined();
		await withStyletyper({}, { cwd: dir, src: "." })(BUILD, ctx);
		expect(process.env.__STYLETYPER_NEXT__).toBe("1");
		expect(existsSync(`${scss}.d.ts`)).toBe(true);

		// Simulate the dev-server worker: sentinel inherited, fresh wrapper.
		rmSync(`${scss}.d.ts`);
		rmSync(`${scss}.d.ts.map`);
		const config = await withStyletyper(
			{ compress: false },
			{ cwd: dir, src: "." },
		)(BUILD, ctx);
		expect(config).toEqual({ compress: false }); // config still resolves
		expect(existsSync(`${scss}.d.ts`)).toBe(false); // no second generation
	});

	it("makes every evaluation of the same wrapper await the same run", async () => {
		const wrapped = withStyletyper({}, { cwd: dir, src: "." });
		const first = wrapped(BUILD, ctx); // kicks off generation, not awaited yet
		await wrapped(BUILD, ctx); // must wait for the run, not resolve early
		expect(existsSync(`${scss}.d.ts`)).toBe(true); // types in place already
		await first;
	});
});

describe("dist CJS build", () => {
	const here = path.dirname(fileURLToPath(import.meta.url));
	const cjs = path.resolve(here, "../dist/index.cjs");

	// Runs after `pnpm build` in CI order; skipped when dist/ isn't built yet.
	it.skipIf(!existsSync(cjs))(
		"require()s dist/index.cjs and exposes withStyletyper",
		() => {
			const req = createRequire(import.meta.url);
			const mod = req(cjs) as {
				withStyletyper: unknown;
				default: unknown;
			};
			expect(typeof mod.withStyletyper).toBe("function");
			expect(typeof mod.default).toBe("function");
		},
	);
});
