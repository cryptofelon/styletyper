#!/usr/bin/env node
import { watch } from "node:fs";
import { readFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { createCache } from "./cache";
import { disposeCompiler } from "./compiler";
import { loadConfig, resolveSettings } from "./config";
import { mapWithConcurrency } from "./concurrency";
import { generateDts } from "./generate";
import type { GenerateOptions } from "./options";
import { isModuleStylesheet, scanModuleStylesheets } from "./scan";

// Cap concurrent file generation. Sass runs in one embedded process and Lightning
// CSS is synchronous CPU work, so a moderate pool keeps the pipeline full without
// holding thousands of files (source + result) in memory at once on a big repo.
const CONCURRENCY = Math.max(4, Math.min(32, availableParallelism()));

// `styletyper [dir] [--watch] [--load-path <p>]… [--cwd <dir>]
//           [--locals-convention <c>] [--silence-deprecations <a,b>]
//           [--prelude-file <p>] [--no-cache]`
//
// Defaults (run from a package dir): scans `<cwd>/src/**/*.module.{scss,css,sass}`,
// anchors NodePackageImporter at `<cwd>`, and uses `<cwd>/src` as the base load
// path. Cross-package `@use "@scope/pkg/…"` resolves via Node package resolution.
//
// A `styletyper.config.mjs` in `<cwd>` (optional — see config.ts) supplies defaults
// for these same settings; any CLI flag given here overrides the config value.
const { values, positionals } = parseArgs({
	options: {
		watch: { type: "boolean", short: "w", default: false },
		"load-path": { type: "string", multiple: true, default: [] },
		cwd: { type: "string" },
		"locals-convention": { type: "string" },
		"silence-deprecations": { type: "string" },
		"prelude-file": { type: "string" },
		"no-cache": { type: "boolean", default: false },
	},
	allowPositionals: true,
});

const cwd = path.resolve(values.cwd ?? process.cwd());
// Optional config file (defaults); loaded once, here — never in the per-file loop.
const config = await loadConfig(cwd);

// Merge flags over config (pure; see resolveSettings). A bad locals-convention from
// either source throws here — report it as a clean CLI error and exit.
let settings: ReturnType<typeof resolveSettings>;
try {
	settings = resolveSettings(
		cwd,
		{
			dir: positionals[0],
			loadPaths: values["load-path"] as string[],
			localsConvention: values["locals-convention"],
			silenceDeprecations: values["silence-deprecations"],
			preludeFile: values["prelude-file"],
			noCache: values["no-cache"],
		},
		config,
	);
} catch (err) {
	console.error((err as Error).message);
	process.exit(1);
}

const srcDir = settings.srcDir;
// A shared prelude is SCSS-syntax, so it's applied to `.scss` files only (see
// generateOne). Read once here; the string is passed through so the cache
// fingerprints its content and invalidates when it changes.
const prelude = settings.preludeFile
	? await readFile(settings.preludeFile, "utf8")
	: undefined;

const genOptions: GenerateOptions = {
	packageDir: cwd,
	loadPaths: settings.loadPaths,
	localsConvention: settings.localsConvention,
	silenceDeprecations: settings.silenceDeprecations,
	// Persistent content cache: an unchanged re-run skips the compile. `--no-cache`
	// forces a full recompile (e.g. to rule the cache out when debugging).
	cache: settings.cacheEnabled ? await createCache(cwd) : undefined,
};

async function generateOne(file: string): Promise<void> {
	try {
		// The prelude is SCSS-only (its concatenation is SCSS syntax); apply it to
		// `.scss` files and compile `.css`/`.sass` without it.
		const opts =
			prelude && file.endsWith(".scss")
				? { ...genOptions, prelude }
				: genOptions;
		await generateDts(file, opts);
	} catch (err) {
		console.error((err as Error).message);
		process.exitCode = 1;
	}
}

async function generateAll(): Promise<void> {
	const files = await scanModuleStylesheets(srcDir);
	if (files.length === 0) {
		console.log(
			`[styletyper] no *.module.{scss,css,sass} found under ${path.relative(cwd, srcDir) || "."} — nothing to do`,
		);
		return;
	}
	const start = performance.now();
	await mapWithConcurrency(files, CONCURRENCY, generateOne);
	await genOptions.cache?.save();
	const ms = Math.round(performance.now() - start);
	console.log(
		`[styletyper] generated typings for ${files.length} *.module.{scss,css,sass} file(s) in ${ms}ms`,
	);
}

await generateAll();

if (!values.watch) {
	// One-shot run: tear down the embedded-Sass process so node exits cleanly.
	await disposeCompiler();
} else {
	console.log(`[styletyper] watching ${path.relative(cwd, srcDir) || "."} …`);
	const pending = new Set<string>();
	const DEBOUNCE_MS = 50;
	const MAX_WAIT_MS = 500; // never stall longer than this since the FIRST event
	let timer: NodeJS.Timeout | undefined;
	let firstPendingAt: number | undefined;
	const flush = (): void => {
		timer = undefined;
		firstPendingAt = undefined;
		const batch = [...pending];
		pending.clear();
		void (async () => {
			await mapWithConcurrency(batch, CONCURRENCY, generateOne);
			await genOptions.cache?.save();
			console.log(`[styletyper] regenerated ${batch.length} file(s)`);
		})();
	};
	// `recursive` is supported on macOS + Windows, and on Linux only since kernel
	// 5.14 (older kernels silently watch the top level only → nested changes are
	// missed). `--watch` is a convenience for editor-less workflows; Vite/HMR dev
	// uses the plugin, and CI/build always does a one-shot full run.
	watch(srcDir, { recursive: true }, (_event, filename) => {
		if (!filename || !isModuleStylesheet(filename.toString())) return;
		pending.add(path.resolve(srcDir, filename.toString()));
		// Debounce bursts (editors emit several events per save), but cap the total
		// wait so a long burst (bulk rename, `git checkout`) can't chain debounces
		// indefinitely: shrink the delay as we approach MAX_WAIT_MS since the first
		// pending event, then flush.
		const now = Date.now();
		firstPendingAt ??= now;
		if (timer) clearTimeout(timer);
		const remaining = MAX_WAIT_MS - (now - firstPendingAt);
		timer = setTimeout(flush, Math.max(0, Math.min(DEBOUNCE_MS, remaining)));
	});
	// Tear down the embedded-Sass child process on exit so it isn't orphaned.
	for (const sig of ["SIGINT", "SIGTERM"] as const) {
		process.once(sig, () => {
			void disposeCompiler().finally(() => process.exit(0));
		});
	}
}
