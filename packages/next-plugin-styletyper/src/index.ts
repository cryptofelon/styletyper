import { existsSync, watch } from "node:fs";
import path from "node:path";
import {
	cleanOrphanDts,
	createCache,
	disposeCompiler,
	type DtsCache,
	generateStylesheetDts,
	type GenerateOptions,
	hasSkippedSegment,
	isModuleStylesheet,
	type LocalsConvention,
	removeGeneratedOutputs,
	scanModuleStylesheets,
} from "styletyper";
import type { NextConfig } from "next";

// Next passes a phase string to a config function. These are Next's stable
// constants (from `next/constants`); hardcoded so the package needs no runtime
// dependency on `next` — the type import above is erased at build time.
const PHASE_DEVELOPMENT_SERVER = "phase-development-server";
const PHASE_PRODUCTION_BUILD = "phase-production-build";

// `next dev`/`next build` evaluate the config in the CLI process AND again in a
// spawned worker. The worker inherits the CLI's env, so this sentinel makes
// exactly one process (the first) generate and watch — not two watchers and two
// embedded-Sass processes doing double work.
const ENV_SENTINEL = "__STYLETYPER_NEXT__";

// When `src` isn't given: the first of these that exists is scanned. Covers the
// App Router (`app/`), `src/` layouts (incl. `src/app`), and the Pages Router.
const AUTO_DETECT_DIRS = ["app", "src", "pages"] as const;

export interface StyletyperNextOptions {
	/**
	 * Directory to scan for `*.module.{scss,css,sass}`, relative to `cwd`.
	 * Default: auto-detect — the first of `app/`, `src/`, `pages/` that exists.
	 * If the directory doesn't exist (explicit or detected), the plugin warns
	 * and skips generation; it never fails the config.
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
	// Next can evaluate the config several times in one process, and again in a
	// spawned worker. The stored promise makes every in-process evaluation await
	// the SAME run — so "types exist before Next compiles" holds for each of
	// them — while the env sentinel keeps a second process from duplicating the
	// generation and the watcher.
	let runPromise: Promise<void> | undefined;
	return async (phase, context): Promise<NextConfig> => {
		if (
			phase === PHASE_DEVELOPMENT_SERVER ||
			phase === PHASE_PRODUCTION_BUILD
		) {
			if (runPromise === undefined && !process.env[ENV_SENTINEL]) {
				process.env[ENV_SENTINEL] = "1";
				runPromise = run(phase, options);
			}
			if (runPromise) await runPromise;
		}
		return typeof nextConfig === "function"
			? nextConfig(phase, context)
			: nextConfig;
	};
}

export default withStyletyper;

/**
 * The directory to scan: an explicit `src` resolved against `cwd`, or the first
 * existing auto-detect candidate. `undefined` when nothing usable exists — the
 * caller warns and skips instead of letting `fs.watch` throw ENOENT (which
 * would abort `next dev` at config load).
 */
function resolveSrcDir(
	cwd: string,
	src: string | undefined,
): string | undefined {
	if (src !== undefined) {
		const dir = path.resolve(cwd, src);
		return existsSync(dir) ? dir : undefined;
	}
	for (const candidate of AUTO_DETECT_DIRS) {
		const dir = path.resolve(cwd, candidate);
		if (existsSync(dir)) return dir;
	}
	return undefined;
}

/** Initial full generation (awaited), then watch in dev / tear down in build. */
async function run(
	phase: string,
	options: StyletyperNextOptions,
): Promise<void> {
	const cwd = path.resolve(options.cwd ?? process.cwd());
	const srcDir = resolveSrcDir(cwd, options.src);
	if (srcDir === undefined) {
		const missing =
			options.src !== undefined
				? path.resolve(cwd, options.src)
				: `none of ${AUTO_DETECT_DIRS.map((d) => `${d}/`).join(", ")} exist under ${cwd}`;
		console.warn(
			`[styletyper] scan dir not found: ${missing} — no types generated`,
		);
		return; // config still resolves; nothing to generate or watch
	}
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
	// The orphan sweep removes typings whose stylesheet was deleted since the
	// last run, so imports of dead stylesheets fail the typecheck instead of
	// passing against stale .d.ts files.
	const [files, orphans] = await Promise.all([
		scanModuleStylesheets(srcDir),
		cleanOrphanDts(srcDir),
	]);
	if (orphans.length > 0) {
		console.log(
			`[styletyper] removed stale typings for ${orphans.length} deleted stylesheet(s)`,
		);
	}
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
		await generateStylesheetDts(file, opts);
	} catch (err) {
		// The stylesheet vanished between the event/scan and the compile (deleted
		// or renamed) — remove its generated outputs instead of logging sass's
		// ENOENT; the orphan .d.ts would otherwise keep typechecking forever.
		if (!existsSync(file)) {
			await removeGeneratedOutputs(file);
			return;
		}
		// A compile error surfaces again (and more clearly) when Next compiles the
		// same stylesheet — just log here and keep going so config loading succeeds.
		console.error((err as Error).message);
	}
}

