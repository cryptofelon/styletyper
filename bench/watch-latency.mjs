// Watch-mode single-save latency: start each tool's watcher on a 200-file
// fixture, append a probe class to one file, and measure save → typings-updated
// (poll interval 4 ms, so measurements have a ~4 ms floor). Median of 7 saves.
//
// Run from bench/: `node watch-latency.mjs` (or `pnpm bench:watch-latency`).
import { execSync, spawn } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const BENCH = import.meta.dirname;
const BIN = path.join(BENCH, "node_modules", ".bin");
const FIXTURE = path.join(BENCH, "fixtures.noindex", "watch-200");
const TARGET = path.join(FIXTURE, "src", "Widget42.module.scss");
const DTS = `${TARGET}.d.ts`;
const SAVES = 7;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const TOOLS = {
	styletyper: [path.join(BIN, "styletyper"), ["src", "--watch"]],
	"happy-css-modules": [
		path.join(BIN, "hcm"),
		[
			"src/**/*.module.scss",
			"--localsConvention",
			"camelCase",
			"--logLevel",
			"silent",
			"--watch",
		],
	],
	"typed-scss-modules": [
		path.join(BIN, "typed-scss-modules"),
		["src", "--watch"],
	],
};

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const results = {};

for (const [name, [bin, args]] of Object.entries(TOOLS)) {
	// Fresh fixture per tool so probes/caches can't leak across contestants.
	execSync(
		`node ${path.join(BENCH, "gen-fixtures.mjs")} --out ${FIXTURE} --files 200 --classes 20`,
		{ stdio: "pipe" },
	);
	const child = spawn(bin, args, { cwd: FIXTURE, stdio: "ignore" });
	await sleep(6000); // let the initial full generation settle

	const latencies = [];
	for (let k = 0; k < SAVES; k++) {
		const probe = `probefix${k}`;
		const t0 = Date.now();
		appendFileSync(TARGET, `\n.${probe} { color: red; }\n`);
		for (;;) {
			await sleep(4);
			try {
				if (readFileSync(DTS, "utf8").includes(probe)) break;
			} catch {
				/* d.ts mid-write */
			}
			if (Date.now() - t0 > 20_000)
				throw new Error(`${name}: save ${k} timed out`);
		}
		latencies.push(Date.now() - t0);
		await sleep(400);
	}
	child.kill("SIGTERM");
	await sleep(300);
	results[name] = latencies;
	console.log(
		`${name}: median ${median(latencies)} ms  (all: ${latencies.join(", ")} ms)`,
	);
}

const lines = Object.entries(results).map(
	([name, xs]) => `| ${name} | ${median(xs)} ms | ${xs.join(", ")} |`,
);
const md = [
	"## Watch mode — single-save latency (200 files × 20 classes, median of 7 saves)",
	"",
	"| Tool | Median | All saves (ms) |",
	"|---|---|---|",
	...lines,
	"",
].join("\n");
writeFileSync(path.join(BENCH, "results", "WATCH.md"), md);
console.log("\nwrote results/WATCH.md");
