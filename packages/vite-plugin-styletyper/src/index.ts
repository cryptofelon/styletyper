import path from "node:path";
import {
	cleanOrphanDts,
	createCache,
	disposeCompiler,
	type DtsCache,
	findWorkspaceRoot,
	generateStylesheetDts,
	hasSkippedSegment,
	isModuleStylesheet,
	type LocalsConvention,
	nearestPackageDir,
	removeGeneratedOutputs,
	scanModuleStylesheets,
} from "styletyper";
import type { Plugin, ResolvedConfig, ViteDevServer } from "vite";

export interface StyletyperPluginOptions {
	/**
	 * Restrict the plugin to specific Vite modes, matched against the RESOLVED
	 * `config.mode` string — e.g. `"development"`, `"production"`, `"staging"`,
	 * or any custom `--mode` value. Default: enabled in every mode; only an
	 * explicitly passed list restricts it.
	 */
	enabledMode?: string[];
	/** Override SCSS `loadPaths`. Defaults to `config.css.preprocessorOptions.scss.loadPaths`. */
	loadPaths?: string[];
	/**
	 * Override key convention. Defaults to Vite's `css.modules.localsConvention`
	 * when it is one of the four string forms; when Vite is unconfigured the
	 * default is `"asIs"` — original keys only, which is exactly what an
	 * unconfigured Vite exports at runtime. Vite's function form can't be
	 * replayed — the plugin warns and generates `"asIs"`.
	 */
	localsConvention?: LocalsConvention;
	/**
	 * SCSS prepended before every `.scss` compile (never `.css`/`.sass`).
	 * Defaults to `config.css.preprocessorOptions.scss.additionalData` when that
	 * is a string. A function-form `additionalData` can't be replayed — set this
	 * to the equivalent SCSS if your prelude defines required globals.
	 */
	prelude?: string;
	/** Dart Sass deprecation ids to silence. Default: none — every deprecation warns. */
	silenceDeprecations?: string[];
}

/**
 * Vite plugin that writes a per-class `.d.ts` (+ `.d.ts.map`) next to every
 * `*.module.{scss,css,sass}`. On `vite build` it types every module upfront
 * (imported or not) and sweeps orphaned typings of deleted stylesheets; under
 * `vite dev` the same pass runs without blocking server startup, and the
 * watcher keeps typings in sync on file add/delete. Pure side-effect: it never
 * rewrites the CSS (returns `null` from `transform`), so Vite's own CSS
 * pipeline is untouched — and a stylesheet that fails to compile never fails
 * the build here (Vite's CSS pipeline reports the same error with better UX).
 *
 * The plugin `name` ("styletyper") is stable so consumers can find or prune it
 * in a derived Vite config.
 */
