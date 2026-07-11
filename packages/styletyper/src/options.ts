// Shared option types + small string helpers used across the pipeline.
import type { DtsCache } from "./cache";

/**
 * How runtime class keys are exposed, mirroring css-loader / Vite's
 * `css.modules.localsConvention`:
 *  - `asIs`           → only the original key (`"size-xs"`), exactly as authored;
 *                       no camelCase alias. This is css-loader's own default and
 *                       what **Next.js** exports at runtime — set it for Next so
 *                       the emitted keys match Next's runtime exactly.
 *  - `camelCase`      → original (`"size-xs"`) **and** camelCased (`sizeXs`). Vite's
 *                       default; both keys exist at runtime, so we type both.
 *  - `dashes`         → same as `camelCase` for class names (only dash separators
 *                       are camelized, and that's all CSS class names have).
 *  - `camelCaseOnly`  → only the camelCased key (`sizeXs`); the original is removed.
 *  - `dashesOnly`     → only the camelCased key too (dashes camelized, original
 *                       removed) — NOT the original.
 */
export type LocalsConvention =
	| "asIs"
	| "camelCase"
	| "dashes"
	| "camelCaseOnly"
	| "dashesOnly";

export interface CompileOptions {
	/**
	 * Directory whose package resolution anchors `NodePackageImporter` — i.e. the
	 * package that owns the `.scss` file. Cross-package `@use "@scope/pkg/…"`
	 * resolves from here. Defaults to the file's nearest package root (Vite
	 * plugin) or `cwd` (CLI). NOTE: `NodePackageImporter` REQUIRES this (else
	 * sass-embedded throws "require.main.filename is not defined").
	 */
	packageDir?: string;
	/** Extra SCSS `loadPaths` for bare `@use "theme/…"` style imports. */
	loadPaths?: string[];
	/**
	 * SCSS prepended before compilation (rare — an injected prelude /
	 * `additionalData`). Only valid for `.scss` files: the concatenation is
	 * SCSS-syntax, so `.sass` (indented) and `.css` inputs reject it.
	 */
	prelude?: string;
	/**
	 * Dart Sass deprecation ids to silence, e.g. `["import", "global-builtin"]`
	 * (see https://sass-lang.com/documentation/js-api/interfaces/deprecations/).
	 * Default: none — every deprecation warns.
	 */
	silenceDeprecations?: string[];
}

export interface GenerateOptions extends CompileOptions {
	/** Key convention to emit. Defaults to `camelCase` (both keys). */
	localsConvention?: LocalsConvention;
	/**
	 * Optional content cache (see {@link DtsCache} / `createCache`). When set,
	 * `generateDts` skips the compile for a stylesheet whose inputs are unchanged
	 * since the last run. The caller owns its lifecycle: create once, reuse across
	 * files, and `save()` at the end. Omit it for a pure, cache-free compile.
	 */
	cache?: DtsCache;
}

/**
 * `size-xs` → `sizeXs` (css-loader's camelCase rule). The result is NOT guaranteed
 * to be a valid identifier (e.g. a leading-digit class `2-col` → `2Col`); callers
 * gate the output through {@link isExportableIdentifier} before emitting it as a
 * named export, falling back to a quoted object key otherwise.
 */
export function toCamelCase(s: string): string {
	return s.replace(/-+([a-zA-Z0-9])/g, (_, c: string) => c.toUpperCase());
}

/** Identifier-shaped key (can be an unquoted object member). */
export function isValidIdentifier(s: string): boolean {
	return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(s);
}

// Reserved words that are identifier-shaped but ILLEGAL as a `const` binding name
// (TS modules are strict mode), so they can't be a `export const <name>`. They're
// still fine as object property names — so such a class stays reachable via the
// default export (`import styles from … → styles.switch`), just not as a named
// export. (Empirically `switch` shows up as a class name; this guards the family.)
const RESERVED_WORDS = new Set([
	"break",
	"case",
	"catch",
	"class",
	"const",
	"continue",
	"debugger",
	"default",
	"delete",
	"do",
	"else",
	"enum",
	"export",
	"extends",
	"false",
	"finally",
	"for",
	"function",
	"if",
	"import",
	"in",
	"instanceof",
	"new",
	"null",
	"return",
	"super",
	"switch",
	"this",
	"throw",
	"true",
	"try",
	"typeof",
	"var",
	"void",
	"while",
	"with",
	// strict-mode reserved
	"implements",
	"interface",
	"let",
	"package",
	"private",
	"protected",
	"public",
	"static",
	"yield",
	"await",
]);

/** A key that can be emitted as a bare `export const <name>`. */
export function isExportableIdentifier(s: string): boolean {
	return isValidIdentifier(s) && !RESERVED_WORDS.has(s);
}
