import { describe, expect, it } from "vitest";
import { mapWithConcurrency } from "../src/concurrency";

const tick = () => new Promise((r) => setTimeout(r, 2));

describe("mapWithConcurrency", () => {
	it("processes every item exactly once", async () => {
		const items = Array.from({ length: 50 }, (_, i) => i);
		const seen: number[] = [];
		await mapWithConcurrency(items, 8, async (n) => {
			await tick();
			seen.push(n);
		});
		expect(seen.sort((a, b) => a - b)).toEqual(items);
	});

	it("never runs more than `limit` at once", async () => {
		let active = 0;
		let peak = 0;
		await mapWithConcurrency(
			Array.from({ length: 100 }, (_, i) => i),
			6,
			async () => {
				active++;
				peak = Math.max(peak, active);
				await tick();
				active--;
			},
		);
		expect(peak).toBeLessThanOrEqual(6);
		expect(peak).toBeGreaterThan(1); // actually ran concurrently
	});

	it("handles fewer items than the limit and an empty list", async () => {
		const seen: number[] = [];
		await mapWithConcurrency([1, 2], 16, async (n) => {
			seen.push(n);
		});
		expect(seen.sort()).toEqual([1, 2]);
		await expect(
			mapWithConcurrency([], 4, async () => {
				throw new Error("should not run");
			}),
		).resolves.toBeUndefined();
	});
});
