import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { decode } from "@jridgewell/sourcemap-codec";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { disposeCompiler } from "../src/compiler";
import { generateStylesheetDts } from "../src/generate";

// FILE-FORMAT CONTRACT. The generated `X.module.scss.d.ts` + `X.module.scss.d.ts.map`
// pair is a public interface: TypeScript resolves the `.d.ts` via extension-append
// lookup, and tsserver's NATIVE declaration-map support follows the `.d.ts.map`
// into the `.scss` (proven end-to-end in tsserver.integration.test.ts). This test
// pins the shape so a refactor can't silently break either half.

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
let dtsText: string;
let map: {
	version: number;
	file: string;
	sources: string[];
	sourcesContent?: unknown;
	names: string[];
	mappings: string;
};

beforeAll(async () => {
	dir = mkdtempSync(path.join(tmpdir(), "styletyper-map-contract-"));
	scssPath = path.join(dir, "Badge.module.scss");
	writeFileSync(scssPath, SCSS);
	await generateStylesheetDts(scssPath, {
		packageDir: dir,
		localsConvention: "camelCase",
	});
	dtsText = readFileSync(`${scssPath}.d.ts`, "utf8");
	map = JSON.parse(readFileSync(`${scssPath}.d.ts.map`, "utf8"));
});
afterAll(async () => {
	await disposeCompiler();
	rmSync(dir, { recursive: true, force: true });
});

describe("emitted .d.ts contract", () => {
	it("default export + named exports + camelCase alias + original kebab key", () => {
		expect(dtsText).toContain("declare const styles: {");
		expect(dtsText).toContain("export default styles;");
		expect(dtsText).toContain("export const badge: string;");
		expect(dtsText).toContain("export const badgeLg: string;");
		expect(dtsText).toContain('readonly "badge-lg": string;');
	});
	it("ends with the sibling sourceMappingURL trailer", () => {
		expect(dtsText).toContain(
			"//# sourceMappingURL=Badge.module.scss.d.ts.map",
		);
	});
});

describe("emitted .d.ts.map contract", () => {
	it("is a v3 map whose single source is the sibling stylesheet (relative)", () => {
		expect(map.version).toBe(3);
		expect(map.file).toBe("Badge.module.scss.d.ts");
		expect(map.sources).toEqual(["Badge.module.scss"]);
	});

	it("does NOT inline sourcesContent — TypeScript refuses to follow maps that do", () => {
		// services/sourcemaps.ts: `if (map.sourcesContent && map.sourcesContent.some(isString))
		// return undefined;` — inlining the source would silently disable native
		// Go-to-Definition in every tsserver editor.
		expect(map.sourcesContent).toBeUndefined();
	});

	it("maps each class identifier to its selector position in the .scss", () => {
		const decoded = decode(map.mappings);
		const dtsLines = dtsText.split("\n");
		const scssLines = SCSS.split("\n");

		// Every mapped generated line must carry segments that point into source 0
		// at the class's authored position.
		const expectPos = (
			dtsNeedle: string,
			scssNeedle: string,
			scssCol: number,
		) => {
			const genLine = dtsLines.findIndex((l) => l.includes(dtsNeedle));
			expect(genLine, dtsNeedle).toBeGreaterThanOrEqual(0);
			const segs = decoded[genLine] ?? [];
			expect(segs.length, `segments for ${dtsNeedle}`).toBeGreaterThan(0);
			const [, srcIdx, srcLine, srcCol] = segs[0];
			expect(srcIdx).toBe(0);
			expect(srcLine).toBe(scssLines.findIndex((l) => l.includes(scssNeedle)));
			expect(srcCol).toBe(scssCol);
		};

		expectPos("export const badge:", ".badge {", 1); // after the `.`
		expectPos("export const badgeLg:", ".badge-lg", 1); // alias → kebab selector
		expectPos("export const badge__icon:", "&__icon", 1); // nested, via chained sass map
	});
});
