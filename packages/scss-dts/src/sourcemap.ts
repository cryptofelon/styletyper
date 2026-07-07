import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	decode,
	encode,
	type SourceMapSegment,
} from "@jridgewell/sourcemap-codec";
import type { EmittedToken } from "./emit";

interface Pos {
	/** 0-based line. */
	line: number;
	/** 0-based column. */
	column: number;
}

// Offsets of each line's first character, so an index → (line, column) lookup is
// a binary search instead of a re-scan per class.
function lineStarts(source: string): number[] {
	const starts = [0];
	for (let i = 0; i < source.length; i++) {
		if (source.charCodeAt(i) === 10 /* \n */) starts.push(i + 1);
	}
	return starts;
}

function indexToPos(index: number, starts: number[]): Pos {
	let lo = 0;
	let hi = starts.length - 1;
	while (lo < hi) {
		const mid = (lo + hi + 1) >> 1;
		if (starts[mid] <= index) lo = mid;
		else hi = mid - 1;
	}
	return { line: lo, column: index - starts[lo] };
}

function escapeRegExp(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Blank out everything a class selector can't legally live in — block comments,
 * `// line` comments, and string literals (`"…"` / `'…'`) — by replacing their
 * inner characters with spaces (newlines preserved, so length and every offset
 * are unchanged). locateClasses then can't mistake a class name *mentioned in a
 * comment or string* (`/* use .btn *\/`, `content: ".btn"`, `@error ".btn"`) for
 * its real selector. Order matters: block comments first (so a `//` or quote
 * inside one is already gone), then line comments, then strings.
 *
 * Known limitation: `#{…}` interpolation and multi-line strings aren't modelled —
 * acceptable, since class selectors don't appear there in practice.
 */
function maskNonSelectorText(source: string): string {
	let s = source.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
	s = s.replace(/\/\/[^\n]*/g, (m) => " ".repeat(m.length));
	const blankInner = (m: string) => m[0] + " ".repeat(m.length - 2) + m[0];
	s = s.replace(/"(?:[^"\\\n]|\\.)*"/g, blankInner);
	s = s.replace(/'(?:[^'\\\n]|\\.)*'/g, blankInner);
	return s;
}

/**
 * Find each class's first `.<name>` selector in already-masked text (`searchable`
 * — comments/strings blanked, positions map 1:1 to the real text) in a SINGLE
 * pass via one alternation regex (no per-class compile). Used on both the raw
 * SCSS (flat classes) and the compiled CSS (nested classes, see below).
 */
function locateClasses(
	searchable: string,
	names: string[],
	starts: number[],
): Map<string, Pos> {
	const found = new Map<string, Pos>();
	if (names.length === 0) return found;
	// Longest-first so a name that's a strict prefix of another (`btn` vs `btn-lg`)
	// can't shadow the longer one in the alternation. The negative lookahead below
	// already guarantees this; ordering just makes the regex self-documenting.
	const alt = [...names]
		.sort((a, b) => b.length - a.length)
		.map(escapeRegExp)
		.join("|");
	const re = new RegExp(`\\.(${alt})(?![A-Za-z0-9_-])`, "g");
	for (let m = re.exec(searchable); m !== null; m = re.exec(searchable)) {
		// First occurrence wins; the negative lookahead lets a longer name (`btn-lg`)
		// match even when a prefix (`btn`) is an earlier alternative.
		if (!found.has(m[1])) found.set(m[1], indexToPos(m.index + 1, starts));
	}
	return found;
}

/** Minimal shape of the sass-embedded CSS→SCSS source map we consume. */
export interface SassSourceMap {
	sources: (string | null)[];
	mappings: string;
	sourcesContent?: (string | null)[];
}

// Does a sass-map source entry refer to the .scss we're generating types for?
function sourceIsScss(src: string | null, scssPath: string): boolean {
	if (!src) return false;
	let resolved = src;
	if (src.startsWith("file:")) {
		try {
			resolved = fileURLToPath(src);
		} catch {
			return false;
		}
	}
	return (
		path.resolve(resolved) === path.resolve(scssPath) ||
		path.basename(resolved) === path.basename(scssPath)
	);
}

// Closest segment on a line with generatedColumn <= `col` (the css-modules export
// for a class points at its selector; we find where that selector sits in the CSS).
function segmentAt(
	segments: SourceMapSegment[] | undefined,
	col: number,
): SourceMapSegment | undefined {
	if (!segments) return undefined;
	let best: SourceMapSegment | undefined;
	for (const seg of segments) {
		if (seg[0] <= col && (best === undefined || seg[0] > best[0])) best = seg;
	}
	return best;
}

