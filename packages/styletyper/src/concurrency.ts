/**
 * Run `fn` over `items` with at most `limit` in flight at once. A fixed pool of
 * workers pulls from a shared cursor, so memory and the number of concurrent
 * Sass compiles stay bounded no matter how many files there are — generating
 * types for a large repository (hundreds or thousands of `*.module.scss`) won't
 * spawn an unbounded `Promise.all` fan-out. Every item is still processed; the
 * call resolves once they're all done. `fn` is expected to handle its own errors
 * (the generator logs + sets exitCode per file) so one failure can't strand the
 * pool.
 */
export async function mapWithConcurrency<T>(
	items: readonly T[],
	limit: number,
	fn: (item: T, index: number) => Promise<void>,
): Promise<void> {
	const workers = Math.max(1, Math.min(Math.floor(limit), items.length));
	let cursor = 0;
	const run = async (): Promise<void> => {
		while (cursor < items.length) {
			const index = cursor++;
			await fn(items[index], index);
		}
	};
	await Promise.all(Array.from({ length: workers }, run));
}
