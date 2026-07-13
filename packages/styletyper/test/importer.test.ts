import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { disposeCompiler } from "../src/compiler";
import { generateStylesheetDts } from "../src/generate";

// The package-specifier importer must honor the sass ecosystem's export
// conditions (`sass`, `style`, `default`) and must NEVER resolve a specifier
// to a JS file — that's how `@use "pkg/mixins"` works under Vite's sass
// resolver, and styletyper has to match it.

let dir: string;

function addPackage(
	name: string,
	pkgJson: object,
	files: Record<string, string>,
): void {
	const root = path.join(dir, "node_modules", name);
	mkdirSync(root, { recursive: true });
	writeFileSync(
		path.join(root, "package.json"),
		JSON.stringify({ name, version: "1.0.0", ...pkgJson }),
	);
	for (const [rel, content] of Object.entries(files)) {
		const full = path.join(root, rel);
		mkdirSync(path.dirname(full), { recursive: true });
		writeFileSync(full, content);
	}
}

beforeAll(() => {
	dir = mkdtempSync(path.join(tmpdir(), "styletyper-importer-"));
	// package.json so `dir` is a package root the importer can anchor at
	writeFileSync(
		path.join(dir, "package.json"),
		JSON.stringify({ name: "app", version: "0.0.0" }),
	);

	// exports map where the `sass` condition points at the stylesheet and
	// `default` at JS — plain require.resolve would pick the JS.
	addPackage(
		"mixpkg",
		{
			exports: {
				"./mixins": { sass: "./src/_mixins.scss", default: "./dist/mixins.js" },
			},
		},
		{
			"src/_mixins.scss": ".from-exports { color: teal; }\n",
			"dist/mixins.js": "module.exports = {};\n",
		},
	);

	// wildcard subpath exports, conditions nested under the pattern
	addPackage(
		"themepkg",
		{ exports: { "./theme/*": { sass: "./src/theme/*" } } },
		{ "src/theme/_colors.scss": ".from-wildcard { color: plum; }\n" },
	);

	// no exports map at all — legacy `sass` field for the bare specifier
	addPackage(
		"legacypkg",
		{ main: "./index.js", sass: "./styles/_index.scss" },
		{
			"index.js": "module.exports = {};\n",
			"styles/_index.scss": ".from-legacy { color: coral; }\n",
		},
	);

	// exports resolve ONLY to JS — the importer must stay out of the way
	addPackage(
		"jsonly",
		{ exports: { ".": "./index.js" } },
		{ "index.js": "module.exports = {};\n" },
	);
});
afterAll(async () => {
	await disposeCompiler();
	rmSync(dir, { recursive: true, force: true });
});

async function classesOf(scss: string): Promise<string[]> {
	const file = path.join(
		dir,
		`T${Math.floor(Math.random() * 1e9)}.module.scss`,
	);
	writeFileSync(file, scss);
	const { classNames } = await generateStylesheetDts(file, { packageDir: dir });
	return [...classNames].sort();
}

describe("packageSpecifierImporter — export conditions", () => {
	it('resolves the `sass` condition, not `default` JS ("mixpkg/mixins")', async () => {
		const classes = await classesOf(
			'@use "mixpkg/mixins";\n.own { color: red; }\n',
		);
		expect(classes).toEqual(["from-exports", "own"]);
	});

	it("resolves wildcard subpath patterns with partial resolution", async () => {
		const classes = await classesOf(
			'@use "themepkg/theme/colors";\n.own { color: red; }\n',
		);
		expect(classes).toEqual(["from-wildcard", "own"]);
	});

	it("falls back to the legacy `sass` package.json field without exports", async () => {
		const classes = await classesOf(
			'@use "legacypkg";\n.own { color: red; }\n',
		);
		expect(classes).toEqual(["from-legacy", "own"]);
	});

	it("never resolves to JS — a JS-only export errors cleanly, no mystery load", async () => {
		await expect(
			classesOf('@use "jsonly";\n.own { color: red; }\n'),
		).rejects.toThrow(/Can't find stylesheet/);
	});
});
