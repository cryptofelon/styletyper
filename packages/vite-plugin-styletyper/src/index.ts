import {
	createCache,
	disposeCompiler,
	type DtsCache,
	findWorkspaceRoot,
	generateDts,
	isModuleStylesheet,
	type LocalsConvention,
	nearestPackageDir,
} from "styletyper";
import type { Plugin, ResolvedConfig } from "vite";

export interface StyletyperPluginOptions {
	/**
	 * Which Vite modes the plugin runs in. Default: both. On `development` it
	 * regenerates a single file's types on save (HMR); on `production` (build) it
	 * emits all of them (CI).
	 */
	enabledMode?: ("development" | "production")[];
	/** Override SCSS `loadPaths`. Defaults to `config.css.preprocessorOptions.scss.loadPaths`. */
	loadPaths?: string[];
	/** Override key convention. Defaults to `config.css.modules.localsConvention` (or `camelCase`). */
	localsConvention?: LocalsConvention;
	/** Dart Sass deprecation ids to silence. Default: none — every deprecation warns. */
	silenceDeprecations?: string[];
}

/**
 * Vite plugin that writes a per-class `.d.ts` (+ `.d.ts.map`) next to every
 * `*.module.{scss,css,sass}` Vite processes. Pure side-effect: it never rewrites
 * the CSS (returns `null` from `transform`), so Vite's own CSS pipeline is
 * untouched.
 *
 * The plugin `name` ("styletyper") is stable so consumers can find or prune it
 * in a derived Vite config.
 */
export function styletyper(options: StyletyperPluginOptions = {}): Plugin {
	let root = process.cwd();
	let loadPaths: string[] = options.loadPaths ?? [];
	let localsConvention: LocalsConvention =
		options.localsConvention ?? "camelCase";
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
	// lives in memory across the session; it's flushed to disk on `buildEnd` so the
	// next process (a CI `vite build`, say) starts warm. Keyed by dir since a
	// monorepo build can touch stylesheets from several packages.
	const caches = new Map<string, Promise<DtsCache>>();
	const getCache = (dir: string): Promise<DtsCache> => {
		let cache = caches.get(dir);
		if (!cache) {
			cache = createCache(dir);
			caches.set(dir, cache);
		}
		return cache;
	};

	return {
		name: "styletyper",
		configResolved(config: ResolvedConfig) {
			root = config.root;
			const mode = config.command === "build" ? "production" : "development";
			enabled = (options.enabledMode ?? ["development", "production"]).includes(
				mode,
			);
			if (!options.loadPaths) {
				const scss = config.css?.preprocessorOptions?.scss as
					| { loadPaths?: string[] }
					| undefined;
				loadPaths = scss?.loadPaths ?? [];
			}
			if (!options.localsConvention) {
				const conv = (
					config.css?.modules as { localsConvention?: unknown } | undefined
				)?.localsConvention;
				// Mirror Vite's four string conventions; "camelCase" is also our default
				// so it needs no branch. A FUNCTION form (Vite allows one) can't be
				// modelled here — warn and keep the default so types stay predictable.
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
						}); generating types as "camelCase"`,
					);
				}
			}
		},
		async transform(_code: string, id: string) {
			if (!enabled) return null;
			const file = id.split("?", 1)[0];
			if (file.startsWith("\0") || !isModuleStylesheet(file)) return null;
			const packageDir = await resolvePackageDir(file);
			await generateDts(file, {
				packageDir,
				loadPaths,
				localsConvention,
				silenceDeprecations: options.silenceDeprecations,
				cache: await getCache(packageDir),
			});
			return null;
		},
		async buildEnd() {
			// Flush every content cache to disk so the next process starts warm, then
			// tear down the embedded-Sass process. In dev the compiler is recreated
			// lazily on the next change.
			await Promise.all(
				[...caches.values()].map(async (c) => (await c).save()),
			);
			await disposeCompiler();
		},
	};
}

export default styletyper;
