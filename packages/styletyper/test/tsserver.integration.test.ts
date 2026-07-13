import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import serverHarness from "@typescript/server-harness";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { disposeCompiler } from "../src/compiler";
import { generateStylesheetDts } from "../src/generate";

// REAL-tsserver integration test. The generated `.d.ts.map` must be followed by
// tsserver's NATIVE declaration-map support — no language-service plugin, no
// tsconfig `plugins` entry, no editor setup. This guards the exact class of bug
// a LanguageService-level test cannot see: source-map following happens in the
// tsserver SESSION layer, so only driving the real server proves that
// Go-to-Definition lands in the `.scss`. (Notably: TypeScript silently refuses
// declaration maps that inline `sourcesContent` — see sourcemap.ts.)

const SCSS = [
	".card {",
	"  padding: 16px;",
	"",
	"  &__title {",
	"    font-weight: 600;",
	"  }",
	"",
	"  &--featured {",
	"    border-color: rebeccapurple;",
	"  }",
	"}",
	"",
	".card-compact {",
	"  padding: 8px;",
	"}",
	"",
].join("\n");

// The two sibling syntaxes ride the same pipeline — prove native jumping for
// them in the same server session.
const CSS = [".panel {", "  color: red;", "}", ""].join("\n");
const SASS = [
	".chip",
	"  color: red",
	"",
	"  &__icon",
	"    width: 1em",
	"",
].join("\n");

// Multi-source maps: a class defined in an @use'd partial jumps into the
// partial itself (tsserver follows multi-source declaration maps natively).
const PARTIAL = [".from-partial {", "  color: rebeccapurple;", "}", ""].join(
	"\n",
);
const BADGE = [
	'@use "./theme";',
	"",
	".badge {",
	"  color: blue;",
	"}",
	"",
].join("\n");

const CONSUMER = [
	'import styles from "./Card.module.scss";',
	'import { cardFeatured } from "./Card.module.scss";',
	'import panelStyles from "./Panel.module.css";',
	'import chipStyles from "./Chip.module.sass";',
	'import badgeStyles from "./Badge.module.scss";',
	"styles.card;",
	"styles.cardCompact;",
	"styles.card__title;",
	"cardFeatured;",
	"styles;",
	"panelStyles.panel;",
	"chipStyles.chip__icon;",
	"badgeStyles.fromPartial;",
	"",
].join("\n");

/** 1-based line number of the first line containing `needle`. */
function lineOf(text: string, needle: string): number {
	const idx = text.split("\n").findIndex((l) => l.includes(needle));
	expect(
		idx,
		`line containing ${JSON.stringify(needle)}`,
	).toBeGreaterThanOrEqual(0);
	return idx + 1;
}

/** 1-based { line, offset } of `needle` in `text` (first occurrence). */
function posOf(text: string, needle: string): { line: number; offset: number } {
	const lines = text.split("\n");
	for (let i = 0; i < lines.length; i++) {
		const col = lines[i].indexOf(needle);
		if (col >= 0) return { line: i + 1, offset: col + 1 };
	}
	throw new Error(`needle not found: ${needle}`);
}

interface FileSpan {
	file: string;
	start: { line: number; offset: number };
}

let dir: string;
let scssPath: string;
let cssPath: string;
let sassPath: string;
let partialPath: string;
let badgePath: string;
let consumerPath: string;
let server: ReturnType<typeof serverHarness.launchServer>;

async function definitionAt(needle: string): Promise<FileSpan[]> {
	// Request the definition at the START of `needle` in consumer.ts.
	const { line, offset } = posOf(CONSUMER, needle);
	const response = (await server.message({
		seq: 0,
		type: "request",
		command: "definition",
		arguments: { file: consumerPath, line, offset },
	})) as { body?: FileSpan[] };
	return response.body ?? [];
}

