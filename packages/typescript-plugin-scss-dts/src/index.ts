import { readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { decode, type SourceMapSegment } from "@jridgewell/sourcemap-codec";
import type * as ts from "typescript";
import { lruGet, lruSet } from "./cache";

// A TypeScript language-service plugin that makes "Go to Definition" on a
// CSS-module class member (`styles.tooltip`) jump to the actual `.scss` class,
// instead of stopping at the generated `*.module.scss.d.ts`.
//
// WHY THIS EXISTS: TypeScript follows declaration source maps (`.d.ts.map`) for
// Go-to-Definition only when the mapped source has a recognized *script*
// extension (`.ts`/`.tsx`/`.js`/…). It refuses to navigate to a `.scss`
// (verified). So the maps `@anterra/scss-dts` emits are correct but TS won't
// follow them. This plugin closes that gap: on a definition landing in a
// `*.module.scss.d.ts`, it reads the sibling `.d.ts.map`, remaps the position to
// the `.scss`, and returns that. No sass, no parsing — it just consumes the map
// the generator already wrote. Editor-only (the real `.d.ts` still powers types,
// autocomplete, CI, and AI agents).

const DTS_SUFFIX = ".module.scss.d.ts";

// ── line/offset helpers ──────────────────────────────────────────────────────
function computeLineStarts(text: string): number[] {
	const starts = [0];
	for (let i = 0; i < text.length; i++) {
		if (text.charCodeAt(i) === 10 /* \n */) starts.push(i + 1);
	}
	return starts;
}

function offsetToLineColumn(
	offset: number,
	starts: number[],
): { line: number; column: number } {
	let lo = 0;
	let hi = starts.length - 1;
	while (lo < hi) {
		const mid = (lo + hi + 1) >> 1;
		if (starts[mid] <= offset) lo = mid;
		else hi = mid - 1;
	}
	return { line: lo, column: offset - starts[lo] };
}

function lineColumnToOffset(
	line: number,
	column: number,
	starts: number[],
): number {
	if (line < 0 || line >= starts.length) return 0;
	return starts[line] + column;
}

// ── mtime-keyed LRU caches (tsserver is long-lived; files change on save) ─────
// Bounded (see ./cache) so a days-long editor session over a large SCSS project
// can't grow RAM without limit. Entries are dropped on stat/read/parse failure,
// so deleted or broken files don't linger; the mtime check keeps content correct.
// Note: each reader does statSync (for mtime) then readFileSync separately — a
// benign TOCTOU window. If the file is swapped between the two calls, the worst
// case is one stale navigation, self-corrected on the next lookup (new mtime).
interface FileEntry {
	mtimeMs: number;
	text: string;
	lineStarts: number[];
}
const fileCache = new Map<string, FileEntry>();

function readFileCached(path: string): FileEntry | null {
	let mtimeMs: number;
	try {
		mtimeMs = statSync(path).mtimeMs;
	} catch {
		fileCache.delete(path); // file gone → drop any stale entry
		return null;
	}
	const cached = lruGet(fileCache, path);
	if (cached && cached.mtimeMs === mtimeMs) return cached;
	try {
		const text = readFileSync(path, "utf8");
		const entry: FileEntry = {
			mtimeMs,
			text,
			lineStarts: computeLineStarts(text),
		};
		lruSet(fileCache, path, entry);
		return entry;
	} catch {
		fileCache.delete(path);
		return null;
	}
}

interface MapEntry {
	mtimeMs: number;
	mappings: SourceMapSegment[][];
	sources: string[];
	dir: string;
}
const mapCache = new Map<string, MapEntry>();

function readMapCached(mapPath: string): MapEntry | null {
	let mtimeMs: number;
	try {
		mtimeMs = statSync(mapPath).mtimeMs;
	} catch {
		mapCache.delete(mapPath);
		return null;
	}
	const cached = lruGet(mapCache, mapPath);
	if (cached && cached.mtimeMs === mtimeMs) return cached;
	try {
		const raw = JSON.parse(readFileSync(mapPath, "utf8")) as {
			mappings: string;
			sources: string[];
		};
		const entry: MapEntry = {
			mtimeMs,
			mappings: decode(raw.mappings),
			sources: raw.sources ?? [],
			dir: dirname(mapPath),
		};
		lruSet(mapCache, mapPath, entry);
		return entry;
	} catch {
		mapCache.delete(mapPath); // malformed → don't keep a stale entry
		return null;
	}
}

// Length of the class-selector name at `start` in the .SCSS source (the
// navigation target), so the highlighted span covers the whole selector. `-` is
// included on purpose: SCSS class names are kebab-friendly (`.icon-lg`), unlike
// the camelCased identifiers the generator emits into the .d.ts.
const IDENTIFIER_CHAR = /[A-Za-z0-9_-]/;
function classNameLength(text: string, start: number): number {
	let end = start;
	while (end < text.length && IDENTIFIER_CHAR.test(text[end])) end++;
	return Math.max(1, end - start);
}

// Aggregate definitions — the `styles` const itself, the default export, or the
// import specifier — don't correspond to a single class, so there's no map
// segment for them. Send those to the TOP of the .scss for consistency, so
// clicking `styles` (or the import) still lands in the stylesheet rather than the
// generated .d.ts.
function toScssTop(def: ts.DefinitionInfo, map: MapEntry): ts.DefinitionInfo {
	const source = map.sources[0];
	if (!source) return def;
	const scssPath = resolve(map.dir, source);
	if (!readFileCached(scssPath)) return def;
	return {
		...def,
		fileName: scssPath,
		textSpan: { start: 0, length: 0 },
		contextSpan: undefined,
	};
}

// tsserver calls this factory with `{ typescript }`. We don't need the `ts`
// module at runtime (no node construction) — only `info.languageService` — so the
// param is unused; the import is type-only.
function init(_modules: { typescript: typeof ts }): ts.server.PluginModule {
	function remapDefinition(def: ts.DefinitionInfo): ts.DefinitionInfo {
		if (!def.fileName.endsWith(DTS_SUFFIX)) return def;
		const dts = readFileCached(def.fileName);
		if (!dts) return def;
		const map = readMapCached(`${def.fileName}.map`);
		if (!map) return def;

		const { line, column } = offsetToLineColumn(
			def.textSpan.start,
			dts.lineStarts,
		);
		// No segment on this line → the def is the aggregate `styles` const / default
		// export / the import itself, not a class member. Send it to the .scss top.
		const segments = map.mappings[line];
		if (!segments || segments.length === 0) return toScssTop(def, map);

		// Closest segment with generatedColumn <= the queried column.
		let best: SourceMapSegment | undefined;
		for (const seg of segments) {
			if (seg[0] <= column && (best === undefined || seg[0] > best[0]))
				best = seg;
		}
		if (best === undefined) return toScssTop(def, map);
		// A 4- or 5-tuple segment carries [genCol, sourceIndex, sourceLine, sourceCol].
		const sourceIndex = best[1];
		const sourceLine = best[2];
		const sourceColumn = best[3];
		if (
			sourceIndex === undefined ||
			sourceLine === undefined ||
			sourceColumn === undefined
		) {
			return toScssTop(def, map);
		}

		const source = map.sources[sourceIndex];
		if (!source) return def;
		const scssPath = resolve(map.dir, source);
		const scss = readFileCached(scssPath);
		if (!scss) return def;

		const start = lineColumnToOffset(sourceLine, sourceColumn, scss.lineStarts);
		return {
			...def,
			fileName: scssPath,
			textSpan: { start, length: classNameLength(scss.text, start) },
			// The original contextSpan pointed into the .d.ts — drop it.
			contextSpan: undefined,
		};
	}

	function create(info: ts.server.PluginCreateInfo): ts.LanguageService {
		const ls = info.languageService;
		const proxy = Object.create(null) as ts.LanguageService;
		// Generic pass-through proxy over every LS method (the standard TS-plugin
		// pattern); the two definition methods below are then overridden.
		for (const key of Object.keys(ls) as (keyof ts.LanguageService)[]) {
			const member = ls[key];
			(proxy as unknown as Record<string, unknown>)[key] = (
				...args: unknown[]
			) => (member as (...a: unknown[]) => unknown).apply(ls, args);
		}

		// VS Code's "Go to Definition" uses getDefinitionAndBoundSpan; keep the
		// bound span (in the .tsx) and only remap the definition targets.
		proxy.getDefinitionAndBoundSpan = (fileName, position) => {
			const result = ls.getDefinitionAndBoundSpan(fileName, position);
			if (!result?.definitions) return result;
			return {
				...result,
				definitions: result.definitions.map(remapDefinition),
			};
		};
		proxy.getDefinitionAtPosition = (fileName, position) => {
			const defs = ls.getDefinitionAtPosition(fileName, position);
			return defs?.map(remapDefinition);
		};

		return proxy;
	}

	return { create };
}

export = init;
