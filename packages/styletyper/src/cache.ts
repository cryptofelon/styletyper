import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { GenerateOptions } from "./options";

// Invalidation is by size + mtime, not content hash. Recording a compile then
// costs one `stat` per loaded file (no read, no hash), so the cache adds almost
// nothing to a cold run while still letting an unchanged re-run skip the compile
// — the same trade tsc's incremental mode and webpack's watcher make. The only
// thing it can't catch is a file rewritten to the exact same size AND mtime with
// different bytes, which doesn't happen outside a deliberately forged timestamp.

// Persistent, on-disk content cache: lets a *fresh process* skip the sass +
// Lightning CSS compile for a stylesheet whose inputs haven't changed since the
// last run. This is what makes an unchanged re-run (`styletyper src` twice, or a
// CI `vite build` after a warm one) cheap — the compile, not the writes, is the
// cost, and `writeIfChanged` alone can't avoid it.
//
// Bump when the emitted `.d.ts` / `.d.ts.map` format changes, so an old cache
// can never mask a format upgrade. Also folded into every options fingerprint.
// v2: default localsConvention changed to asIs; camelCase uses lodash rules.
const CACHE_VERSION = 2;

// One file loaded during a compile (the stylesheet itself + every `@use`d
// partial), tracked so any edit to the dependency closure invalidates the entry.
interface Dep {
	size: number;
	mtimeMs: number;
}

interface Entry {
	optionsHash: string;
	classNames: string[];
	deps: Record<string, Dep>;
}

interface CacheFile {
	version: number;
	entries: Record<string, Entry>;
}

/**
 * A loaded content cache for one package directory. Created by {@link createCache},
 * passed to `generateStylesheetDts` via `GenerateOptions.cache`, and persisted with
 * {@link DtsCache.save}. All mutation is in-memory and keyed by absolute input
 * path, so concurrent `generateStylesheetDts` calls (which each own a distinct key) are
 * safe; `save()` writes the whole thing once.
 */
export interface DtsCache {
	/**
	 * Whether the entry for `inputPath` is still valid — outputs present, options
	 * unchanged, and every recorded dependency byte-identical. Returns the cached
	 * class names on a hit (so the skip path preserves the return contract), or
	 * `false` on any miss.
	 */
	isFresh(
		inputPath: string,
		opts: GenerateOptions,
	): Promise<{ classNames: string[] } | false>;
	/** Record (or replace) the entry for `inputPath` after a real compile. */
	record(
		inputPath: string,
		opts: GenerateOptions,
		classNames: string[],
		loadedFiles: string[],
	): Promise<void>;
	/** Flush to disk if anything changed. Best-effort — never throws. */
	save(): Promise<void>;
}

function hashBytes(buf: Buffer | string): string {
	return createHash("sha1").update(buf).digest("hex");
}

// Fingerprint of every option that can change the emitted output (or resolution,
// which changes it indirectly). `cache` itself is excluded — it doesn't affect
// the bytes. CACHE_VERSION is folded in so a format bump invalidates in one place.
function fingerprint(opts: GenerateOptions): string {
	return hashBytes(
		JSON.stringify({
			v: CACHE_VERSION,
			localsConvention: opts.localsConvention ?? "asIs",
			loadPaths: opts.loadPaths ?? [],
			silenceDeprecations: opts.silenceDeprecations ?? [],
			prelude: opts.prelude ?? null,
			packageDir: opts.packageDir ?? null,
		}),
	);
}

async function fileDep(file: string): Promise<Dep | undefined> {
	try {
		const st = await stat(file);
		return { size: st.size, mtimeMs: st.mtimeMs };
	} catch {
		return undefined; // vanished between compile and record — skip it
	}
}

// A recorded dep is unchanged iff its size and mtime both still match.
async function depUnchanged(file: string, dep: Dep): Promise<boolean> {
	try {
		const st = await stat(file);
		return st.size === dep.size && st.mtimeMs === dep.mtimeMs;
	} catch {
		return false; // deleted
	}
}

function cacheFilePath(packageDir: string): string {
	return path.join(
		packageDir,
		"node_modules",
		".cache",
		"styletyper",
		"dts.json",
	);
}

/**
 * Load the content cache for `packageDir` (or start empty if none exists or its
 * version is stale). The returned {@link DtsCache} holds everything in memory;
 * call {@link DtsCache.save} when the run finishes to persist it.
 */
export async function createCache(packageDir: string): Promise<DtsCache> {
	const file = cacheFilePath(packageDir);
	let data: CacheFile = { version: CACHE_VERSION, entries: {} };
	try {
		const parsed = JSON.parse(await readFile(file, "utf8")) as CacheFile;
		if (parsed.version === CACHE_VERSION && parsed.entries) data = parsed;
	} catch {
		// No cache yet, or unreadable/corrupt — start clean.
	}
	let dirty = false;

	return {
		async isFresh(inputPath, opts) {
			const entry = data.entries[inputPath];
			if (!entry || entry.optionsHash !== fingerprint(opts)) return false;
			// Cheapest invalidator first: the outputs must still be on disk.
			try {
				await Promise.all([
					stat(`${inputPath}.d.ts`),
					stat(`${inputPath}.d.ts.map`),
				]);
			} catch {
				return false;
			}
			const deps = Object.entries(entry.deps);
			const checks = await Promise.all(
				deps.map(([f, dep]) => depUnchanged(f, dep)),
			);
			if (checks.some((ok) => !ok)) return false;
			return { classNames: entry.classNames };
		},
		async record(inputPath, opts, classNames, loadedFiles) {
			const entries = await Promise.all(
				loadedFiles.map(async (f) => [f, await fileDep(f)] as const),
			);
			const deps: Record<string, Dep> = {};
			for (const [f, dep] of entries) if (dep) deps[f] = dep;
			data.entries[inputPath] = {
				optionsHash: fingerprint(opts),
				classNames,
				deps,
			};
			dirty = true;
		},
		async save() {
			if (!dirty) return;
			// Prune entries whose stylesheet is gone, so renames don't accumulate
			// dead entries forever in a long-lived repo.
			await Promise.all(
				Object.keys(data.entries).map(async (input) => {
					try {
						await stat(input);
					} catch {
						delete data.entries[input];
					}
				}),
			);
			try {
				await mkdir(path.dirname(file), { recursive: true });
				await writeFile(file, JSON.stringify(data));
				dirty = false;
			} catch {
				// The cache is a pure optimization — a write failure is never fatal.
			}
		},
	};
}
