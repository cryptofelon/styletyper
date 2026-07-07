import { describe, expect, it } from "vitest";
import { lruGet, lruSet, MAX_CACHE_ENTRIES } from "../src/cache";

describe("lru cache helpers", () => {
	it("caps the cache and evicts the oldest entry", () => {
		const cache = new Map<string, number>();
		for (let i = 0; i < MAX_CACHE_ENTRIES + 5; i++) lruSet(cache, `k${i}`, i);
		expect(cache.size).toBe(MAX_CACHE_ENTRIES);
		// the 5 oldest are gone, the newest survive
		expect(cache.has("k0")).toBe(false);
		expect(cache.has("k4")).toBe(false);
		expect(cache.has("k5")).toBe(true);
		expect(cache.has(`k${MAX_CACHE_ENTRIES + 4}`)).toBe(true);
	});

	it("lruGet bumps an entry so it survives the next eviction", () => {
		const cache = new Map<string, number>();
		for (let i = 0; i < MAX_CACHE_ENTRIES; i++) lruSet(cache, `k${i}`, i);
		// touch the oldest → most-recently-used
		expect(lruGet(cache, "k0")).toBe(0);
		// one more insert evicts the now-oldest (k1), not the bumped k0
		lruSet(cache, "new", -1);
		expect(cache.has("k0")).toBe(true);
		expect(cache.has("k1")).toBe(false);
		expect(cache.size).toBe(MAX_CACHE_ENTRIES);
	});

	it("lruGet returns undefined on a miss without inserting", () => {
		const cache = new Map<string, number>();
		expect(lruGet(cache, "absent")).toBeUndefined();
		expect(cache.size).toBe(0);
	});
});
