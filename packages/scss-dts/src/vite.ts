import type { Plugin, ResolvedConfig } from "vite";
import { disposeCompiler } from "./compiler";
import { generateScssDts } from "./generate";
import type { LocalsConvention } from "./options";
import { findWorkspaceRoot, nearestPackageDir } from "./scan";

export interface ScssDtsPluginOptions {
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

const MODULE_SCSS = ".module.scss";

/**
 * Vite plugin that writes a per-class `*.scss.d.ts` (+ `.d.ts.map`) next to every
 * `*.module.scss` Vite processes. Pure side-effect: it never rewrites the CSS
 * (returns `null` from `transform`), so Vite's own CSS pipeline is untouched.
 *
 * The plugin `name` ("scss-dts") is stable so consumers can find or prune it in
 * a derived Vite config.
 */
export function scssDts(options: ScssDtsPluginOptions = {}): Plugin {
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

	return {
		name: "scss-dts",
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
						`[scss-dts] unsupported css.modules.localsConvention (${
							typeof conv === "function" ? "function" : JSON.stringify(conv)
						}); generating types as "camelCase"`,
					);
				}
			}
		},
		async transform(_code: string, id: string) {
			if (!enabled) return null;
			const file = id.split("?", 1)[0];
			if (file.startsWith("\0") || !file.endsWith(MODULE_SCSS)) return null;
			await generateScssDts(file, {
				packageDir: await resolvePackageDir(file),
				loadPaths,
				localsConvention,
				silenceDeprecations: options.silenceDeprecations,
			});
			return null;
		},
		async buildEnd() {
			// Tear down the embedded-Sass process at the end of a build. In dev the
			// compiler is recreated lazily on the next change.
			await disposeCompiler();
		},
	};
}

export default scssDts;
