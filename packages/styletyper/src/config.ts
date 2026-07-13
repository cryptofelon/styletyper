// Optional config file for the `styletyper` CLI (and any programmatic caller that
// wants it). ONE convention, no juggling: a single `styletyper.config.mjs` in the
// working directory. `.mjs` is always parsed as ESM by Node regardless of whether
// the surrounding project is CommonJS or ESM — our CLI (a Node process) loads it,
// not the user's bundler — so it works everywhere on Node >= 20 with `export default`.
//
// It's entirely optional; most projects never need it. Vite users configure the
// plugin instead. It exists so CLI/API users have a persistent home for load paths,
// a shared prelude, etc., rather than retyping flags on every run. CLI flags still
// override whatever the file sets.
import { access } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { LocalsConvention } from "./options";

/** The single supported config filename, resolved from the working directory. */
export const CONFIG_FILENAME = "styletyper.config.mjs";

/**
 * Shape of the object a `styletyper.config.mjs` should `export default`. Every field
 * is optional and mirrors a CLI flag; paths are resolved relative to the config file
 * (i.e. the working directory).
 */
export interface StyletyperConfig {
	/** Directory to scan, relative to the config. Default `"src"`. */
	src?: string;
	/**
	 * Extra SCSS `loadPaths` for bare `@use "theme/…"` imports, relative to the
	 * config. The scanned source dir is always a load path; these add to it.
	 */
	loadPaths?: string[];
	/** Key convention to emit. Default `asIs` (match an unconfigured bundler). */
	localsConvention?: LocalsConvention;
	/**
	 * Dart Sass deprecation ids to silence, e.g. `["import", "global-builtin"]`.
	 */
	silenceDeprecations?: string[];
	/**
	 * Path to a `.scss` prelude injected before every `.scss` compile (the CLI
	 * equivalent of Vite's `additionalData`), relative to the config. SCSS-only:
	 * `.css`/`.sass` inputs are compiled without it.
	 */
	preludeFile?: string;
	/** Set `false` to disable the on-disk cache. Default `true`. */
	cache?: boolean;
}

/**
 * Identity helper that gives a `styletyper.config.mjs` editor autocomplete and
 * type-checking:
 *
 * ```js
 * import { defineConfig } from "styletyper";
 * export default defineConfig({ loadPaths: ["src/styles"] });
 * ```
 */
export function defineConfig(config: StyletyperConfig): StyletyperConfig {
	return config;
}

/**
 * Load `styletyper.config.mjs` from `cwd`, or return `{}` when absent. Called once
 * at CLI startup (before the file loop), never per stylesheet — a missing config is
 * a single `access()` that returns `ENOENT`, so it costs nothing when unused.
 */
export async function loadConfig(cwd: string): Promise<StyletyperConfig> {
	const configPath = path.join(cwd, CONFIG_FILENAME);
	try {
		await access(configPath);
	} catch {
		return {}; // no config file — the common case
	}
	let mod: { default?: unknown };
	try {
		// Absolute file URL so an out-of-project `.mjs` loads on every OS. ESM caches
		// by URL, so a second load in the same process is free.
		mod = (await import(pathToFileURL(configPath).href)) as {
			default?: unknown;
		};
	} catch (err) {
		throw new Error(
			`[styletyper] failed to load ${CONFIG_FILENAME}: ${(err as Error).message}`,
			{ cause: err },
		);
	}
	const config = mod.default;
	if (config == null || typeof config !== "object") {
		throw new Error(
			`[styletyper] ${CONFIG_FILENAME} must \`export default\` a config object`,
		);
	}
	assertConfigShape(config as Record<string, unknown>);
	return config as StyletyperConfig;
}

