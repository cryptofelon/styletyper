import type { AsyncCompiler } from "sass-embedded";

// A single long-lived embedded-Sass host process, reused across every file.
// This is the speed lever: `compile()` (sync) pays process/round-trip overhead
// per call and can't pipeline, so N files cost N × that. One async compiler
// keeps the Dart Sass compiler process warm and lets concurrent `compileAsync` calls pipeline
// over a single connection — turning a serial ~50ms/file into a batched sweep.
//
// Lifetime: the CLI disposes it when the batch (or watch session) ends; the Vite
// plugin disposes it on `buildEnd`. Lazily created so importing the package costs
// nothing until the first compile.
let instance: Promise<AsyncCompiler> | undefined;

export function getCompiler(): Promise<AsyncCompiler> {
	// Dynamic import so a fully cache-hit run (which never compiles) never loads
	// the sass-embedded module or spawns the Dart Sass process.
	instance ??= import("sass-embedded").then((m) => m.initAsyncCompiler());
	return instance;
}

export async function disposeCompiler(): Promise<void> {
	// Reset the singleton SYNCHRONOUSLY first, so any concurrent getCompiler()
	// during disposal gets a fresh compiler rather than racing on the one being
	// torn down; keep the old promise locally to dispose it.
	const toDispose = instance;
	instance = undefined;
	if (!toDispose) return;
	await (await toDispose).dispose();
}
