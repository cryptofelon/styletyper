import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decode } from "@jridgewell/sourcemap-codec";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { disposeCompiler } from "../src/compiler";
import { emitDts } from "../src/emit";
import { generateStylesheetDts } from "../src/generate";
import {
	dashesCamelCase,
	isExportableIdentifier,
	isValidIdentifier,
	lodashCamelCase,
} from "../src/options";
import { buildDeclarationMap } from "../src/sourcemap";

const dir = path.dirname(fileURLToPath(import.meta.url));
const fixture = path.join(dir, "fixtures", "Sample.module.scss");
const fixtureDts = `${fixture}.d.ts`;
const fixtureMap = `${fixture}.d.ts.map`;

afterAll(async () => {
	await disposeCompiler();
	await rm(fixtureDts, { force: true });
	await rm(fixtureMap, { force: true });
});

describe("helpers", () => {
	it("dashesCamelCase — dashes only (css-loader's `dashes` rule)", () => {
		expect(dashesCamelCase("size-sm")).toBe("sizeSm");
		expect(dashesCamelCase("a-b-c")).toBe("aBC");
		expect(dashesCamelCase("plain")).toBe("plain");
		expect(dashesCamelCase("card__title")).toBe("card__title"); // untouched
	});
	it("lodashCamelCase — matches postcss-modules/css-loader camelCase", () => {
		expect(lodashCamelCase("size-sm")).toBe("sizeSm");
		expect(lodashCamelCase("card__title")).toBe("cardTitle"); // BEM underscores
		expect(lodashCamelCase("with_underscore")).toBe("withUnderscore");
		expect(lodashCamelCase("MyClass")).toBe("myClass"); // leading cap lowers
		expect(lodashCamelCase("2-col")).toBe("2Col"); // digits are words
		expect(lodashCamelCase("café")).toBe("cafe"); // deburr, like lodash
		expect(lodashCamelCase("plain")).toBe("plain");
	});
	it("isValidIdentifier / isExportableIdentifier", () => {
		expect(isValidIdentifier("sample")).toBe(true);
		expect(isValidIdentifier("size-sm")).toBe(false);
		expect(isExportableIdentifier("sample")).toBe(true);
		expect(isExportableIdentifier("switch")).toBe(false); // reserved word
		expect(isExportableIdentifier("size-sm")).toBe(false); // invalid id
	});
});

describe("emitDts (pure)", () => {
	const { dts } = emitDts(
		["sample", "size-sm", "switch"],
		"X.d.ts.map",
		"camelCase",
	);
	it("emits a default export + named exports for valid ids", () => {
		expect(dts).toContain("export default styles;");
		expect(dts).toContain("export const sample: string;");
		expect(dts).toContain("export const sizeSm: string;");
	});
	it("includes both the original and camelCase keys in the object", () => {
		expect(dts).toContain('readonly "size-sm": string;');
		expect(dts).toContain("readonly sizeSm: string;");
	});
	it("keeps reserved words as object members but NOT as named exports", () => {
		expect(dts).toContain("readonly switch: string;");
		expect(dts).not.toContain("export const switch");
	});
	it("ends with a sourceMappingURL", () => {
		expect(dts).toContain("//# sourceMappingURL=X.d.ts.map");
	});
});

describe("emitDts localsConvention", () => {
	it("asIs emits ONLY the original key — no camelCase alias (matches Next.js runtime)", () => {
		const { dts } = emitDts(["size-sm"], "X.d.ts.map", "asIs");
		expect(dts).toContain('readonly "size-sm": string;');
		expect(dts).not.toContain("sizeSm"); // no camelCase alias to be undefined at runtime
	});
	it("asIs still emits named exports for identifier-shaped originals", () => {
		const { dts } = emitDts(["card", "size-sm"], "X.d.ts.map", "asIs");
		expect(dts).toContain("export const card: string;");
		// `size-sm` isn't a valid identifier → object member only, no named export
		expect(dts).toContain('readonly "size-sm": string;');
		expect(dts).not.toContain("export const size");
	});
	it("camelCase + dashes both emit original AND camelCased keys", () => {
		for (const c of ["camelCase", "dashes"] as const) {
			const { dts } = emitDts(["size-sm"], "X.d.ts.map", c);
			expect(dts).toContain('readonly "size-sm": string;');
			expect(dts).toContain("readonly sizeSm: string;");
		}
	});
	it("camelCaseOnly emits ONLY the camelCased key", () => {
		const { dts } = emitDts(["size-sm"], "X.d.ts.map", "camelCaseOnly");
		expect(dts).toContain("readonly sizeSm: string;");
		expect(dts).not.toContain('"size-sm"');
	});
	it("dashesOnly emits ONLY the camelCased key (regression: NOT the original)", () => {
		const { dts } = emitDts(["size-sm"], "X.d.ts.map", "dashesOnly");
		expect(dts).toContain("readonly sizeSm: string;");
		expect(dts).not.toContain('"size-sm"'); // original removed — matches Vite
		expect(dts).toContain("export const sizeSm: string;");
	});
	it("camelCase camelizes underscores (lodash rules); dashes does not", () => {
		const camel = emitDts(["card__title"], "X.d.ts.map", "camelCaseOnly").dts;
		expect(camel).toContain("readonly cardTitle: string;");
		expect(camel).not.toContain("card__title");
		const dashes = emitDts(["card__title"], "X.d.ts.map", "dashesOnly").dts;
		expect(dashes).toContain("readonly card__title: string;");
		expect(dashes).not.toContain("cardTitle");
	});
	it("a class named `styles` never becomes a named export (TS2451 collision)", () => {
		const { dts } = emitDts(["styles", "other"], "X.d.ts.map", "asIs");
		expect(dts).toContain("readonly styles: string;"); // default export member
		expect(dts).toContain("export const other: string;");
		expect(dts).not.toContain("export const styles: string;");
	});
});

