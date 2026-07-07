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

// Resolve a sass-map source entry (a `file:` URL or plain path) to an absolute
// filesystem path; undefined for anything non-navigable (`data:`, null, …).
function resolveSassSource(src: string | null): string | undefined {
	if (!src) return undefined;
	if (src.startsWith("file:")) {
		try {
			return fileURLToPath(src);
		} catch {
			return undefined;
		}
	}
	if (src.includes(":")) return undefined; // data:, embedded-sass schemes, …
	return path.resolve(src);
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

/** A traced class position: where it sits, and in WHICH file (absolute path). */
interface TracedPos extends Pos {
	/** Absolute path of the file the position belongs to. */
	sourcePath: string;
}

/**
 * Exact positions for classes that aren't literal in the source via a CHAINED
 * source map. A class authored as `&__title` (or any nesting / `@extend`) isn't
 * literal in the stylesheet, but the sass-compiled CSS DOES contain it as
 * `.block__title`. We locate it in the compiled CSS and trace it back through
 * sass's own CSS→source map (`sourceMap: true`). Positions may land in the
 * compiled file itself OR in an `@use`d partial — both are returned with their
 * owning file, and buildDeclarationMap emits a multi-source map so definitions
 * jump into the partial instead of falling back to the file top.
 */
function traceNestedPositions(
	css: string,
	sassMap: SassSourceMap | undefined,
	names: string[],
): Map<string, TracedPos> {
	const out = new Map<string, TracedPos>();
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
		const sourcePath = resolveSassSource(sassMap.sources[srcIdx] ?? null);
		if (!sourcePath) continue;
		out.set(name, { line: srcLine, column: srcCol, sourcePath });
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
 * maps back to its definition in the stylesheet, so "Go to Definition" lands in
 * the source (in any editor honoring declaration maps — no IDE plugin, so plain
 * editors and AI agents benefit).
 *
 * Flat classes are located by searching the raw stylesheet directly. Classes not
 * literal in the source (`&__x`, `@extend`, classes from `@use`d partials) are
 * resolved via the chained sass CSS→source map when `chained` is supplied — a
 * class defined in a partial gets the partial added to `sources` so the jump
 * lands in the partial itself. Anything still unresolved falls back to the file
 * top.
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
	// 1) Flat classes — exact, by searching the masked stylesheet (no map needed).
	const flat = locateClasses(maskNonSelectorText(scssSource), origins, starts);
	// 2) The rest (`&__x`, `@extend`, partial-defined, …) — chained sass map.
	const missing = origins.filter((o) => !flat.has(o));
	const nested = chained
		? traceNestedPositions(chained.css, chained.sassMap, missing)
		: new Map<string, TracedPos>();

	// Multi-source support: source 0 is always the stylesheet itself; each
	// distinct partial a class traces into becomes an additional source, relative
	// to the map's directory (the map sits next to the stylesheet).
	const sources = [scssFileName];
	const sourceIndexByPath = new Map<string, number>();
	const ownDir = chained ? path.dirname(path.resolve(chained.scssPath)) : "";
	if (chained) {
		sourceIndexByPath.set(path.resolve(chained.scssPath), 0);
	}
	const indexOfSource = (sourcePath: string): number => {
		const resolved = path.resolve(sourcePath);
		const existing = sourceIndexByPath.get(resolved);
		if (existing !== undefined) return existing;
		const rel = path.relative(ownDir, resolved).split(path.sep).join("/");
		const index = sources.push(rel) - 1;
		sourceIndexByPath.set(resolved, index);
		return index;
	};

	const TOP: Pos = { line: 0, column: 0 };
	const posOf = (origin: string): Pos & { sourceIndex: number } => {
		const flatPos = flat.get(origin);
		if (flatPos) return { ...flatPos, sourceIndex: 0 };
		const traced = nested.get(origin);
		if (traced) {
			return {
				line: traced.line,
				column: traced.column,
				sourceIndex: indexOfSource(traced.sourcePath),
			};
		}
		return { ...TOP, sourceIndex: 0 };
	};

	const maxLine = tokens.reduce((acc, t) => Math.max(acc, t.line), 0);
	const mappings: SourceMapSegment[][] = Array.from(
		{ length: maxLine + 1 },
		() => [],
	);

	for (const token of tokens) {
		const pos = posOf(token.origin);
		// [generatedColumn, sourceIndex, originalLine, originalColumn] — absolute;
		// `encode` handles the relative VLQ delta encoding.
		mappings[token.line].push([
			token.column,
			pos.sourceIndex,
			pos.line,
			pos.column,
		]);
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
		sources,
		names: [],
		mappings: encode(mappings),
	};
}
