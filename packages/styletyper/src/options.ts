// Shared option types + small string helpers used across the pipeline.
import type { DtsCache } from "./cache";

/**
 * How runtime class keys are exposed, mirroring css-loader / Vite's
 * `css.modules.localsConvention`:
 *  - `asIs`           → only the original key (`"size-xs"`), exactly as authored;
 *                       no camelCase alias. This is what an UNCONFIGURED bundler
 *                       exports at runtime — css-loader's default, Vite's default
 *                       (its `localsConvention` is `undefined` = no transform),
 *                       and Next.js — so it's our default too: the emitted keys
 *                       always match the runtime.
 *  - `camelCase`      → original (`"size-xs"`) **and** camelCased (`sizeXs`), for
 *                       bundlers configured with `localsConvention: "camelCase"`.
 *                       Camelization follows lodash rules (what postcss-modules
 *                       and css-loader use): dashes AND underscores are separators,
 *                       so BEM `card__title` → `cardTitle`.
 *  - `dashes`         → original + camelized, but ONLY dash separators camelize
 *                       (css-loader's `dashesCamelCase`): `card__title` stays.
 *  - `camelCaseOnly`  → only the camelCased key (`sizeXs`); the original is removed.
 *  - `dashesOnly`     → only the dash-camelized key; the original is removed.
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
	/**
	 * Key convention to emit. Defaults to `asIs` — the only convention that is
	 * correct against an unconfigured bundler (Vite, css-loader, and Next all
	 * export original keys only by default). Set it to match whatever
	 * `localsConvention` your bundler is configured with.
	 */
	localsConvention?: LocalsConvention;
	/**
	 * Optional content cache (see {@link DtsCache} / `createCache`). When set,
	 * `generateStylesheetDts` skips the compile for a stylesheet whose inputs are unchanged
	 * since the last run. The caller owns its lifecycle: create once, reuse across
	 * files, and `save()` at the end. Omit it for a pure, cache-free compile.
	 */
	cache?: DtsCache;
}

/**
 * css-loader's `dashesCamelCase` — used for the `dashes`/`dashesOnly` conventions.
 * ONLY dash separators camelize (`size-xs` → `sizeXs`; `card__title` unchanged).
 * The result is NOT guaranteed to be a valid identifier (a leading-digit class
 * `2-col` → `2Col`); callers gate through {@link isExportableIdentifier} before
 * emitting it as a named export, falling back to a quoted object key otherwise.
 */
export function dashesCamelCase(s: string): string {
	return s.replace(/-+(\w)/g, (_, c: string) => c.toUpperCase());
}

// Word splitter approximating lodash's `words()` for class-name input: runs of
// letters (split at lower→Upper and ACRONYMMore boundaries) and runs of digits.
// Separators (dashes, underscores, anything else) are dropped.
const WORDS_RE = /[A-Z]{2,}(?=[A-Z][a-z]|\b|$)|[A-Z]?[a-z]+|[A-Z]+|[0-9]+/g;

/**
 * lodash-style camelCase — what postcss-modules (Vite) and css-loader actually
 * apply for the `camelCase`/`camelCaseOnly` conventions. Unlike
 * {@link dashesCamelCase}, underscores are separators too (`card__title` →
 * `cardTitle`), a leading capital lowercases (`MyClass` → `myClass`), and
 * accents are stripped (`café` → `cafe`) — the types must mirror the exact keys
 * the bundler exports at runtime.
 */
export function lodashCamelCase(s: string): string {
	// NFD + strip combining marks ≈ lodash `deburr` for Latin input.
	const words = s
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.match(WORDS_RE);
	if (!words) return "";
	return words
		.map((w, i) =>
			i === 0
				? w.toLowerCase()
				: w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(),
		)
		.join("");
}

/** The camelizer a given convention uses (see {@link LocalsConvention}). */
export function camelizerFor(
	convention: LocalsConvention,
): (s: string) => string {
	return convention === "dashes" || convention === "dashesOnly"
		? dashesCamelCase
		: lodashCamelCase;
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
