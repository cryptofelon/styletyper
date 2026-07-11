import { watch } from "node:fs";
import path from "node:path";
import {
	createCache,
	disposeCompiler,
	type DtsCache,
	generateDts,
	type GenerateOptions,
	isModuleStylesheet,
	type LocalsConvention,
	scanModuleStylesheets,
} from "styletyper";
import type { NextConfig } from "next";

// Next passes a phase string to a config function. These are Next's stable
// constants (from `next/constants`); hardcoded so the package needs no runtime
// dependency on `next` — the type import above is erased at build time.
const PHASE_DEVELOPMENT_SERVER = "phase-development-server";
const PHASE_PRODUCTION_BUILD = "phase-production-build";

export interface StyletyperNextOptions {
	/**
	 * Directory to scan for `*.module.{scss,css,sass}`, relative to `cwd`.
	 * Default `"app"` (the App Router). Use `"src"` for `src/`-based projects.
	 */
	src?: string;
	/**
	 * Key convention. Default `"asIs"` — Next's CSS Modules don't camelCase class
	 * names, so `asIs` (original names only) makes the generated keys match Next's
	 * runtime exactly. Set another value only if you've configured Next's
	 * css-loader convention yourself.
	 */
	localsConvention?: LocalsConvention;
	/** Extra SCSS `loadPaths` for bare `@use "theme/…"`, relative to `cwd`. */
	loadPaths?: string[];
	/** Dart Sass deprecation ids to silence, e.g. `["import"]`. */
	silenceDeprecations?: string[];
	/** Working directory. Default `process.cwd()` (correct for `next dev`/`build`). */
	cwd?: string;
}

/** A Next config: an object, or a (possibly async) function of the phase. */
export type NextConfigInput =
	| NextConfig
	| ((
			phase: string,
			context: { defaultConfig: NextConfig },
	  ) => NextConfig | Promise<NextConfig>);

/** The wrapped config Next receives — always the awaited function form. */
export type StyletyperNextConfig = (
	phase: string,
	context: { defaultConfig: NextConfig },
) => Promise<NextConfig>;

/**
 * Wrap a Next.js config so styletyper generates a per-class `.d.ts` (+
 * `.d.ts.map`) next to every `*.module.{scss,css,sass}` — for the whole app on
 * `next build`, and live on save in `next dev`. F12 on `styles.foo` then jumps to
 * the selector in the stylesheet (tsserver follows the map natively; no editor
 * plugin).
 *
 * It runs in-process via the styletyper engine — no CLI, no second process — and
 * is bundler-agnostic: it hooks Next's awaited async config rather than the
 * bundler, so it works with both webpack and Turbopack. Because the config is
 * awaited before Next compiles or typechecks, the generated types are always in
 * place first.
 *
 * ```js
 * // next.config.mjs
 * import withStyletyper from "next-plugin-styletyper";
 * export default withStyletyper({ eslint: { ignoreDuringBuilds: true } });
 * ```
 */
export function withStyletyper(
	nextConfig: NextConfigInput = {},
	options: StyletyperNextOptions = {},
): StyletyperNextConfig {
	// Guard against Next evaluating the config more than once in a single process:
	// generate/watch exactly once, but always resolve the user's config.
	let started = false;
	return async (phase, context): Promise<NextConfig> => {
		if (
			!started &&
			(phase === PHASE_DEVELOPMENT_SERVER || phase === PHASE_PRODUCTION_BUILD)
		) {
			started = true;
			await run(phase, options);
		}
		return typeof nextConfig === "function"
			? nextConfig(phase, context)
			: nextConfig;
	};
}

export default withStyletyper;

/** Initial full generation (awaited), then watch in dev / tear down in build. */
async function run(
	phase: string,
	options: StyletyperNextOptions,
): Promise<void> {
	const cwd = path.resolve(options.cwd ?? process.cwd());
	const srcDir = path.resolve(cwd, options.src ?? "app");
	const cache = await createCache(cwd);
	const genOptions: GenerateOptions = {
		packageDir: cwd,
		loadPaths: [
			srcDir,
			...(options.loadPaths ?? []).map((p) => path.resolve(cwd, p)),
		],
		localsConvention: options.localsConvention ?? "asIs",
		silenceDeprecations: options.silenceDeprecations,
		cache,
	};

	// Awaited so every stylesheet's types exist before Next compiles/typechecks.
	const files = await scanModuleStylesheets(srcDir);
	await Promise.all(files.map((f) => generateOne(f, genOptions)));
	await cache.save();

	if (phase === PHASE_DEVELOPMENT_SERVER) {
		startWatcher(srcDir, genOptions, cache);
	} else {
		// Build: no watcher — free the embedded-Sass process so `next build` exits.
		await disposeCompiler();
	}
}

async function generateOne(file: string, opts: GenerateOptions): Promise<void> {
	try {
		await generateDts(file, opts);
	} catch (err) {
		// A compile error surfaces again (and more clearly) when Next compiles the
		// same stylesheet — just log here and keep going so config loading succeeds.
		console.error((err as Error).message);
	}
}

/**
 * Watch the source dir and regenerate a changed stylesheet's types. Debounced
 * (editors emit several events per save). `fs.watch(recursive)` is supported on
 * macOS and Windows always, and on Linux since kernel 5.14.
 */
function startWatcher(
	srcDir: string,
	opts: GenerateOptions,
	cache: DtsCache,
): void {
	const pending = new Set<string>();
	let timer: ReturnType<typeof setTimeout> | undefined;
	const flush = (): void => {
		timer = undefined;
		const batch = [...pending];
		pending.clear();
		void (async () => {
			await Promise.all(batch.map((f) => generateOne(f, opts)));
			await cache.save();
		})();
	};
	watch(srcDir, { recursive: true }, (_event, filename) => {
		if (!filename || !isModuleStylesheet(filename.toString())) return;
		pending.add(path.resolve(srcDir, filename.toString()));
		if (timer) clearTimeout(timer);
		timer = setTimeout(flush, 50);
	});
}