beforeAll(async () => {
	dir = mkdtempSync(path.join(tmpdir(), "styletyper-tsserver-"));
	scssPath = path.join(dir, "Card.module.scss");
	cssPath = path.join(dir, "Panel.module.css");
	sassPath = path.join(dir, "Chip.module.sass");
	consumerPath = path.join(dir, "consumer.ts");
	partialPath = path.join(dir, "_theme.scss");
	badgePath = path.join(dir, "Badge.module.scss");
	writeFileSync(scssPath, SCSS);
	writeFileSync(cssPath, CSS);
	writeFileSync(sassPath, SASS);
	writeFileSync(partialPath, PARTIAL);
	writeFileSync(badgePath, BADGE);
	writeFileSync(consumerPath, CONSUMER);
	const conv = { packageDir: dir, localsConvention: "camelCase" } as const;
	await generateStylesheetDts(scssPath, conv);
	await generateStylesheetDts(cssPath, conv);
	await generateStylesheetDts(sassPath, conv);
	await generateStylesheetDts(badgePath, conv);
	await disposeCompiler();

	const require = createRequire(import.meta.url);
	server = serverHarness.launchServer(
		require.resolve("typescript/lib/tsserver.js"),
		["--disableAutomaticTypingAcquisition"],
	);
	await server.message({
		seq: 0,
		type: "request",
		command: "updateOpen",
		arguments: {
			changedFiles: [],
			closedFiles: [],
			openFiles: [
				{
					file: consumerPath,
					fileContent: CONSUMER,
					projectRootPath: dir,
					scriptKindName: "TS",
				},
			],
		},
	});
}, 60_000);

afterAll(async () => {
	await server?.message({ command: "exit" });
	rmSync(dir, { recursive: true, force: true });
});

describe("native tsserver go-to-definition (no plugin, no tsconfig plugins)", () => {
	it("member access (styles.card) lands on the .card selector in the .scss", async () => {
		const defs = await definitionAt("card;");
		expect(defs).toHaveLength(1);
		expect(defs[0].file).toBe(scssPath); // the .scss — NOT the generated .d.ts
		expect(defs[0].start).toEqual({ line: 1, offset: 2 }); // `card` in `.card {`
	});

	it("camelCase alias (styles.cardCompact) lands on the kebab .card-compact selector", async () => {
		const defs = await definitionAt("cardCompact");
		expect(defs[0].file).toBe(scssPath);
		expect(defs[0].start).toEqual({
			line: lineOf(SCSS, ".card-compact"),
			offset: 2,
		});
	});

	it("nested BEM class (styles.card__title) lands on the &__title line", async () => {
		const defs = await definitionAt("card__title");
		expect(defs[0].file).toBe(scssPath);
		expect(defs[0].start.line).toBe(lineOf(SCSS, "&__title"));
	});

	it("named import (cardFeatured) lands on the &--featured line", async () => {
		const defs = await definitionAt("cardFeatured;");
		expect(defs[0].file).toBe(scssPath);
		expect(defs[0].start.line).toBe(lineOf(SCSS, "&--featured"));
	});

	it("the aggregate `styles` lands in the .scss", async () => {
		const defs = await definitionAt("styles;");
		expect(defs[0].file).toBe(scssPath);
	});

	it(".module.css member (panelStyles.panel) lands in the .css", async () => {
		const defs = await definitionAt("panel;");
		expect(defs[0].file).toBe(cssPath);
		expect(defs[0].start).toEqual({ line: 1, offset: 2 });
	});

	it(".module.sass nested member (chipStyles.chip__icon) lands on the indented &__icon", async () => {
		const defs = await definitionAt("chip__icon");
		expect(defs[0].file).toBe(sassPath);
		expect(defs[0].start.line).toBe(lineOf(SASS, "&__icon"));
	});

	it("a class defined in an @use'd partial lands in the PARTIAL (multi-source map)", async () => {
		const defs = await definitionAt("fromPartial");
		expect(defs[0].file).toBe(partialPath); // _theme.scss, not Badge.module.scss
		// Chained positions point at the selector START (the `.` of `.from-partial`);
		// flat classes in the file itself point after the dot. Cosmetic difference.
		expect(defs[0].start).toEqual({ line: 1, offset: 1 });
	});

	it("definitionAndBoundSpan (what VS Code sends) maps too", async () => {
		const { line, offset } = posOf(CONSUMER, "card;");
		const response = (await server.message({
			seq: 0,
			type: "request",
			command: "definitionAndBoundSpan",
			arguments: { file: consumerPath, line, offset },
		})) as { body?: { definitions: FileSpan[] } };
		const defs = response.body?.definitions ?? [];
		expect(defs[0].file).toBe(scssPath);
		expect(defs[0].start).toEqual({ line: 1, offset: 2 });
	});
});