// Field-type validation so a config mistake ("loadPaths: 'src/styles'") reports
// as a clean [styletyper] error instead of a raw TypeError mid-run.
function assertConfigShape(config: Record<string, unknown>): void {
	const isStringArray = (v: unknown): boolean =>
		Array.isArray(v) && v.every((s) => typeof s === "string");
	const problems: string[] = [];
	if (config.src !== undefined && typeof config.src !== "string") {
		problems.push(`src must be a string`);
	}
	if (config.loadPaths !== undefined && !isStringArray(config.loadPaths)) {
		problems.push(`loadPaths must be an array of strings`);
	}
	if (
		config.silenceDeprecations !== undefined &&
		!isStringArray(config.silenceDeprecations)
	) {
		problems.push(`silenceDeprecations must be an array of strings`);
	}
	if (
		config.preludeFile !== undefined &&
		typeof config.preludeFile !== "string"
	) {
		problems.push(`preludeFile must be a string`);
	}
	if (config.cache !== undefined && typeof config.cache !== "boolean") {
		problems.push(`cache must be a boolean`);
	}
	if (problems.length > 0) {
		throw new Error(
			`[styletyper] invalid ${CONFIG_FILENAME}: ${problems.join("; ")}`,
		);
	}
}

const CONVENTIONS: readonly LocalsConvention[] = [
	"asIs",
	"camelCase",
	"dashes",
	"camelCaseOnly",
	"dashesOnly",
];

/** Raw CLI flag values (already parsed), before merging with the config file. */
export interface CliFlags {
	/** Positional scan dir, if any. */
	dir?: string;
	/** `--load-path` (repeatable). */
	loadPaths?: string[];
	/** `--locals-convention`. */
	localsConvention?: string;
	/** `--silence-deprecations` (CSV). */
	silenceDeprecations?: string;
	/** `--prelude-file`. */
	preludeFile?: string;
	/** `--no-cache`. */
	noCache?: boolean;
}

/** Settings after merging flags over config, with all paths resolved absolute. */
export interface ResolvedSettings {
	/** Absolute directory to scan. */
	srcDir: string;
	/** Absolute SCSS load paths — `srcDir` first, then the extra ones. */
	loadPaths: string[];
	localsConvention?: LocalsConvention;
	silenceDeprecations?: string[];
	/** Absolute path to the prelude file, or `undefined`. Not yet read. */
	preludeFile?: string;
	cacheEnabled: boolean;
}

/**
 * Merge CLI flags over the config file, resolving every path against `cwd`. Pure
 * (no IO) so precedence is unit-testable; the CLI does the file reads afterward.
 *
 * Precedence is uniform — a flag, when given, wins over the config value, which
 * wins over the built-in default. `--load-path` replaces the configured list when
 * any are passed (else the config's are used); `srcDir` is always the first load
 * path regardless. Throws on an invalid `localsConvention` from either source.
 */
export function resolveSettings(
	cwd: string,
	flags: CliFlags,
	config: StyletyperConfig,
): ResolvedSettings {
	const srcDir = path.resolve(cwd, flags.dir ?? config.src ?? "src");

	const cliLoadPaths = flags.loadPaths ?? [];
	const extra = (
		cliLoadPaths.length > 0 ? cliLoadPaths : (config.loadPaths ?? [])
	).map((p) => path.resolve(cwd, p));
	const loadPaths = [srcDir, ...extra];

	const convention = flags.localsConvention ?? config.localsConvention;
	if (convention && !CONVENTIONS.includes(convention as LocalsConvention)) {
		throw new Error(
			`[styletyper] invalid locals-convention "${convention}" (use ${CONVENTIONS.join(" | ")})`,
		);
	}

	const silenceDeprecations = flags.silenceDeprecations
		? flags.silenceDeprecations.split(",").map((s) => s.trim())
		: config.silenceDeprecations;

	const preludeFileRel = flags.preludeFile ?? config.preludeFile;
	const preludeFile = preludeFileRel
		? path.resolve(cwd, preludeFileRel)
		: undefined;

	// `--no-cache` forces off; otherwise config decides (default on).
	const cacheEnabled = flags.noCache ? false : config.cache !== false;

	return {
		srcDir,
		loadPaths,
		localsConvention: convention as LocalsConvention | undefined,
		silenceDeprecations,
		preludeFile,
		cacheEnabled,
	};
}