/**
 * Exact positions for nested/BEM classes via a CHAINED source map. A class
 * authored as `&__title` (or any nesting / `@extend`) isn't literal in the SCSS,
 * but the sass-compiled CSS DOES contain it as `.block__title`. We locate it in
 * the compiled CSS and trace it back to the SCSS through sass's own CSS→SCSS map
 * (`sourceMap: true`). Only positions that trace to `scssPath` itself are returned
 * (a class defined in an `@use`d partial maps to that other file — left to the
 * raw-source / file-top fallback rather than emitting a multi-source map here).
 */
function traceNestedPositions(
	css: string,
	sassMap: SassSourceMap | undefined,
	names: string[],
	scssPath: string,
): Map<string, Pos> {
	const out = new Map<string, Pos>();
	if (!sassMap || names.length === 0) return out;
	const decoded = decode(sassMap.mappings);
	const cssPos = locateClasses(
		maskNonSelectorText(css),
		names,
		lineStarts(css),
	);
	for (const [name, pos] of cssPos) {
		const seg = segmentAt(decoded[pos.line], pos.column);
		if (!seg || seg.length < 4) continue;
		const srcIdx = seg[1];
		const srcLine = seg[2];
		const srcCol = seg[3];
		if (srcIdx === undefined || srcLine === undefined || srcCol === undefined) {
			continue;
		}
		if (!sourceIsScss(sassMap.sources[srcIdx] ?? null, scssPath)) continue;
		out.set(name, { line: srcLine, column: srcCol });
	}
	return out;
}

export interface DeclarationMap {
	version: 3;
	file: string;
	sources: string[];
	names: string[];
	mappings: string;
}

/**
 * Build a v3 declaration source map: each emitted class identifier in the `.d.ts`
 * maps back to its definition in the `.scss`, so "Go to Definition" lands in the
 * SCSS (in any editor honoring declaration maps — no IDE plugin, so plain editors
 * and AI agents benefit).
 *
 * Flat classes are located by searching the raw SCSS directly. Nested/BEM classes
 * (not literal in the source) are resolved via the chained sass CSS→SCSS map when
 * `chained` is supplied; anything still unresolved falls back to the file top.
 */
export function buildDeclarationMap(
	tokens: EmittedToken[],
	scssSource: string,
	scssFileName: string,
	dtsFileName: string,
	chained?: { css: string; sassMap?: SassSourceMap; scssPath: string },
): DeclarationMap {
	const starts = lineStarts(scssSource);
	const origins = [...new Set(tokens.map((t) => t.origin))];
	// 1) Flat classes — exact, by searching the masked SCSS (no map required).
	const flat = locateClasses(maskNonSelectorText(scssSource), origins, starts);
	// 2) The rest (`&__x`, `@extend`, …, not literal in source) — chained sass map.
	const missing = origins.filter((o) => !flat.has(o));
	const nested = chained
		? traceNestedPositions(
				chained.css,
				chained.sassMap,
				missing,
				chained.scssPath,
			)
		: new Map<string, Pos>();
	const TOP: Pos = { line: 0, column: 0 };
	const posOf = (origin: string): Pos =>
		flat.get(origin) ?? nested.get(origin) ?? TOP;

	const maxLine = tokens.reduce((acc, t) => Math.max(acc, t.line), 0);
	const mappings: SourceMapSegment[][] = Array.from(
		{ length: maxLine + 1 },
		() => [],
	);

	for (const token of tokens) {
		const pos = posOf(token.origin);
		// [generatedColumn, sourceIndex, originalLine, originalColumn] — absolute;
		// `encode` handles the relative VLQ delta encoding.
		mappings[token.line].push([token.column, 0, pos.line, pos.column]);
	}

	// NO `sourcesContent`: TypeScript's declaration-map follower explicitly
	// refuses maps with inlined sources (`services/sourcemaps.ts`:
	// `if (map.sourcesContent && map.sourcesContent.some(isString)) return undefined`).
	// Leaving it out is what makes tsserver's NATIVE Go-to-Definition follow this
	// map into the `.scss` with no plugin and no editor setup — the stylesheet
	// always sits next to the map, so inlining it would buy nothing anyway.
	// Pinned by test/tsserver.integration.test.ts against a real tsserver.
	return {
		version: 3,
		file: dtsFileName,
		sources: [scssFileName],
		names: [],
		mappings: encode(mappings),
	};
}
