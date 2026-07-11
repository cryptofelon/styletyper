// Benchmark runner — orchestrates fixture generation + hyperfine cells and
// emits results/RESULTS.md. Run from bench/: `node run.mjs` (or `pnpm bench`).
//
// Privacy: every command hyperfine sees is RELATIVE (runner chdirs into the
// fixture), so no absolute paths, usernames, or hostnames can appear in the
// exported JSON or the results doc. Machine is described generically.
import { execFileSync, execSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const BENCH = import.meta.dirname;
const RESULTS = path.join(BENCH, "results");
mkdirSync(RESULTS, { recursive: true });

const BIN = "../../node_modules/.bin"; // relative to a fixture dir

// ---------------------------------------------------------------- contestants
// `clean` = what makes a run COLD. `warm` mode instead runs the tool once in
// hyperfine's --setup, then measures the tool's natural re-run behavior
// (recompile-and-skip-writes for styletyper/tsm/tcm; content-cache skip for hcm).
const TOOLS = {
	styletyper: {
		version: () => pkgVersion("styletyper"),
		scss: `${BIN}/styletyper src`,
		css: `${BIN}/styletyper src`,
		// Clear the persistent cache too, so `cold` is truly cold (no outputs, no
		// cache) and `warm` measures a genuine cache hit after the --setup run.
		clean: "rm -rf src/*.d.ts src/*.d.ts.map node_modules/.cache",
	},
	"happy-css-modules": {
		version: () => pkgVersion("happy-css-modules"),
		scss: `${BIN}/hcm 'src/**/*.module.scss' --localsConvention camelCase --logLevel silent`,
		css: `${BIN}/hcm 'src/**/*.module.css' --localsConvention camelCase --logLevel silent`,
		clean: "rm -rf src/*.d.ts src/*.d.ts.map node_modules",
	},
	"typed-scss-modules": {
		version: () => pkgVersion("typed-scss-modules"),
		scss: `${BIN}/typed-scss-modules src 2>/dev/null`,
		clean: "rm -rf src/*.d.ts",
	},
	"typed-css-modules": {
		version: () => pkgVersion("typed-css-modules"),
		css: `${BIN}/tcm src 2>/dev/null`,
		clean: "rm -rf src/*.d.ts",
	},
	"css-modules-kit codegen": {
		version: () => pkgVersion("@css-modules-kit/codegen"),
		css: `${BIN}/cmk`,
		clean: "rm -rf generated",
	},
};

function pkgVersion(name) {
	const p = path.join(BENCH, "node_modules", name, "package.json");
	return JSON.parse(readFileSync(p, "utf8")).version;
}

// ------------------------------------------------------------------ scenarios
const SCSS_TOOLS = ["styletyper", "happy-css-modules", "typed-scss-modules"];
const CSS_TOOLS = [
	"styletyper",
	"happy-css-modules",
	"typed-css-modules",
	"css-modules-kit codegen",
];

const SCENARIOS = [
	{
		id: "scale-10",
		files: 10,
		classes: 20,
		syntax: "scss",
		tools: SCSS_TOOLS,
		modes: ["cold", "warm"],
		runs: 7,
	},
	{
		id: "scale-50",
		files: 50,
		classes: 20,
		syntax: "scss",
		tools: SCSS_TOOLS,
		modes: ["cold", "warm"],
		runs: 7,
	},
	{
		id: "scale-200",
		files: 200,
		classes: 20,
		syntax: "scss",
		tools: SCSS_TOOLS,
		modes: ["cold", "warm"],
		runs: 7,
	},
	{
		id: "scale-1000",
		files: 1000,
		classes: 20,
		syntax: "scss",
		tools: SCSS_TOOLS,
		modes: ["cold", "warm"],
		runs: 5,
	},
	{
		id: "scale-2000",
		files: 2000,
		classes: 20,
		syntax: "scss",
		tools: SCSS_TOOLS,
		modes: ["cold", "warm"],
		runs: 5,
	},
	{
		id: "density-5",
		files: 200,
		classes: 5,
		syntax: "scss",
		tools: SCSS_TOOLS,
		modes: ["cold"],
		runs: 7,
	},
	// density-20 ≙ scale-200 cold (same parameters; the table reuses that row)
	{
		id: "density-50",
		files: 200,
		classes: 50,
		syntax: "scss",
		tools: SCSS_TOOLS,
		modes: ["cold"],
		runs: 7,
	},
	{
		id: "css-200",
		files: 200,
		classes: 20,
		syntax: "css",
		tools: CSS_TOOLS,
		modes: ["cold", "warm"],
		runs: 7,
	},
];

// --------------------------------------------------------------------- runner
function sh(cmd, opts = {}) {
	return execSync(cmd, { stdio: "pipe", encoding: "utf8", ...opts });
}

function generateFixture(s) {
	// `.noindex` suffix keeps Spotlight/mdworker from indexing the thousands of
	// generated tiny stylesheets — that indexing spikes system load mid-run and
	// trips the calm-gate. Same trick Xcode's DerivedData uses.
	const dir = path.join(BENCH, "fixtures.noindex", s.id);
	sh(
		`node ${path.join(BENCH, "gen-fixtures.mjs")} --out ${dir} --files ${s.files} --classes ${s.classes} --syntax ${s.syntax}`,
	);
	if (s.syntax === "css") {
		// css-modules-kit codegen is configured via tsconfig.json.
		writeFileSync(
			path.join(dir, "tsconfig.json"),
			`${JSON.stringify(
				{
					compilerOptions: { noEmit: true },
					include: ["src"],
					cmkOptions: { enabled: true },
				},
				null,
				"\t",
			)}\n`,
		);
	}
	return dir;
}

// The measurement box is a busy developer workstation (editor, browser,
// containers) whose baseline load never reaches zero. Don't gate on an idle
// machine that doesn't exist: skip only clear load SPIKES (short wait, high
// threshold) and judge each cell post-hoc by its own dispersion instead.
function waitForCalm() {
	for (let i = 0; i < 2; i++) {
		const load1 = os.loadavg()[0];
		if (load1 < 15) return load1;
		console.log(`  load ${load1.toFixed(1)} spiking — waiting 15s…`);
		execFileSync("sleep", ["15"]);
	}
	return os.loadavg()[0];
}

// Accept a cell when its relative dispersion is sane; otherwise re-run ONCE and
// keep the tighter result. σ/median ≤ 12% covers scheduler noise at these
// magnitudes without letting a load burst into the committed numbers.
const MAX_CV = 0.12;

const cells = [];

for (const s of SCENARIOS) {
	const cellPath = (toolName, mode) =>
		path.join(
			RESULTS,
			`${s.id}--${toolName.replaceAll(" ", "_")}--${mode}.json`,
		);
	// If every cell in this scenario is already committed, skip regenerating its
	// fixture. Writing thousands of files (a 2000-file fixture) spikes I/O load,
	// which pollutes the OTHER cells we still need to measure this run.
	const needed = s.modes.flatMap((mode) =>
		s.tools.filter((t) => TOOLS[t][s.syntax]).map((t) => cellPath(t, mode)),
	);
	const fullyCached = needed.every((p) => existsSync(p));
	const dir = fullyCached ? null : generateFixture(s);
	console.log(
		`\n=== ${s.id} (${s.files} files × ${s.classes} classes, ${s.syntax})${
			fullyCached ? " — resume, fixture skipped" : ""
		} ===`,
	);
	for (const mode of s.modes) {
		for (const toolName of s.tools) {
			const tool = TOOLS[toolName];
			const cmd = tool[s.syntax];
			if (!cmd) continue;
			const jsonPath = cellPath(toolName, mode);
			const record = (r, load, reran) =>
				cells.push({
					scenario: s.id,
					files: s.files,
					classes: s.classes,
					syntax: s.syntax,
					tool: toolName,
					mode,
					median: r.median,
					min: r.min,
					max: r.max,
					cv: r.stddev / r.median,
					loadBefore: load,
					reran,
				});
			// Resume support: a finished cell is never re-measured.
			if (existsSync(jsonPath)) {
				record(
					JSON.parse(readFileSync(jsonPath, "utf8")).results[0],
					-1,
					false,
				);
				console.log(`  (resume) ${toolName} ${mode} — keeping existing result`);
				continue;
			}
			const runCell = () => {
				const load = waitForCalm();
				const args = [
					"--warmup",
					"1",
					"--min-runs",
					String(s.runs),
					"--export-json",
					jsonPath,
					"--command-name",
					`${toolName} ${mode}`,
				];
				if (mode === "cold") args.push("--prepare", tool.clean);
				else args.push("--setup", `${tool.clean} && ${cmd}`);
				execFileSync("hyperfine", [...args, cmd], {
					cwd: dir,
					stdio: ["ignore", "inherit", "inherit"],
				});
				const r = JSON.parse(readFileSync(jsonPath, "utf8")).results[0];
				return { r, load };
			};
			let { r, load } = runCell();
			let reran = false;
			if (r.stddev / r.median > MAX_CV) {
				console.log(
					`  σ/median ${(r.stddev / r.median).toFixed(2)} > ${MAX_CV} — re-running cell once`,
				);
				const second = runCell();
				if (second.r.stddev / second.r.median < r.stddev / r.median) {
					({ r, load } = second);
				}
				reran = true;
			}
			record(r, load, reran);
		}
	}
}

// ------------------------------------------------------------------- summary
const ms = (sec) => `${Math.round(sec * 1000)} ms`;
const row = (c) => (c ? `${ms(c.median)} (${ms(c.min)}–${ms(c.max)})` : "—");
const find = (id, tool, mode) =>
	cells.find((c) => c.scenario === id && c.tool === tool && c.mode === mode);

function table(ids, tools, mode, label) {
	const head = `| ${label} | ${tools.join(" | ")} |`;
	const sep = `|---|${tools.map(() => "---|").join("")}`;
	const lines = ids.map((id) => {
		const s = SCENARIOS.find((x) => x.id === id);
		return `| ${s.files} files × ${s.classes} classes | ${tools.map((t) => row(find(id, t, mode))).join(" | ")} |`;
	});
	return [head, sep, ...lines].join("\n");
}

const versions = Object.entries(TOOLS)
	.map(([name, t]) => `- ${name} \`${t.version()}\``)
	.join("\n");

const summary = `# Benchmark results

- Machine: Apple Silicon (arm64), macOS — generic descriptor by design
- Node: ${process.version}, hyperfine: ${sh("hyperfine --version").trim().split(" ")[1]}
- Methodology: hyperfine, 1 warmup + ≥5 measured runs per cell (7 for most), medians with (min–max)
- Measured on a busy developer workstation (editor, browser, containers running) — cells are accepted by dispersion (σ/median ≤ ${MAX_CV}), re-run once otherwise; per-cell σ + 1-min load recorded in results/cells.json
- Worst accepted σ/median this run: ${(Math.max(...cells.map((c) => c.cv)) * 100).toFixed(1)}%

## Tool versions

${versions}

## SCSS — cold (no outputs, no caches)

${table(["scale-10", "scale-50", "scale-200", "scale-1000", "scale-2000"], SCSS_TOOLS, "cold", "Scale")}

## SCSS — warm rerun (outputs present, nothing changed)

${table(["scale-10", "scale-50", "scale-200", "scale-1000", "scale-2000"], SCSS_TOOLS, "warm", "Scale")}

## SCSS — class density, cold (200 files)

${table(["density-5", "scale-200", "density-50"], SCSS_TOOLS, "cold", "Density")}

## Plain CSS — cold

${table(["css-200"], CSS_TOOLS, "cold", "Set")}

## Plain CSS — warm rerun

${table(["css-200"], CSS_TOOLS, "warm", "Set")}
`;

writeFileSync(path.join(RESULTS, "RESULTS.md"), summary);
writeFileSync(
	path.join(RESULTS, "cells.json"),
	`${JSON.stringify(cells, null, "\t")}\n`,
);
console.log(`\nwrote results/RESULTS.md + results/cells.json`);
