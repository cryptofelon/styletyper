import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { decode } from "@jridgewell/sourcemap-codec";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { disposeCompiler } from "../src/compiler";
import { extractClasses } from "../src/extract";
import { generateStylesheetDts } from "../src/generate";
import { isModuleStylesheet, scanModuleStylesheets } from "../src/scan";

// `.module.css` and `.module.sass` route through the SAME sass-embedded
// pipeline as `.module.scss` — `compileAsync` picks the syntax from the file
// extension. These tests pin that all three syntaxes produce the same typed
// output shape, with exact source-map positions.

let dir: string;

beforeAll(() => {
	dir = mkdtempSync(path.join(tmpdir(), "styletyper-broadened-"));
});
afterAll(async () => {
	await disposeCompiler();
	rmSync(dir, { recursive: true, force: true });
});

/** 0-based line of the first line containing `needle`. */
const lineOf = (text: string, needle: string): number => {
	const idx = text.split("\n").findIndex((l) => l.includes(needle));
	expect(
		idx,
		`line containing ${JSON.stringify(needle)}`,
	).toBeGreaterThanOrEqual(0);
	return idx;
};

/** First map segment on the generated line containing `dtsNeedle`. */
function segmentFor(dtsText: string, mappings: string, dtsNeedle: string) {
	const genLine = dtsText.split("\n").findIndex((l) => l.includes(dtsNeedle));
	expect(genLine, dtsNeedle).toBeGreaterThanOrEqual(0);
	const segs = decode(mappings)[genLine] ?? [];
	expect(segs.length, `segments for ${dtsNeedle}`).toBeGreaterThan(0);
	return segs[0];
}

describe(".module.css (plain CSS, incl. native nesting)", () => {
	// `url(https://…)` sits on its own line ABOVE a class definition: the
	// flat-class scanner masks `//` line comments (an SCSS-ism that plain CSS
	// lacks), so this pins that a url's `//` cannot disturb positions of classes
	// on FOLLOWING lines — masking preserves newlines and offsets.
	const CSS = [
		".panel {",
		"  background: url(https://example.invalid/bg.png);",
		"}",
		"",
		".panel-header {",
		"  font-weight: 600;",
		"}",
		"",
		".toolbar {",
		"  .tool-btn {",
		"    cursor: pointer;",
		"  }",
		"}",
		"",
	].join("\n");

	let cssPath: string;
	let dts: string;
	let map: { sources: string[]; mappings: string };

	beforeAll(async () => {
		cssPath = path.join(dir, "Panel.module.css");
		writeFileSync(cssPath, CSS);
		const result = await generateStylesheetDts(cssPath, {
			packageDir: dir,
			localsConvention: "camelCase",
		});
		expect([...result.classNames].sort()).toEqual([
			"panel",
			"panel-header",
			"tool-btn",
			"toolbar",
		]);
		dts = readFileSync(`${cssPath}.d.ts`, "utf8");
		map = JSON.parse(readFileSync(`${cssPath}.d.ts.map`, "utf8"));
	});

	it("emits the same typed shape as SCSS, with camelCase aliases", () => {
		expect(dts).toContain("export const panel: string;");
		expect(dts).toContain("export const panelHeader: string;");
		expect(dts).toContain('readonly "panel-header": string;');
		expect(dts).toContain("export const toolBtn: string;"); // native CSS nesting
		expect(dts).toContain("//# sourceMappingURL=Panel.module.css.d.ts.map");
	});

	it("maps back to the .css with exact positions (url line is harmless)", () => {
		expect(map.sources).toEqual(["Panel.module.css"]);
		const header = segmentFor(dts, map.mappings, "export const panelHeader:");
		expect(header[2]).toBe(lineOf(CSS, ".panel-header")); // AFTER the url( line
		expect(header[3]).toBe(1); // col of `panel-header` (after the `.`)
		const nested = segmentFor(dts, map.mappings, "export const toolBtn:");
		expect(nested[2]).toBe(lineOf(CSS, ".tool-btn"));
	});
});

