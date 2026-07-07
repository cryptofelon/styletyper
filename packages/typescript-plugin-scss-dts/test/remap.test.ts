import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { encode } from "@jridgewell/sourcemap-codec";
import type ts from "typescript";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
// The plugin entry is a CJS `export = init` factory (for tsserver `require`).
// esbuild/vitest interop exposes it as the default import; the static rule can't
// see that, so disable it for this one line.
// oxlint-disable-next-line import/default -- `export =` factory is the default under esbuild interop
import init from "../src/index";

// ── Fixtures on disk (the plugin reads the sibling .d.ts + .d.ts.map) ──────────
let dir: string;
let dtsPath: string;
let scssPath: string;
let dtsContent: string;
let dtsNoMapPath: string;
let dtsNoSourcesPath: string;

const SCSS = ".btn {\n\tcolor: red;\n}\n\n.icon-lg {\n\tfont-size: 18px;\n}\n";

beforeAll(() => {
	dir = mkdtempSync(path.join(tmpdir(), "scss-ts-plugin-"));
	scssPath = path.join(dir, "Btn.module.scss");
	dtsPath = path.join(dir, "Btn.module.scss.d.ts");
	const mapPath = `${dtsPath}.map`;

	dtsContent = [
		"declare const styles: {", // line 0 (no segment → aggregate → .scss top)
		"\treadonly btn: string;", // line 1, `btn` at col 10
		"\treadonly iconLg: string;", // line 2
		"};", // line 3
		"export default styles;", // line 4
		"export const btn: string;", // line 5, `btn` at col 13
		"//# sourceMappingURL=Btn.module.scss.d.ts.map", // line 6
		"",
	].join("\n");

	// `.btn` selector is at scss line 0, col 1 (after the dot).
	const mappings = encode([
		[], // gen line 0
		[[10, 0, 0, 1]], // gen line 1 (readonly btn) → Btn.module.scss (0,1)
		[],
		[],
		[],
		[[13, 0, 0, 1]], // gen line 5 (export const btn) → (0,1)
	]);

	writeFileSync(scssPath, SCSS);
	writeFileSync(dtsPath, dtsContent);
	writeFileSync(
		mapPath,
		`${JSON.stringify({
			version: 3,
			file: "Btn.module.scss.d.ts",
			sources: ["Btn.module.scss"],
			names: [],
			mappings,
		})}\n`,
	);

	// A *.module.scss.d.ts with NO sibling .map → the plugin must pass it through.
	dtsNoMapPath = path.join(dir, "Bare.module.scss.d.ts");
	writeFileSync(
		dtsNoMapPath,
		"declare const styles: { readonly x: string };\nexport default styles;\n",
	);

	// A .d.ts whose .map has an empty `sources` array → no .scss to jump to, so
	// toScssTop must pass the definition through unchanged.
	dtsNoSourcesPath = path.join(dir, "NoSources.module.scss.d.ts");
	writeFileSync(
		dtsNoSourcesPath,
		"declare const styles: { readonly x: string };\nexport default styles;\n",
	);
	writeFileSync(
		`${dtsNoSourcesPath}.map`,
		`${JSON.stringify({
			version: 3,
			file: "NoSources.module.scss.d.ts",
			sources: [],
			names: [],
			mappings: "",
		})}\n`,
	);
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

function defAt(text: string): ts.DefinitionInfo {
	const start = dtsContent.indexOf(text);
	return {
		fileName: dtsPath,
		textSpan: { start, length: text.length },
		kind: "const" as ts.ScriptElementKind,
		name: text,
		containerName: "",
		containerKind: "" as ts.ScriptElementKind,
	};
}

describe("remap to .scss", () => {
	it("a class member (styles.btn) → the exact .scss selector line", () => {
		const proxy = makeProxy(defAt("btn: string"));
		const out = proxy.getDefinitionAndBoundSpan("x.tsx", 0)?.definitions?.[0];
		expect(out?.fileName).toBe(scssPath);
		expect(out?.textSpan.start).toBe(SCSS.indexOf("btn")); // start of `.btn`'s name
	});

	it("the aggregate `styles` (no class segment) → the top of the .scss", () => {
		const proxy = makeProxy(defAt("styles: {"));
		const out = proxy.getDefinitionAndBoundSpan("x.tsx", 0)?.definitions?.[0];
		expect(out?.fileName).toBe(scssPath);
		expect(out?.textSpan.start).toBe(0);
	});

	it("also remaps via getDefinitionAtPosition", () => {
		const proxy = makeProxy(defAt("btn: string"));
		const out = proxy.getDefinitionAtPosition("x.tsx", 0)?.[0];
		expect(out?.fileName).toBe(scssPath);
		expect(out?.textSpan.start).toBe(SCSS.indexOf("btn"));
	});

	it("a .module.scss.d.ts with no sibling .map → passthrough", () => {
		const def: ts.DefinitionInfo = {
			fileName: dtsNoMapPath,
			textSpan: { start: 0, length: 1 },
			kind: "const" as ts.ScriptElementKind,
			name: "x",
			containerName: "",
			containerKind: "" as ts.ScriptElementKind,
		};
		const proxy = makeProxy(def);
		const out = proxy.getDefinitionAndBoundSpan("x.tsx", 0)?.definitions?.[0];
		expect(out?.fileName).toBe(dtsNoMapPath);
	});

	it("a .d.ts.map with empty `sources` → passthrough (toScssTop has no .scss)", () => {
		const def: ts.DefinitionInfo = {
			fileName: dtsNoSourcesPath,
			textSpan: { start: 0, length: 6 }, // the aggregate `styles` → toScssTop
			kind: "const" as ts.ScriptElementKind,
			name: "styles",
			containerName: "",
			containerKind: "" as ts.ScriptElementKind,
		};
		const proxy = makeProxy(def);
		const out = proxy.getDefinitionAndBoundSpan("x.tsx", 0)?.definitions?.[0];
		expect(out?.fileName).toBe(dtsNoSourcesPath);
	});

	it("a non-scss definition is passed through unchanged", () => {
		const other: ts.DefinitionInfo = {
			fileName: "/somewhere/Other.ts",
			textSpan: { start: 5, length: 3 },
			kind: "const" as ts.ScriptElementKind,
			name: "x",
			containerName: "",
			containerKind: "" as ts.ScriptElementKind,
		};
		const proxy = makeProxy(other);
		const out = proxy.getDefinitionAndBoundSpan("x.tsx", 0)?.definitions?.[0];
		expect(out?.fileName).toBe("/somewhere/Other.ts");
		expect(out?.textSpan.start).toBe(5);
	});
});
