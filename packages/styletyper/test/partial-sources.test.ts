import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { decode } from "@jridgewell/sourcemap-codec";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { disposeCompiler } from "../src/compiler";
import { generateStylesheetDts } from "../src/generate";

// Multi-source declaration maps: a class defined in an `@use`d partial gets the
// PARTIAL added to the map's `sources`, so Go-to-Definition jumps into the
// partial instead of falling back to the top of the importing file. (tsserver
// follows multi-source declaration maps natively — same mechanism, more files.)

const PARTIAL = [".from-partial {", "\tcolor: rebeccapurple;", "}", ""].join(
	"\n",
);

const WIDGET = [
	'@use "./theme";',
	"",
	".widget {",
	"\tcolor: blue;",
	"}",
	"",
].join("\n");

let dir: string;
let widgetPath: string;
let dts: string;
let map: { sources: string[]; mappings: string };

beforeAll(async () => {
	dir = mkdtempSync(path.join(tmpdir(), "styletyper-partials-"));
	writeFileSync(path.join(dir, "_theme.scss"), PARTIAL);
	widgetPath = path.join(dir, "Widget.module.scss");
	writeFileSync(widgetPath, WIDGET);
	const result = await generateStylesheetDts(widgetPath, {
		packageDir: dir,
		localsConvention: "camelCase",
	});
	expect([...result.classNames].sort()).toEqual(["from-partial", "widget"]);
	dts = readFileSync(`${widgetPath}.d.ts`, "utf8");
	map = JSON.parse(readFileSync(`${widgetPath}.d.ts.map`, "utf8"));
});
afterAll(async () => {
	await disposeCompiler();
	rmSync(dir, { recursive: true, force: true });
});

/** First map segment on the generated line containing `dtsNeedle`. */
function segmentFor(dtsNeedle: string) {
	const genLine = dts.split("\n").findIndex((l) => l.includes(dtsNeedle));
	expect(genLine, dtsNeedle).toBeGreaterThanOrEqual(0);
	const segs = decode(map.mappings)[genLine] ?? [];
	expect(segs.length, `segments for ${dtsNeedle}`).toBeGreaterThan(0);
	return segs[0];
}

describe("classes defined in @use'd partials", () => {
	it("adds the partial to the map's sources (relative to the map)", () => {
		expect(map.sources).toEqual(["Widget.module.scss", "_theme.scss"]);
	});

	it("maps the partial-defined class into the partial, at its selector", () => {
		const seg = segmentFor("export const fromPartial:");
		expect(seg[1]).toBe(1); // source index → _theme.scss
		expect(seg[2]).toBe(0); // `.from-partial` line in the partial
		// Chained positions come from sass's own map, which points at the SELECTOR
		// START (the `.`), not after it like the flat-class locator does. Cosmetic.
		expect(seg[3]).toBe(0);
	});

	it("keeps the importing file's own classes on source 0", () => {
		const seg = segmentFor("export const widget:");
		expect(seg[1]).toBe(0);
		expect(seg[2]).toBe(
			WIDGET.split("\n").findIndex((l) => l.includes(".widget")),
		);
	});
});
