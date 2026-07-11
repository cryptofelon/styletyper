import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getCompiler } from "./compiler";
import { packageSpecifierImporter } from "./importer";
import type { CompileOptions } from "./options";
import type { SassSourceMap } from "./sourcemap";

export interface ExtractResult {
	/** Class names exactly as authored in the stylesheet, e.g. `["chip","size-sm",…]`. */
	classNames: string[];
	/** Compiled CSS (retained for source-map work / debugging). */
	css: string;
	/**
	 * sass's CSS→SCSS source map (`sourceMap: true`), used to pin nested/BEM class
	 * positions. Only set for the file-based compile — the `prelude` path compiles a
	 * concatenated string, so its source coordinates would be offset by the prelude.
	 */
	map?: SassSourceMap;
	/**
	 * Every file sass loaded for this compile — the stylesheet itself plus every
	 * `@use`d partial — as absolute fs paths. The content cache hashes this closure
	 * so an edit to any partial invalidates the dependent module. Non-`file:` URLs
	 * (none today, but sass permits them) are dropped.
	 */
	loadedFiles: string[];
}

/**
 * The load-bearing pipeline:
 *   1. Get the CSS. `.scss` / `.sass` are compiled by `sass-embedded` (native
 *      Dart Sass) via a shared async compiler (see compiler.ts); syntax is picked
 *      from the extension. `packageSpecifierImporter` resolves bare
 *      `@use "@scope/pkg/…"`; `NodePackageImporter` resolves `pkg:` URLs;
 *      `loadPaths` resolves bare relative ones. Plain `.css` skips Sass entirely
 *      (see the CSS-direct branch) and goes straight to step 2.
 *   2. Lightning CSS extracts the CSS-modules locals (Rust). The `exports` keys
 *      ARE the class names — no regex parsing of selectors.
 *
 * `source` is the raw stylesheet; we re-read it at the call site so the source
 * map can locate each class without a second disk read.
 */
export async function extractClasses(
	scssPath: string,
	source: string,
	opts: CompileOptions = {},
): Promise<ExtractResult> {
	// `prelude` is string concatenation, which is only well-defined when the file
	// shares the prelude's SCSS syntax. Indented `.sass` would mis-parse it and
	// plain `.css` forbids SCSS constructs — fail loud instead of miscompiling.
	if (opts.prelude && !scssPath.endsWith(".scss")) {
		throw new Error(
			`[styletyper] \`prelude\` is only supported for .scss files (SCSS syntax); got ${path.basename(scssPath)}`,
		);
	}
	let css: string;
	let map: SassSourceMap | undefined;
	let loadedFiles: string[];

	if (scssPath.endsWith(".css")) {
		// CSS-direct fast path: plain CSS needs no Sass compile. Every class name is
		// literal in the source — CSS nesting's `&` is a real parent selector, not
		// Sass-style name concatenation (`&__title`) — so the declaration map locates
		// every class by searching the source and never needs a CSS→source map. This
		// skips loading sass-embedded and spawning Dart Sass entirely for `.module.css`,
		// which is what makes it faster than routing plain CSS through the compiler.
		css = source;
		map = undefined;
		loadedFiles = [path.resolve(scssPath)];
	} else {
		const packageDir = opts.packageDir ?? process.cwd();
		// Loaded lazily (this branch only runs on a cache miss) so a fully cache-hit
		// run never pays to load the native sass-embedded binding.
		const { NodePackageImporter } = await import("sass-embedded");
		// Order: our exports-aware package-specifier importer first (handles bare
		// `@use "@scope/pkg/…"`), then NodePackageImporter for `pkg:` URLs.
		const importers = [
			packageSpecifierImporter(packageDir),
			new NodePackageImporter(packageDir),
		];
		const loadPaths = opts.loadPaths ?? [];
		// sass-embedded types `silenceDeprecations` as a union of known deprecation-id
		// literals (a snapshot that shifts across sass releases); the public API
		// accepts a plain string[], so cast at this one boundary. An unknown id fails
		// at runtime with a clear sass error instead of at compile time.
		const silenceDeprecations = opts.silenceDeprecations as never;
		try {
			const compiler = await getCompiler();
			// `sourceMap: true` gives the CSS→SCSS map used to pin nested/BEM classes.
			// For `prelude` we don't keep the map (the compiled string is prelude+source,
			// so its source coordinates would be offset) — flat classes still resolve by
			// searching the raw `source`.
			const result = opts.prelude
				? await compiler.compileStringAsync(opts.prelude + source, {
						url: pathToFileURL(scssPath),
						importers,
						loadPaths,
						silenceDeprecations,
					})
				: await compiler.compileAsync(scssPath, {
						importers,
						loadPaths,
						silenceDeprecations,
						sourceMap: true,
					});
			css = result.css;
			map =
				"sourceMap" in result ? (result.sourceMap as SassSourceMap) : undefined;
			loadedFiles = result.loadedUrls
				.filter((u) => u.protocol === "file:")
				.map((u) => fileURLToPath(u));
		} catch (err) {
			throw new Error(
				`[styletyper] SCSS compile failed for ${scssPath}: ${(err as Error).message}`,
				{ cause: err },
			);
		}
	}

	let classNames: string[];
	try {
		const { transform } = await import("lightningcss");
		const { exports } = transform({
			filename: scssPath,
			code: Buffer.from(css),
			cssModules: true,
			analyzeDependencies: false,
		});
		// Sort for DETERMINISTIC output: Lightning CSS's `exports` object key order
		// is not stable across runs, so unsorted keys would churn the emitted
		// `.d.ts`/`.d.ts.map` even when nothing changed — defeating `writeIfChanged`
		// (generate.ts) and invalidating downstream incremental-typecheck caches for
		// no reason. Order is irrelevant to typing and to source-map correctness
		// (each token maps by its own `origin`), so a stable sort is a pure win.
		// Codepoint order (default) is locale-independent and reproducible.
		classNames = exports ? Object.keys(exports).sort() : [];
	} catch (err) {
		throw new Error(
			`[styletyper] CSS-modules extraction failed for ${scssPath}: ${(err as Error).message}`,
			{ cause: err },
		);
	}

	return { classNames, css, map, loadedFiles };
}
