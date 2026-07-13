import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { FileImporter } from "sass-embedded";

/**
 * Resolve bare package specifiers in `@use "@scope/pkg/subpath"` via Node's
 * package resolution, honoring the target package's `exports` map with the
 * sass ecosystem's condition set — `sass`, then `style`, then `default` — the
 * same conditions Vite's sass integration and sass's own `NodePackageImporter`
 * apply. A design-system package exporting
 * `"./theme": { "sass": "./src/theme/_index.scss", "default": "./dist/theme.js" }`
 * resolves to the stylesheet here even though plain `require.resolve` would
 * pick the JS.
 *
 * This is the piece `NodePackageImporter` does NOT cover — it only handles
 * `pkg:`-scheme URLs, whereas stylesheets commonly write the bare specifier
 * directly. `loadPaths` can't substitute, because it does plain filesystem
 * resolution and can't apply an `exports` remap like `theme/…` → `src/theme/…`.
 *
 * Never resolves to a non-stylesheet: a specifier whose export is JS returns
 * `null` so sass's remaining resolution (and its clean error) takes over.
 */
export function packageSpecifierImporter(
	packageDir: string,
): FileImporter<"sync"> {
	// Used when sass can't tell us the importing file (rare); resolution then
	// happens from the package root.
	const fallbackFrom = path.join(packageDir, "__styletyper-entry__.scss");

	return {
		findFileUrl(url, context) {
			// Relative / absolute / scheme URLs are sass's / loadPaths' job.
			if (url.startsWith(".") || url.startsWith("/") || /^[a-z]+:/i.test(url)) {
				return null;
			}
			const from = context.containingUrl
				? fileURLToPath(context.containingUrl)
				: fallbackFrom;
			const resolved = resolvePackageStylesheet(url, from);
			return resolved ? pathToFileURL(resolved) : null;
		},
	};
}

const STYLESHEET_EXTS = new Set([".scss", ".sass", ".css"]);
// Order matters only inside the target's own `exports` object; membership is
// what we control. `default` is always honored, per Node semantics.
const CONDITIONS = new Set(["sass", "style"]);

function isStylesheetPath(p: string): boolean {
	return STYLESHEET_EXTS.has(path.extname(p).toLowerCase());
}

/** `@scope/pkg/sub/path` → { name: "@scope/pkg", subpath: "./sub/path" }. */
function parseSpecifier(
	specifier: string,
): { name: string; subpath: string } | null {
	const segments = specifier.split("/");
	const nameLength = specifier.startsWith("@") ? 2 : 1;
	if (
		segments.length < nameLength ||
		segments.slice(0, nameLength).some((s) => !s)
	) {
		return null;
	}
	const name = segments.slice(0, nameLength).join("/");
	const rest = segments.slice(nameLength).join("/");
	return { name, subpath: rest ? `./${rest}` : "." };
}

/** Locate the installed package root for `name`, resolving from `from`. */
function findPackageDir(name: string, from: string): string | undefined {
	// `<pkg>/package.json` resolves regardless of `main`, but modern packages
	// often DON'T export it — walk node_modules upward as the fallback.
	try {
		const pkgJson = createRequire(from).resolve(`${name}/package.json`);
		return path.dirname(pkgJson);
	} catch {
		let dir = path.dirname(path.resolve(from));
		for (;;) {
			const candidate = path.join(dir, "node_modules", name, "package.json");
			if (existsSync(candidate)) return path.dirname(candidate);
			const parent = path.dirname(dir);
			if (parent === dir) return undefined;
			dir = parent;
		}
	}
}

type ExportsField =
	| string
	| ExportsField[]
	| { [key: string]: ExportsField }
	| null;

/**
 * Walk a conditional exports value with our condition set. Mirrors Node:
 * object keys are tried in their own order, unknown conditions are skipped,
 * `default` always matches; arrays take the first entry that resolves.
 */
