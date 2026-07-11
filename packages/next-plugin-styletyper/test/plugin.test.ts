import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { disposeCompiler } from "styletyper";
import withStyletyperDefault, { withStyletyper } from "../src/index";

const BUILD = "phase-production-build";
const DEV = "phase-development-server";
const ctx = { defaultConfig: {} } as never;

let dir: string;
let scss: string;

beforeEach(() => {
	dir = mkdtempSync(path.join(tmpdir(), "next-styletyper-"));
	scss = path.join(dir, "Card.module.scss");
	writeFileSync(scss, ".card-title {\n\tcolor: red;\n}\n");
});
afterAll(async () => {
	await disposeCompiler();
});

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
		writeFileSync(
			scss,
			".card-title {\n\tcolor: red;\n}\n.big {\n\tfont: 2rem;\n}\n",
		);
		let updated = false;
		for (let i = 0; i < 40; i++) {
			if (readFileSync(`${scss}.d.ts`, "utf8").includes("big")) {
				updated = true;
				break;
			}
			await new Promise((r) => setTimeout(r, 100));
		}
		expect(updated).toBe(true);
		await disposeCompiler();
		rmSync(dir, { recursive: true, force: true }); // stop the watcher touching a live dir
	});
});
