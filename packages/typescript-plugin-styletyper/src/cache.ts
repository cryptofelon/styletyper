/**
 * Bounded LRU access helpers for the plugin's mtime-keyed file/map caches. The
 * tsserver process is long-lived, so an unbounded Map would let RAM creep over a
 * days-long editor session on a large SCSS project. These cap the entry count and
 * evict in least-recently-used order.
 *
 * The cap bounds the *navigation working set* (the `.scss`/`.d.ts.map` files
 * Go-to-Definition has touched recently), NOT the repo's total file count — a
 * project with thousands of SCSS modules is fine, since only the recently-used
 * entries are kept. Eviction is safe with concurrent work: `lruSet` is called with
 * a fully-built entry (the file is read synchronously first), and it only ever
 * evicts the *oldest* entry, never the one being inserted — so nothing is dropped
 * mid-build. (The type *generator* processes every file regardless of this cap;
 * it bounds its own concurrency separately.)
 */

/**
 * Max entries kept per cache before the least-recently-used one is evicted. Sized
 * generously (each entry is one file's text/decoded map) so even a large repo's
 * working set rarely evicts; the LRU still bounds the worst case.
 */
export const MAX_CACHE_ENTRIES = 2048;

/**
 * Read `key`, bumping it to most-recently-used (Map preserves insertion order, so
 * delete + re-set moves it to the end). Returns undefined on a miss.
 */
export function lruGet<V>(cache: Map<string, V>, key: string): V | undefined {
	const value = cache.get(key);
	if (value !== undefined) {
		cache.delete(key);
		cache.set(key, value);
	}
	return value;
}

/** Write `key`, then evict the oldest entry while over {@link MAX_CACHE_ENTRIES}. */
export function lruSet<V>(cache: Map<string, V>, key: string, value: V): void {
	cache.delete(key);
	cache.set(key, value);
	while (cache.size > MAX_CACHE_ENTRIES) {
		const oldest = cache.keys().next().value;
		if (oldest === undefined) break;
		cache.delete(oldest);
	}
}