export function styletyper(options: StyletyperPluginOptions = {}): Plugin {
	let root = process.cwd();
	let command: ResolvedConfig["command"] = "serve";
	let loadPaths: string[] = options.loadPaths ?? [];
	let localsConvention: LocalsConvention = options.localsConvention ?? "asIs";
	let prelude: string | undefined = options.prelude;
	let enabled = true;
	// file → owning package dir. Bounded by the count of distinct *.module.scss
	// files Vite transforms this process (finite per project); it dies with the
	// dev/build process, so no eviction is needed.
	const packageDirCache = new Map<string, string>();

	// The workspace root (nearest lockfile / `.git` / workspace manifest), found
	// once and reused as the upper bound for nearestPackageDir so the walk never
	// escapes the repository.
	let workspaceRootPromise: Promise<string | undefined> | undefined;
	const getWorkspaceRoot = (): Promise<string | undefined> => {
		workspaceRootPromise ??= findWorkspaceRoot(root);
		return workspaceRootPromise;
	};

	const resolvePackageDir = async (file: string): Promise<string> => {
		const cached = packageDirCache.get(file);
		if (cached) return cached;
		const dir =
			(await nearestPackageDir(file, await getWorkspaceRoot())) ?? root;
		packageDirCache.set(file, dir);
		return dir;
	};

	// One content cache per owning package dir, loaded once and reused. In dev it
	// lives in memory across the session; it's flushed to disk on `buildEnd` and
	// (debounced) after dev-time generations so even a killed dev session starts
	// its successor warm. Keyed by dir since a monorepo build can touch
	// stylesheets from several packages.
	const caches = new Map<string, Promise<DtsCache>>();
	const getCache = (dir: string): Promise<DtsCache> => {
		let cache = caches.get(dir);
		if (!cache) {
			cache = createCache(dir);
			caches.set(dir, cache);
		}
		return cache;
	};

	const saveAll = async (): Promise<void> => {
		// DtsCache.save is best-effort and never throws.
		await Promise.all([...caches.values()].map(async (c) => (await c).save()));
	};

	// Debounced cache flush: ~1s after the last generation, so a dev session
	// killed without a clean shutdown still leaves a warm cache. Unref'd — the
	// pending timer must never hold the process open.
	let saveTimer: ReturnType<typeof setTimeout> | undefined;
	const scheduleSave = (): void => {
		if (saveTimer) clearTimeout(saveTimer);
		saveTimer = setTimeout(() => {
			saveTimer = undefined;
			void saveAll();
		}, 1000);
		saveTimer.unref?.();
	};

	const logError = (err: unknown): void => {
		console.error(
			`[styletyper] ${err instanceof Error ? err.message : String(err)}`,
		);
	};

	// The single generation path (transform, upfront pass, and watcher `add` all
	// route through it). Never throws: a stylesheet that fails to compile is
	// logged and skipped — Vite's own CSS pipeline reports the same compile error
	// with proper formatting, and type generation must never take the build down.
	const generateFor = async (file: string): Promise<boolean> => {
		try {
			const packageDir = await resolvePackageDir(file);
			await generateStylesheetDts(file, {
				packageDir,
				loadPaths,
				localsConvention,
				// `prelude` is SCSS-syntax, so it applies to `.scss` inputs only —
				// mirroring Vite, whose scss additionalData never touches .css/.sass.
				prelude: file.endsWith(".scss") ? prelude : undefined,
				silenceDeprecations: options.silenceDeprecations,
				cache: await getCache(packageDir),
			});
			return true;
		} catch (err) {
			logError(err);
			return false;
		}
	};

	// Upfront pass: type every module under the Vite root (imported or not) and
	// sweep orphaned `.d.ts`(+map) whose stylesheet was deleted or renamed, so
	// imports of dead stylesheets fail the typecheck instead of silently passing.
	const typeAll = async (): Promise<number> => {
		const [files] = await Promise.all([
			scanModuleStylesheets(root),
			cleanOrphanDts(root),
		]);
		let typed = 0;
		for (const file of files) {
			if (await generateFor(file)) typed += 1;
		}
		return typed;
	};

	return {
		name: "styletyper",
		configResolved(config: ResolvedConfig) {
			root = config.root;
			command = config.command;
			// Enabled in every mode unless an explicit enabledMode list excludes the
			// RESOLVED mode (config.mode honors --mode, not just serve/build).
			enabled =
				!options.enabledMode || options.enabledMode.includes(config.mode);
			const scss = config.css?.preprocessorOptions?.scss as
				| { loadPaths?: string[]; additionalData?: unknown }
				| undefined;
			if (!options.loadPaths) {
				loadPaths = scss?.loadPaths ?? [];
			}
			if (options.prelude === undefined) {
				const additionalData = scss?.additionalData;
				if (typeof additionalData === "string") {
					// Vite prepends additionalData to every .scss compile; replay it so
					// modules relying on injected globals ($brand, mixins…) type-check.
					prelude = additionalData;
				} else if (typeof additionalData === "function") {
					console.warn(
						"[styletyper] function-form additionalData can't be replayed; pass the plugin's `prelude` option if your prelude defines required globals",
					);
				}
			}
			if (!options.localsConvention) {
				const conv = (
					config.css?.modules as { localsConvention?: unknown } | undefined
				)?.localsConvention;
				// Mirror Vite's four string conventions. Unset stays "asIs" — an
				// unconfigured Vite exports original keys only, so that's the only
				// sound default. A FUNCTION form (Vite allows one) can't be modelled
				// here — warn and keep "asIs" so types stay predictable.
				if (
					conv === "camelCase" ||
					conv === "dashes" ||
					conv === "camelCaseOnly" ||
					conv === "dashesOnly"
				) {
					localsConvention = conv;
				} else if (conv != null) {
					console.warn(
						`[styletyper] unsupported css.modules.localsConvention (${
							typeof conv === "function" ? "function" : JSON.stringify(conv)
						}); generating types "asIs" (original keys only)`,
					);
				}
			}
		},
		async buildStart() {
			// `vite build`: type everything upfront so modules that are never
			// imported (yet) still get declarations, and stale ones are swept. Dev
			// runs the same pass from configureServer without blocking startup.
			if (!enabled || command !== "build") return;
			try {
				await typeAll();
			} catch (err) {
				logError(err);
			}
		},
		configureServer(server: ViteDevServer) {
			if (!enabled) return;
			const watched = (file: string): boolean =>
				isModuleStylesheet(file) &&
				!hasSkippedSegment(path.relative(root, file));
			// Deleted stylesheet → its generated typings go too, so imports of the
			// dead module fail the typecheck instead of silently passing.
			server.watcher.on("unlink", async (file: string) => {
				if (!watched(file)) return;
				try {
					await removeGeneratedOutputs(file);
				} catch (err) {
					logError(err);
				}
			});
			// New stylesheet → type it immediately. Vite's transform won't run until
			// the module is imported, but the declaration should exist as soon as the
			// file does (you author the import against it).
			server.watcher.on("add", async (file: string) => {
				if (!watched(file)) return;
				if (await generateFor(file)) scheduleSave();
			});
			// Same upfront pass as a build, but fired async: server startup is never
			// blocked on type generation.
			void (async () => {
				const typed = await typeAll();
				console.log(`[styletyper] typed ${typed} stylesheet(s)`);
				await saveAll();
			})().catch(logError);
		},
		async transform(_code: string, id: string) {
			if (!enabled) return null;
			const file = id.split("?", 1)[0];
			if (file.startsWith("\0") || !isModuleStylesheet(file)) return null;
			if (await generateFor(file)) scheduleSave();
			return null;
		},
		async buildEnd() {
			// Flush every content cache to disk so the next process starts warm, then
			// tear down the embedded-Sass process. In dev the compiler is recreated
			// lazily on the next change.
			if (saveTimer) {
				clearTimeout(saveTimer);
				saveTimer = undefined;
			}
			await saveAll();
			await disposeCompiler();
		},
	};
}

export default styletyper;