describe(".module.sass (indented syntax)", () => {
	const SASS = [
		".chip",
		"  color: red",
		"",
		"  &__icon",
		"    width: 1em",
		"",
		".chip-lg",
		"  font-size: 2em",
		"",
	].join("\n");

	let sassPath: string;
	let dts: string;
	let map: { sources: string[]; mappings: string };

	beforeAll(async () => {
		sassPath = path.join(dir, "Chip.module.sass");
		writeFileSync(sassPath, SASS);
		const result = await generateStylesheetDts(sassPath, {
			packageDir: dir,
			localsConvention: "camelCase",
		});
		expect([...result.classNames].sort()).toEqual([
			"chip",
			"chip-lg",
			"chip__icon",
		]);
		dts = readFileSync(`${sassPath}.d.ts`, "utf8");
		map = JSON.parse(readFileSync(`${sassPath}.d.ts.map`, "utf8"));
	});

	it("emits the same typed shape as SCSS, with camelCase aliases", () => {
		expect(dts).toContain("export const chip: string;");
		expect(dts).toContain("export const chipLg: string;");
		expect(dts).toContain('readonly "chip-lg": string;');
		expect(dts).toContain("export const chip__icon: string;");
		expect(dts).toContain("//# sourceMappingURL=Chip.module.sass.d.ts.map");
	});

	it("maps nested `&__` classes to their indented line via the chained sass map", () => {
		expect(map.sources).toEqual(["Chip.module.sass"]);
		const nested = segmentFor(dts, map.mappings, "export const chip__icon:");
		expect(nested[2]).toBe(lineOf(SASS, "&__icon"));
		const flat = segmentFor(dts, map.mappings, "export const chipLg:");
		expect(flat[2]).toBe(lineOf(SASS, ".chip-lg"));
	});
});

describe("prelude × syntax", () => {
	it("still works for .scss", async () => {
		const scssPath = path.join(dir, "Tag.module.scss");
		writeFileSync(scssPath, ".tag { color: $accent; }\n");
		const { classNames } = await extractClasses(
			scssPath,
			readFileSync(scssPath, "utf8"),
			{ packageDir: dir, prelude: "$accent: rebeccapurple;\n" },
		);
		expect(classNames).toEqual(["tag"]);
	});

	it("rejects non-SCSS inputs loudly (concatenation is SCSS-syntax)", async () => {
		const cssPath = path.join(dir, "Nope.module.css");
		writeFileSync(cssPath, ".nope { color: red; }\n");
		await expect(
			extractClasses(cssPath, readFileSync(cssPath, "utf8"), {
				packageDir: dir,
				prelude: "$accent: rebeccapurple;\n",
			}),
		).rejects.toThrow(/`prelude` is only supported for \.scss/);
	});
});

describe("scanning + filtering", () => {
	it("isModuleStylesheet accepts exactly the three module suffixes", () => {
		expect(isModuleStylesheet("A.module.scss")).toBe(true);
		expect(isModuleStylesheet("A.module.css")).toBe(true);
		expect(isModuleStylesheet("A.module.sass")).toBe(true);
		expect(isModuleStylesheet("A.scss")).toBe(false);
		expect(isModuleStylesheet("A.css")).toBe(false);
		expect(isModuleStylesheet("A.module.less")).toBe(false);
		expect(isModuleStylesheet("A.module.scss.d.ts")).toBe(false);
	});

	it("scanModuleStylesheets collects all three syntaxes (and skips node_modules)", async () => {
		const scanDir = path.join(dir, "scan-root");
		mkdirSync(path.join(scanDir, "node_modules", "dep"), { recursive: true });
		writeFileSync(path.join(scanDir, "a.module.scss"), "");
		writeFileSync(path.join(scanDir, "b.module.css"), "");
		writeFileSync(path.join(scanDir, "c.module.sass"), "");
		writeFileSync(path.join(scanDir, "d.scss"), ""); // not a module
		writeFileSync(
			path.join(scanDir, "node_modules", "dep", "e.module.css"),
			"",
		);
		const found = (await scanModuleStylesheets(scanDir)).map((f) =>
			path.basename(f),
		);
		expect(found.sort()).toEqual([
			"a.module.scss",
			"b.module.css",
			"c.module.sass",
		]);
	});
});
