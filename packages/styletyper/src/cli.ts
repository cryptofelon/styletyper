#!/usr/bin/env node
import { watch } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { availableParallelism } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { createCache } from "./cache";
import { disposeCompiler } from "./compiler";
import { loadConfig, resolveSettings } from "./config";
import { mapWithConcurrency } from "./concurrency";
import { generateStylesheetDts } from "./generate";
import type { GenerateOptions } from "./options";
import {
	cleanOrphanDts,
	hasSkippedSegment,
	isModuleStylesheet,
	removeGeneratedOutputs,
	scanModuleStylesheets,
} from "./scan";

// Cap concurrent file generation. Sass runs in one embedded process and Lightning
// CSS is synchronous CPU work, so a moderate pool keeps the pipeline full without
// holding thousands of files (source + result) in memory at once on a big repo.
const CONCURRENCY = Math.max(4, Math.min(32, availableParallelism()));

const USAGE = `Usage: styletyper [dir] [options]

Generate TypeScript typings (.d.ts + .d.ts.map) next to every
*.module.{scss,css,sass} under [dir] (default: src).

Options:
  -w, --watch                    regenerate on change
      --cwd <dir>                working directory (default: .)
      --load-path <dir>          extra SCSS load path (repeatable)
      --locals-convention <c>    asIs | camelCase | dashes | camelCaseOnly |
                                 dashesOnly (default: asIs — match your bundler)
      --silence-deprecations <a,b>  Dart Sass deprecation ids to silence
      --prelude-file <file>      SCSS injected before every .scss compile
      --no-cache                 disable the on-disk content cache
  -h, --help                     show this help
  -v, --version                  print the version

A styletyper.config.mjs in the working directory supplies defaults for the
same settings; flags win. Docs: https://github.com/cryptofelon/styletyper`;

function fail(message: string): never {
	console.error(message);
	console.error(`\n${USAGE}`);
	process.exit(1);
}

// Defaults (run from a package dir): scans `<cwd>/src/**/*.module.{scss,css,sass}`,
// anchors NodePackageImporter at `<cwd>`, and uses `<cwd>/src` as the base load
// path. Cross-package `@use "@scope/pkg/…"` resolves via Node package resolution.
function parseCliArgs() {
	return parseArgs({
		options: {
			watch: { type: "boolean", short: "w", default: false },
			"load-path": { type: "string", multiple: true, default: [] },
			cwd: { type: "string" },
			"locals-convention": { type: "string" },
			"silence-deprecations": { type: "string" },
			"prelude-file": { type: "string" },
			"no-cache": { type: "boolean", default: false },
			help: { type: "boolean", short: "h", default: false },
			version: { type: "boolean", short: "v", default: false },
		},
		allowPositionals: true,
	});
}
let parsed: ReturnType<typeof parseCliArgs>;
try {
	parsed = parseCliArgs();
} catch (err) {
	// An unknown flag or a missing value must print usage, not a stack trace.
	fail(`[styletyper] ${(err as Error).message}`);
}
const { values, positionals } = parsed;

if (values.help) {
	console.log(USAGE);
	process.exit(0);
}
if (values.version) {
	const pkg = createRequire(import.meta.url)("../package.json") as {
		version: string;
	};
	console.log(pkg.version);
	process.exit(0);
}

const cwd = path.resolve(values.cwd ?? process.cwd());
// Optional config file (defaults); loaded once, here — never in the per-file loop.
let config: Awaited<ReturnType<typeof loadConfig>>;
try {
	config = await loadConfig(cwd);
} catch (err) {
	fail((err as Error).message);
}

// Merge flags over config (pure; see resolveSettings). A bad locals-convention or
// mistyped config field throws here — report it as a clean CLI error and exit.
let settings: ReturnType<typeof resolveSettings>;
try {
	settings = resolveSettings(
		cwd,
		{
			dir: positionals[0],
			loadPaths: values["load-path"],
			localsConvention: values["locals-convention"],
			silenceDeprecations: values["silence-deprecations"],
			preludeFile: values["prelude-file"],
			noCache: values["no-cache"],
		},
		config,
	);
} catch (err) {
	fail((err as Error).message);
}

const srcDir = settings.srcDir;
const srcDirLabel = path.relative(cwd, srcDir) || ".";
// A typo'd directory must be a hard error, not a green "nothing to do" — in CI
// that would silently pass with no typings generated.
try {
	if (!(await stat(srcDir)).isDirectory()) {
		fail(`[styletyper] not a directory: ${srcDirLabel}`);
	}
} catch (err) {
	if ((err as NodeJS.ErrnoException).code === "ENOENT") {
		fail(`[styletyper] directory not found: ${srcDirLabel} (${srcDir})`);
	}
	throw err;
}

// A shared prelude is SCSS-syntax, so it's applied to `.scss` files only (see
// generateOne). Read once here; the string is passed through so the cache
// fingerprints its content and invalidates when it changes.
let prelude: string | undefined;
if (settings.preludeFile) {
	try {
		prelude = await readFile(settings.preludeFile, "utf8");
	} catch {
		fail(
			`[styletyper] prelude file not found: ${path.relative(cwd, settings.preludeFile)}`,
		);
	}
}

