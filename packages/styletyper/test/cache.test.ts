import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createCache } from "../src/cache";
import { disposeCompiler } from "../src/compiler";
import { generateStylesheetDts } from "../src/generate";

let dir: string;

beforeEach(() => {
	dir = mkdtempSync(path.join(tmpdir(), "styletyper-cache-"));
});
afterAll(async () => {
	await disposeCompiler();
});

const write = (name: string, content: string): string => {
	const p = path.join(dir, name);
	writeFileSync(p, content);
	return p;
};

describe("content cache", () => {
	it("skips the recompile on an unchanged rerun", async () => {
		const cache = await createCache(dir);
		const file = write("Btn.module.scss", ".btn { color: red; }\n");

		const first = await generateStylesheetDts(file, { packageDir: dir, cache });
		expect(first.wrote).toBe(true);

		const second = await generateStylesheetDts(file, {
			packageDir: dir,
			cache,
		});
		expect(second.wrote).toBe(false);
		expect(second.classNames).toEqual(["btn"]); // cached class names preserved
	});

	it("persists across processes — a cache reloaded from disk still hits", async () => {
		const cache = await createCache(dir);
		const file = write("Btn.module.scss", ".btn { color: red; }\n");
		await generateStylesheetDts(file, { packageDir: dir, cache });
		await cache.save();

		// A brand-new cache object reading the saved file stands in for a fresh
		// process (which is exactly what the "warm" benchmark measures).
		const reloaded = await createCache(dir);
		expect(await reloaded.isFresh(file, { packageDir: dir })).toBeTruthy();
		const rerun = await generateStylesheetDts(file, {
			packageDir: dir,
			cache: reloaded,
		});
		expect(rerun.wrote).toBe(false);
	});

	it("recompiles and re-emits when the stylesheet gains a class", async () => {
		const cache = await createCache(dir);
		const file = write("Btn.module.scss", ".btn { color: red; }\n");
		await generateStylesheetDts(file, { packageDir: dir, cache });

		write("Btn.module.scss", ".btn { color: red; }\n.big { font: 2rem; }\n");
		const rerun = await generateStylesheetDts(file, { packageDir: dir, cache });
		expect(rerun.wrote).toBe(true);
		expect(rerun.classNames).toEqual(["big", "btn"]);
		expect(readFileSync(`${file}.d.ts`, "utf8")).toContain("big");
	});

	it("invalidates when an @use'd partial changes (even if the class list doesn't)", async () => {
		const cache = await createCache(dir);
		write("_vars.scss", "$c: red;\n");
		const file = write(
			"Btn.module.scss",
			'@use "vars";\n.btn { color: vars.$c; }\n',
		);
		const opts = { packageDir: dir, loadPaths: [dir] };

		await generateStylesheetDts(file, { ...opts, cache });
		expect(await cache.isFresh(file, opts)).toBeTruthy();

		// Editing only the partial must still invalidate the dependent module —
		// its recorded dependency closure includes _vars.scss.
		write("_vars.scss", "$c: blue;\n");
		expect(await cache.isFresh(file, opts)).toBe(false);
	});

	it("invalidates when localsConvention changes", async () => {
		const cache = await createCache(dir);
		const file = write("Btn.module.scss", ".btn-primary { color: red; }\n");
		await generateStylesheetDts(file, { packageDir: dir, cache });

		expect(
			await cache.isFresh(file, {
				packageDir: dir,
				localsConvention: "camelCaseOnly",
			}),
		).toBe(false);
	});

	it("invalidates when an output file is deleted", async () => {
		const cache = await createCache(dir);
		const file = write("Btn.module.scss", ".btn { color: red; }\n");
		await generateStylesheetDts(file, { packageDir: dir, cache });

		rmSync(`${file}.d.ts`);
		expect(await cache.isFresh(file, { packageDir: dir })).toBe(false);
	});

	it("is inert when no cache is passed", async () => {
		const file = write("Btn.module.scss", ".btn { color: red; }\n");
		const first = await generateStylesheetDts(file, { packageDir: dir });
		expect(first.wrote).toBe(true);
		// No cache → it recompiles, but identical output means writeIfChanged skips.
		const second = await generateStylesheetDts(file, { packageDir: dir });
		expect(second.wrote).toBe(false);
	});
});