/**
 * Watch the source dir and regenerate changed stylesheets' types. Debounced
 * (editors emit several events per save). `fs.watch(recursive)` is supported on
 * macOS and Windows always, and on Linux since kernel 5.14.
 */
function startWatcher(
	srcDir: string,
	opts: GenerateOptions,
	cache: DtsCache,
): void {
	// run() already checked, but never let fs.watch throw ENOENT synchronously —
	// that would abort Next's config load.
	if (!existsSync(srcDir)) return;
	const pending = new Set<string>();
	let fullRescan = false;
	const DEBOUNCE_MS = 50;
	const MAX_WAIT_MS = 500; // never stall longer than this since the FIRST event
	let timer: ReturnType<typeof setTimeout> | undefined;
	let firstPendingAt: number | undefined;
	// Batches are chained on one promise so they can never overlap: two rapid
	// saves of the same file would otherwise race their compiles and the OLDER
	// output could land (and be cached) last.
	let queue: Promise<void> = Promise.resolve();
	const flush = (): void => {
		timer = undefined;
		firstPendingAt = undefined;
		const previous = queue;
		queue = (async () => {
			await previous;
			// Snapshot inside the chained task: events that arrived while the previous
			// batch ran are picked up here, post-edit state, never mid-flight.
			const doFull = fullRescan;
			fullRescan = false;
			// Union, not replace: a full rescan can't see files that were just
			// DELETED, but those still sit in `pending` and need their generated
			// outputs cleaned up (generateOne handles the missing-file path).
			const scanned = doFull ? await scanModuleStylesheets(srcDir) : [];
			const batch = [...new Set([...scanned, ...pending])];
			pending.clear();
			if (batch.length === 0) return;
			await Promise.all(batch.map((f) => generateOne(f, opts)));
			await cache.save();
		})();
	};
	watch(srcDir, { recursive: true }, (_event, filename) => {
		if (!filename) return;
		const rel = filename.toString();
		if (hasSkippedSegment(rel)) return; // node_modules/dist etc. — same exclusions as the scanner
		if (isModuleStylesheet(rel)) {
			pending.add(path.resolve(srcDir, rel));
		} else if (/\.(scss|sass|css)$/.test(rel)) {
			// A partial/global stylesheet changed — its dependents' typings may be
			// stale. Recheck everything; the content cache skips unaffected modules.
			fullRescan = true;
		} else {
			return;
		}
		// Debounce bursts, but cap the total wait so a long burst (bulk rename,
		// `git checkout`) can't chain debounces indefinitely.
		const now = Date.now();
		firstPendingAt ??= now;
		if (timer) clearTimeout(timer);
		const remaining = MAX_WAIT_MS - (now - firstPendingAt);
		timer = setTimeout(flush, Math.max(0, Math.min(DEBOUNCE_MS, remaining)));
	});
}
