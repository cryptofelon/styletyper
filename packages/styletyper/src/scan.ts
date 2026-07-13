import type { Dirent } from "node:fs";
import { readdir, readFile, rm, stat } from "node:fs/promises";
import path from "node:path";

// Deps + build outputs — never a source of authored modules, and a guard against
// picking up generated copies if a package's outDir ever sits inside src/.
const SKIP_DIRS = new Set(["node_modules", "dist", "out"]);

/**
 * The CSS-module stylesheet suffixes the generator accepts. All three route
 * through the same sass-embedded pipeline — `compileAsync` picks the syntax
 * from the extension (`.scss` → SCSS, `.sass` → indented, `.css` → plain CSS).
 */
export const MODULE_SUFFIXES = [
	".module.scss",
	".module.css",
	".module.sass",
] as const;

/** Is `fileName` a CSS-module stylesheet this package generates typings for? */
export function isModuleStylesheet(fileName: string): boolean {
	return MODULE_SUFFIXES.some((suffix) => fileName.endsWith(suffix));
}

/**
 * Does any segment of `relPath` land in a directory the scanner skips
 * (node_modules / build output)? Watchers use this so a recursive watch applies
 * the same exclusions as {@link scanModuleStylesheets}.
 */
export function hasSkippedSegment(relPath: string): boolean {
	return relPath.split(/[\\/]/).some((segment) => SKIP_DIRS.has(segment));
}

// First line of every .d.ts this tool emits — the safety check before deleting
// a file as "ours". A hand-written declaration that doesn't match is left alone.
const GENERATED_SIGNATURE = "declare const styles: {";

/**
 * Delete the generated `<source>.d.ts` + `<source>.d.ts.map` for a stylesheet
 * that no longer exists. Only removes a `.d.ts` that matches the generated
 * shape; returns true if anything was deleted.
 */
export async function removeGeneratedOutputs(
	sourcePath: string,
): Promise<boolean> {
	const dtsPath = `${sourcePath}.d.ts`;
	try {
		const head = await readFile(dtsPath, "utf8");
		if (!head.startsWith(GENERATED_SIGNATURE)) return false;
	} catch {
		return false; // no .d.ts (or unreadable) — nothing to clean
	}
	await rm(dtsPath, { force: true });
	await rm(`${dtsPath}.map`, { force: true });
	return true;
}

/**
 * Sweep `dir` for orphaned generated typings — `X.module.scss.d.ts` (+ map)
 * whose `X.module.scss` has been deleted or renamed — and remove them, so
 * imports of dead stylesheets fail the typecheck instead of silently passing.
 * Returns the source paths whose outputs were removed.
 */
export async function cleanOrphanDts(dir: string): Promise<string[]> {
	const removed: string[] = [];
	const walk = async (current: string): Promise<void> => {
		let entries: Dirent[];
		try {
			entries = await readdir(current, { withFileTypes: true });
		} catch {
			return;
		}
		await Promise.all(
			entries.map(async (entry) => {
				const full = path.join(current, entry.name);
				if (entry.isDirectory()) {
					if (!SKIP_DIRS.has(entry.name)) await walk(full);
					return;
				}
				if (!entry.name.endsWith(".d.ts")) return;
				const source = full.slice(0, -".d.ts".length);
				if (!isModuleStylesheet(source)) return;
				try {
					await stat(source);
				} catch {
					if (await removeGeneratedOutputs(source)) removed.push(source);
				}
			}),
		);
	};
	await walk(dir);
	return removed;
}

/**
 * Recursively collect every `*.module.{scss,css,sass}` under `dir` (skipping
 * node_modules / build output dirs). No `fs.glob` → no experimental-API
 * warnings on Node 20/22.
 */
export async function scanModuleStylesheets(
	dir: string,
	out: string[] = [],
): Promise<string[]> {
	let entries: Dirent[];
	try {
		entries = await readdir(dir, { withFileTypes: true });
	} catch {
		return out; // dir doesn't exist
	}
	for (const entry of entries) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			if (!SKIP_DIRS.has(entry.name)) await scanModuleStylesheets(full, out);
		} else if (isModuleStylesheet(entry.name)) {
			out.push(full);
		}
	}
	return out;
}

/**
 * Walk up from `from` to the nearest directory containing a `package.json`.
 * `stopAt` (the workspace root) bounds the climb: the walk never searches above
 * it, so an odd symlink/mount that resolves a file outside the workspace can't
 * send it climbing through `/usr`, `/`, etc. Returns undefined if none is found
 * in range.
 */
export async function nearestPackageDir(
	from: string,
	stopAt?: string,
): Promise<string | undefined> {
	const boundary = stopAt ? path.resolve(stopAt) : undefined;
	let dir = path.dirname(path.resolve(from));
	for (;;) {
		// Stop before stepping above (or outside) the workspace root. (`..` and
		// `../…` only — a sibling literally named `..foo` must not match.)
		if (boundary) {
			const rel = path.relative(boundary, dir);
			if (
				rel === ".." ||
				rel.startsWith(`..${path.sep}`) ||
				path.isAbsolute(rel)
			) {
				return undefined;
			}
		}
		try {
			await stat(path.join(dir, "package.json"));
			return dir;
		} catch {
			const parent = path.dirname(dir);
			if (parent === dir) return undefined; // filesystem root
			dir = parent;
		}
	}
}

// Markers that identify a repository / workspace root and bound upward
// filesystem walks: any package-manager workspace manifest or lockfile, or a
// `.git` entry (a directory normally; a file in worktrees/submodules — both
// mark the checkout boundary).
const ROOT_MARKERS = [
	"pnpm-workspace.yaml",
	"package-lock.json",
	"yarn.lock",
	"bun.lock",
	"bun.lockb",
	".git",
];

async function exists(file: string): Promise<boolean> {
	try {
		await stat(file);
		return true;
	} catch {
		return false;
	}
}

// A `package.json` declaring `workspaces` (npm/yarn/bun style) is a root even
// without a lockfile next to it.
async function declaresWorkspaces(dir: string): Promise<boolean> {
	try {
		const pkg = JSON.parse(
			await readFile(path.join(dir, "package.json"), "utf8"),
		) as { workspaces?: unknown };
		return pkg.workspaces != null;
	} catch {
		return false;
	}
}

/**
 * Walk up from `startDir` to the nearest workspace/repository root (see
 * {@link ROOT_MARKERS}). Returns undefined when no marker exists on the whole
 * path — callers keep a graceful fallback for that case.
 */
export async function findWorkspaceRoot(
	startDir: string,
): Promise<string | undefined> {
	let dir = path.resolve(startDir);
	for (;;) {
		const markerHits = await Promise.all(
			ROOT_MARKERS.map((marker) => exists(path.join(dir, marker))),
		);
		if (markerHits.includes(true) || (await declaresWorkspaces(dir))) {
			return dir;
		}
		const parent = path.dirname(dir);
		if (parent === dir) return undefined; // filesystem root, no marker found
		dir = parent;
	}
}
