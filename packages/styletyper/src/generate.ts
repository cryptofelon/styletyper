import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { emitDts } from "./emit";
import { extractClasses } from "./extract";
import type { GenerateOptions } from "./options";
import { buildDeclarationMap } from "./sourcemap";

export interface GenerateResult {
	/** Class names extracted from the stylesheet (original, un-camelCased). */
	classNames: string[];
	/** True if either the `.d.ts` or `.d.ts.map` was (re)written. */
	wrote: boolean;
}

async function writeIfChanged(file: string, content: string): Promise<boolean> {
	// Skip-if-unchanged: avoids needless churn and, under `vite dev`, the HMR loop
	// that writing a watched file on every transform would otherwise cause.
	try {
		if ((await readFile(file, "utf8")) === content) return false;
	} catch {
		// Missing file → write it.
	}
	await writeFile(file, content);
	return true;
}

/**
 * Generate `<file>.d.ts` + `<file>.d.ts.map` next to a `*.module.{scss,css,sass}`
 * stylesheet (syntax picked from the extension). The `.d.ts` filename keeps the
 * full stylesheet extension (`X.module.scss.d.ts`, `X.module.css.d.ts`, …): TS
 * resolves `import "./X.module.scss"` to `X.module.scss.d.ts` via its
 * extension-append lookup, so no `allowArbitraryExtensions` flag is needed.
 */
export async function generateDts(
	scssPath: string,
	opts: GenerateOptions = {},
): Promise<GenerateResult> {
	// Content cache (opt-in): skip the sass + Lightning CSS compile entirely when
	// this stylesheet and its `@use` closure are byte-identical to the last run and
	// the outputs are still present. `wrote: false` — nothing was regenerated.
	if (opts.cache) {
		const hit = await opts.cache.isFresh(scssPath, opts);
		if (hit) return { classNames: hit.classNames, wrote: false };
	}

	const source = await readFile(scssPath, "utf8");
	const { classNames, css, map, loadedFiles } = await extractClasses(
		scssPath,
		source,
		opts,
	);

	const baseName = path.basename(scssPath);
	const dtsPath = `${scssPath}.d.ts`;
	const mapPath = `${scssPath}.d.ts.map`;
	const dtsFileName = `${baseName}.d.ts`;
	const mapFileName = `${baseName}.d.ts.map`;

	const { dts, tokens } = emitDts(
		classNames,
		mapFileName,
		opts.localsConvention ?? "camelCase",
	);
	const declMap = buildDeclarationMap(tokens, source, baseName, dtsFileName, {
		css,
		sassMap: map,
		scssPath,
	});

	const wroteDts = await writeIfChanged(dtsPath, dts);
	const wroteMap = await writeIfChanged(
		mapPath,
		`${JSON.stringify(declMap)}\n`,
	);

	// Record the compiled closure so the next run can short-circuit above.
	await opts.cache?.record(scssPath, opts, classNames, loadedFiles);

	return { classNames, wrote: wroteDts || wroteMap };
}