function resolveConditional(value: ExportsField, star: string): string | null {
	if (typeof value === "string") {
		if (!value.startsWith("./")) return null;
		return star ? value.replaceAll("*", star) : value;
	}
	if (Array.isArray(value)) {
		for (const entry of value) {
			const hit = resolveConditional(entry, star);
			if (hit) return hit;
		}
		return null;
	}
	if (value && typeof value === "object") {
		for (const [key, entry] of Object.entries(value)) {
			if (key.startsWith(".")) return null; // subpath map, not conditions
			if (key === "default" || CONDITIONS.has(key)) {
				const hit = resolveConditional(entry, star);
				if (hit) return hit;
			}
		}
	}
	return null;
}

/** Resolve `subpath` through a package `exports` field. Returns `./…` or null. */
function resolveExportsSubpath(
	exportsField: ExportsField,
	subpath: string,
): string | null {
	if (exportsField == null) return null;
	// Sugar forms — a bare string/array/conditions-object stands for ".".
	const isSubpathMap =
		typeof exportsField === "object" &&
		!Array.isArray(exportsField) &&
		Object.keys(exportsField).every((k) => k.startsWith("."));
	if (!isSubpathMap) {
		return subpath === "." ? resolveConditional(exportsField, "") : null;
	}
	const map = exportsField as { [key: string]: ExportsField };
	if (map[subpath] !== undefined) return resolveConditional(map[subpath], "");
	// Pattern keys ("./theme/*"): best match = longest literal prefix, per Node.
	let best: { star: string; value: ExportsField; prefixLength: number } | null =
		null;
	for (const [key, value] of Object.entries(map)) {
		const starAt = key.indexOf("*");
		if (starAt === -1) continue;
		const prefix = key.slice(0, starAt);
		const suffix = key.slice(starAt + 1);
		if (
			subpath.length >= prefix.length + suffix.length &&
			subpath.startsWith(prefix) &&
			subpath.endsWith(suffix) &&
			(best === null || prefix.length > best.prefixLength)
		) {
			best = {
				star: subpath.slice(prefix.length, subpath.length - suffix.length),
				value,
				prefixLength: prefix.length,
			};
		}
	}
	return best ? resolveConditional(best.value, best.star) : null;
}

// Would sass find a stylesheet if handed this path? Mirrors its filesystem
// resolution just enough to decide between "return it" and "stay out of the
// way": exact file, extension append, leading-underscore partials, index files.
function sassResolvable(p: string): boolean {
	if (isStylesheetPath(p)) return existsSync(p);
	const dir = path.dirname(p);
	const base = path.basename(p);
	for (const ext of STYLESHEET_EXTS) {
		if (
			existsSync(path.join(dir, `${base}${ext}`)) ||
			existsSync(path.join(dir, `_${base}${ext}`)) ||
			existsSync(path.join(p, `index${ext}`)) ||
			existsSync(path.join(p, `_index${ext}`))
		) {
			return true;
		}
	}
	return false;
}

function resolvePackageStylesheet(
	specifier: string,
	from: string,
): string | null {
	const parsed = parseSpecifier(specifier);
	if (!parsed) return null;
	const pkgDir = findPackageDir(parsed.name, from);
	if (!pkgDir) return null;

	let pkg: { exports?: ExportsField; sass?: string; style?: string };
	try {
		pkg = JSON.parse(readFileSync(path.join(pkgDir, "package.json"), "utf8"));
	} catch {
		return null;
	}

	if (pkg.exports != null) {
		const target = resolveExportsSubpath(pkg.exports, parsed.subpath);
		if (!target) return null;
		const resolved = path.join(pkgDir, target);
		// A JS/other export is not ours to return — sass can't load it.
		if (isStylesheetPath(resolved)) return resolved;
		return sassResolvable(resolved) ? resolved : null;
	}

	// No exports map — plain filesystem layout. For the bare package root, the
	// legacy `sass`/`style` package.json fields name the stylesheet entry.
	const target =
		parsed.subpath === "." ? (pkg.sass ?? pkg.style) : parsed.subpath;
	if (!target) return null;
	const resolved = path.join(pkgDir, target);
	if (isStylesheetPath(resolved)) return existsSync(resolved) ? resolved : null;
	return sassResolvable(resolved) ? resolved : null;
}