const genOptions: GenerateOptions = {
	packageDir: cwd,
	loadPaths: settings.loadPaths,
	localsConvention: settings.localsConvention,
	silenceDeprecations: settings.silenceDeprecations,
	// Persistent content cache: an unchanged re-run skips the compile. `--no-cache`
	// forces a full recompile (e.g. to rule the cache out when debugging).
	cache: settings.cacheEnabled ? await createCache(cwd) : undefined,
};

async function exists(file: string): Promise<boolean> {
	try {
		await stat(file);
		return true;
	} catch {
		return false;
	}
}

/** Generate one stylesheet's typings. Returns false on a real failure. */
async function generateOne(file: string): Promise<boolean> {
	try {
		// The prelude is SCSS-only (its concatenation is SCSS syntax); apply it to
		// `.scss` files and compile `.css`/`.sass` without it.
		const opts =
			prelude && file.endsWith(".scss")
				? { ...genOptions, prelude }
				: genOptions;
		await generateStylesheetDts(file, opts);
		return true;
	} catch (err) {
		// The stylesheet vanished between the event/scan and the compile (deleted or
		// renamed) — clean up its generated outputs instead of reporting an error.
		if (!(await exists(file))) {
			await removeGeneratedOutputs(file);
			return true;
		}
		console.error((err as Error).message);
		process.exitCode = 1;
		return false;
	}
}

async function generateAll(): Promise<void> {
	const [files, orphans] = await Promise.all([
		scanModuleStylesheets(srcDir),
		// Typings whose stylesheet was deleted/renamed since the last run: removed,
		// so imports of dead stylesheets fail the typecheck.
		cleanOrphanDts(srcDir),
	]);
	if (orphans.length > 0) {
		console.log(
			`[styletyper] removed stale typings for ${orphans.length} deleted stylesheet(s)`,
		);
	}
	if (files.length === 0) {
		console.log(
			`[styletyper] no *.module.{scss,css,sass} found under ${srcDirLabel} — nothing to do`,
		);
		return;
	}
	const start = performance.now();
	let failed = 0;
	await mapWithConcurrency(files, CONCURRENCY, async (file) => {
		if (!(await generateOne(file))) failed += 1;
	});
	await genOptions.cache?.save();
	const ms = Math.round(performance.now() - start);
	const generated = files.length - failed;
	console.log(
		failed === 0
			? `[styletyper] generated typings for ${generated} *.module.{scss,css,sass} file(s) in ${ms}ms`
			: `[styletyper] generated typings for ${generated} file(s), FAILED for ${failed} in ${ms}ms`,
	);
}

await generateAll();

if (!values.watch) {
	// One-shot run: tear down the embedded-Sass process so node exits cleanly.
	await disposeCompiler();
} else {
	console.log(`[styletyper] watching ${srcDirLabel} …`);
	const pending = new Set<string>();
	let fullRescan = false;
	const DEBOUNCE_MS = 50;
	const MAX_WAIT_MS = 500; // never stall longer than this since the FIRST event
	let timer: NodeJS.Timeout | undefined;
	let firstPendingAt: number | undefined;
	// Batches are chained on one promise so they can never overlap: two rapid
	// saves of the same file would otherwise race their compiles and the OLDER
	// output could land (and be cached) last.
	let queue: Promise<void> = Promise.resolve();
	const flush = (): void => {
		timer = undefined;
		firstPendingAt = undefined;
		const previous = queue;
		queue = (async () => {
			await previous;
			// Snapshot inside the chained task: events that arrived while the previous
			// batch ran are picked up here, post-edit state, never mid-flight.
			const doFull = fullRescan;
			fullRescan = false;
			// Union, not replace: a full rescan can't see files that were just
			// DELETED, but those still sit in `pending` and need their generated
			// outputs cleaned up (generateOne handles the missing-file path).
			const scanned = doFull ? await scanModuleStylesheets(srcDir) : [];
			const batch = [...new Set([...scanned, ...pending])];
			pending.clear();
			if (batch.length === 0) return;
			let failed = 0;
			await mapWithConcurrency(batch, CONCURRENCY, async (file) => {
				if (!(await generateOne(file))) failed += 1;
			});
			await genOptions.cache?.save();
			console.log(
				doFull
					? `[styletyper] partial changed — rechecked ${batch.length} file(s)${failed ? `, ${failed} failed` : ""}`
					: `[styletyper] regenerated ${batch.length - failed} file(s)${failed ? `, ${failed} failed` : ""}`,
			);
		})();
	};
	// `recursive` is supported on macOS + Windows, and on Linux only since kernel
	// 5.14 (older kernels silently watch the top level only → nested changes are
	// missed). `--watch` is a convenience for editor-less workflows; Vite/HMR dev
	// uses the plugin, and CI/build always does a one-shot full run.
	watch(srcDir, { recursive: true }, (_event, filename) => {
		if (!filename) return;
		const rel = filename.toString();
		if (hasSkippedSegment(rel)) return; // same exclusions as the scanner
		if (isModuleStylesheet(rel)) {
			pending.add(path.resolve(srcDir, rel));
		} else if (/\.(scss|sass|css)$/.test(rel)) {
			// A partial/global stylesheet changed — its dependents' typings may be
			// stale. Recheck everything; the content cache skips unaffected modules.
			fullRescan = true;
		} else {
			return;
		}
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
