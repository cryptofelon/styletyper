import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { generateDts } from "styletyper";
import type ts from "typescript";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
// The plugin entry is a CJS `export = init` factory (for tsserver `require`).
// esbuild/vitest interop exposes it as the default import; the static rule can't
// see that, so disable it for this one line.
// oxlint-disable-next-line import/default -- `export =` factory is the default under esbuild interop
import init from "../src/index";

// CROSS-PACKAGE CONTRACT TEST. The two packages never import each other at
// runtime — they are coupled only by the `X.module.scss.d.ts` + `.d.ts.map`
// file convention. This test pins that contract end-to-end with the REAL
// artifacts: `styletyper` (the built package, via workspace dependency)
// generates the files, and this plugin's remap logic must navigate through them
// to the right `.scss` selector. If either side changes the format, this fails.
// NOTE: requires `styletyper` to be built (`pnpm -r build`) first.

const SCSS = [
	".badge {",
	"\tcolor: rebeccapurple;",
	"",
	"\t&__icon {",
	"\t\twidth: 1em;",
	"\t}",
	"}",
	"",
	".badge-lg {",
	"\tfont-size: 1.25rem;",
	"}",
	"",
].join("\n");

let dir: string;
let scssPath: string;
let dtsPath: string;
let dtsText: string;

beforeAll(async () => {
	dir = mkdtempSync(path.join(tmpdir(), "styletyper-contract-"));
	scssPath = path.join(dir, "Badge.module.scss");
	dtsPath = `${scssPath}.d.ts`;
	writeFileSync(scssPath, SCSS);
	const result = await generateDts(scssPath, {
		packageDir: dir,
		localsConvention: "camelCase",
	});
	expect([...result.classNames].sort()).toEqual([
		"badge",
		"badge-lg",
		"badge__icon",
	]);
	dtsText = readFileSync(dtsPath, "utf8");
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

// Mock just enough of a LanguageService: Object.keys must enumerate the two
// definition methods the plugin overrides; the rest is a no-op passthrough.
function makeProxy(def: ts.DefinitionInfo): ts.LanguageService {
	const result = { textSpan: { start: 0, length: 0 }, definitions: [def] };
	const ls = {
		getDefinitionAndBoundSpan: () => result,
		getDefinitionAtPosition: () => [def],
	} as unknown as ts.LanguageService;
	return init({ typescript: {} as typeof ts }).create({
		languageService: ls,
		languageServiceHost: {},
		project: {},
		serverHost: {},
		config: {},
	} as unknown as ts.server.PluginCreateInfo);
}

// A DefinitionInfo the way tsserver reports it: the textSpan starts at the
// IDENTIFIER (`badge` in `export const badge: string;`), not at the statement.
function defForNamedExport(name: string): ts.DefinitionInfo {
	const statement = `export const ${name}: string;`;
	const statementStart = dtsText.indexOf(statement);
	expect(statementStart).toBeGreaterThanOrEqual(0); // emitted .d.ts contains it
	return {
		fileName: dtsPath,
		textSpan: {
			start: statementStart + "export const ".length,
			length: name.length,
		},
		kind: "const" as ts.ScriptElementKind,
		name,
		containerName: "",
		containerKind: "" as ts.ScriptElementKind,
	};
}

function remap(def: ts.DefinitionInfo): ts.DefinitionInfo | undefined {
	const proxy = makeProxy(def);
	return proxy.getDefinitionAndBoundSpan("x.tsx", 0)?.definitions?.[0];
}

const lineOfOffset = (text: string, offset: number): number =>
	text.slice(0, offset).split("\n").length - 1;

describe("generated .d.ts format (what the plugin navigates through)", () => {
	it("emits both import shapes and the sourceMappingURL trailer", () => {
		expect(dtsText).toContain("declare const styles: {");
		expect(dtsText).toContain("export default styles;");
		expect(dtsText).toContain("export const badge: string;");
		expect(dtsText).toContain("export const badgeLg: string;"); // camelCase alias
		expect(dtsText).toContain('readonly "badge-lg": string;'); // original key
		expect(dtsText).toContain(
			"//# sourceMappingURL=Badge.module.scss.d.ts.map",
		);
	});
});

describe("go-to-definition through the REAL generated .d.ts.map", () => {
	it("flat class → the exact .scss selector, spanning the whole name", () => {
		const out = remap(defForNamedExport("badge"));
		expect(out?.fileName).toBe(scssPath);
		expect(out?.textSpan.start).toBe(SCSS.indexOf("badge")); // inside `.badge`
		expect(out?.textSpan.length).toBe("badge".length);
	});

	it("camelCase alias (badgeLg) → the original kebab selector (.badge-lg)", () => {
		const out = remap(defForNamedExport("badgeLg"));
		expect(out?.fileName).toBe(scssPath);
		expect(out?.textSpan.start).toBe(SCSS.indexOf("badge-lg"));
		expect(out?.textSpan.length).toBe("badge-lg".length); // kebab span included
	});

	it("nested BEM class (&__icon) → its real nested line via the chained map", () => {
		const out = remap(defForNamedExport("badge__icon"));
		expect(out?.fileName).toBe(scssPath);
		const expectedLine = SCSS.split("\n").findIndex((l) =>
			l.includes("&__icon"),
		);
		expect(lineOfOffset(SCSS, out?.textSpan.start ?? -1)).toBe(expectedLine);
	});

	it("the aggregate `styles` const → the top of the .scss", () => {
		// The `styles` identifier in `declare const styles: {` — line 0 carries no
		// class segment, so the plugin sends it to the .scss top.
		const start = dtsText.indexOf("styles");
		expect(start).toBeGreaterThanOrEqual(0);
		const out = remap({
			fileName: dtsPath,
			textSpan: { start, length: "styles".length },
			kind: "const" as ts.ScriptElementKind,
			name: "styles",
			containerName: "",
			containerKind: "" as ts.ScriptElementKind,
		});
		expect(out?.fileName).toBe(scssPath);
		expect(out?.textSpan.start).toBe(0);
	});
});