describe("generateStylesheetDts (pipeline: sass-embedded → Lightning CSS → emit)", () => {
	it("compiles a .module.scss and writes a correct .d.ts + .d.ts.map", async () => {
		const result = await generateStylesheetDts(fixture, {
			packageDir: dir,
			localsConvention: "camelCase",
		});
		expect([...result.classNames].sort()).toEqual([
			"sample",
			"size-sm",
			"switch",
		]);

		const dtsOut = await readFile(fixtureDts, "utf8");
		expect(dtsOut).toContain("export const sample: string;");
		expect(dtsOut).toContain("export const sizeSm: string;");
		expect(dtsOut).toContain(
			"//# sourceMappingURL=Sample.module.scss.d.ts.map",
		);

		const map = JSON.parse(await readFile(fixtureMap, "utf8")) as {
			version: number;
			sources: string[];
			mappings: string;
		};
		expect(map.version).toBe(3);
		expect(map.sources).toEqual(["Sample.module.scss"]);
		// the map must carry at least one segment (decodes without throwing)
		expect(decode(map.mappings).some((line) => line.length > 0)).toBe(true);
	});
});

describe("buildDeclarationMap — comment/string-aware locateClass", () => {
	const srcLineOf = (scss: string) => {
		const map = buildDeclarationMap(
			[{ origin: "btn", line: 1, column: 10 }],
			scss,
			"X.module.scss",
			"X.module.scss.d.ts",
		);
		return decode(map.mappings)[1][0][2]; // [genCol, sourceIdx, srcLine, srcCol]
	};

	it("maps to the real selector, not a class name mentioned in a comment", () => {
		// `.btn` appears in a // comment (line 0) and a block comment (line 1)
		// before the real selector on line 2.
		const scss =
			"// .btn is documented here\n/* and .btn in a block */\n.btn {\n\tcolor: red;\n}\n";
		expect(srcLineOf(scss)).toBe(2);
	});

	it("maps to the real selector, not a class name inside a string", () => {
		// `.btn` appears in a string (line 1) before the real selector on line 3.
		const scss = '.x {\n\tcontent: ".btn";\n}\n.btn {\n\tcolor: red;\n}\n';
		expect(srcLineOf(scss)).toBe(3);
	});
});

describe("generateStylesheetDts (error paths)", () => {
	let tmp: string;
	beforeAll(() => {
		tmp = mkdtempSync(path.join(tmpdir(), "styletyper-err-"));
	});
	afterAll(() => rmSync(tmp, { recursive: true, force: true }));

	it("surfaces a human-readable error (with the file path) on a SCSS syntax error", async () => {
		const bad = path.join(tmp, "Bad.module.scss");
		writeFileSync(bad, ".x { color: ;\n"); // missing value → Sass parse error
		await expect(generateStylesheetDts(bad, { packageDir: tmp })).rejects.toThrow(
			/SCSS compile failed for .*Bad\.module\.scss/,
		);
	});

	it("emits a valid (empty) .d.ts for a module with zero exported classes", async () => {
		const empty = path.join(tmp, "Empty.module.scss");
		writeFileSync(empty, "$gap: 8px; // variables only, no class selectors\n");
		const result = await generateStylesheetDts(empty, { packageDir: tmp });
		expect(result.classNames).toEqual([]);
		const out = await readFile(`${empty}.d.ts`, "utf8");
		expect(out).toContain("declare const styles: {");
		expect(out).toContain("export default styles;");
		expect(out).not.toContain("export const "); // no named exports
	});
});

describe("nested/BEM source mapping (chained sass CSS→SCSS map)", () => {
	let tmp: string;
	// `&__title` / `&--active` compile to `.card__title` / `.card--active`, which
	// are NOT literal in the SCSS — only the chained sass map can place them.
	const SCSS =
		".card {\n\tcolor: black;\n\n\t&__title {\n\t\tfont-weight: bold;\n\t}\n\n\t&--active {\n\t\tcolor: blue;\n\t}\n}\n";
	beforeAll(() => {
		tmp = mkdtempSync(path.join(tmpdir(), "styletyper-nested-"));
	});
	afterAll(() => rmSync(tmp, { recursive: true, force: true }));

	it("maps &__el and &--mod to their real source line (not the file top)", async () => {
		const file = path.join(tmp, "Card.module.scss");
		writeFileSync(file, SCSS);
		const result = await generateStylesheetDts(file, { packageDir: tmp });
		expect([...result.classNames].sort()).toEqual([
			"card",
			"card--active",
			"card__title",
		]);
		const map = JSON.parse(await readFile(`${file}.d.ts.map`, "utf8")) as {
			mappings: string;
		};
		const srcLines = new Set(
			decode(map.mappings)
				.flat()
				.map((s) => s[2]),
		);
		const lineOf = (needle: string) =>
			SCSS.split("\n").findIndex((l) => l.includes(needle));
		expect(srcLines.has(lineOf("&__title"))).toBe(true); // nested element
		expect(srcLines.has(lineOf("&--active"))).toBe(true); // nested modifier
		expect(srcLines.has(0)).toBe(true); // flat .card stays at its own selector
	});
});
