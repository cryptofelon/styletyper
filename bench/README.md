# Benchmarks

Receipts for the performance claims in the root README: a committed,
deterministic harness anyone can re-run with one command. Nothing here runs in
CI — shared runners produce garbage numbers; run it on quiet local hardware.

## Reproduce

```sh
pnpm install && pnpm -r build            # from the repo root
pnpm --filter styletyper-bench bench       # full matrix → bench/results/RESULTS.md
pnpm --filter styletyper-bench bench:watch-latency
```

Requires [hyperfine](https://github.com/sharkdp/hyperfine) (`brew install
hyperfine`). Fixtures and raw results are generated locally and gitignored; the
tables below are a committed snapshot.

## Methodology

- **Fixtures** are fully deterministic (`gen-fixtures.mjs`, seeded PRNG —
  nothing derives from the clock or the machine): realistic BEM SCSS (blocks +
  `&__` elements + `&--` modifiers, ~50% kebab-case names to exercise camelCase
  aliasing, 25% of files `@use` a shared partial), and a flat plain-CSS set for
  the CSS-capable contestants.
- **hyperfine**, 1 warmup + ≥5 measured runs per cell (7 for all but the
  1000-file cells); tables report **median (min–max)** wall time, including
  each CLI's startup.
- **Cold** = outputs and caches removed before every run (hyperfine
  `--prepare`). **Warm rerun** = the tool ran once, then we measure its natural
  no-change rerun — that means recompile-and-skip-writes for styletyper /
  typed-scss-modules / typed-css-modules, and a content-cache skip for
  happy-css-modules. Different strategies, same user experience measured:
  "I ran it again and nothing changed."
- **Watch latency** = save → typings updated on disk, polled at 4 ms
  resolution; median of 7 saves on the 200-file set.
- The runner records the 1-minute load average before every cell and **waits
  for load < 6** before measuring; anything suspicious was re-run.

## Fairness footnotes (read before quoting numbers)

The tools do **not** do identical work — the deltas below overstate or
understate honestly:

- **styletyper** emits the most: default-export object + named export per class
  + camelCase aliases **and** a `.d.ts.map` declaration map (that's what makes
  zero-setup Go-to-Definition work). Compiled by native Dart Sass
  (`sass-embedded`) + Lightning CSS (Rust).
- **happy-css-modules** also emits `.d.ts.map` (default-export-only `.d.ts`),
  compiled by the pure-JS `sass` package, files processed strictly serially.
  Its published engine range wants Node `^22.20 || ^24.8 || >=26`; this run
  used the closest available system Node (see below) where 5.0.2 works
  correctly. Its warm number benefits from its content cache (by design).
- **typed-scss-modules** emits named exports only (camelized; original kebab
  keys dropped) and **no source maps** — meaningfully less output work.
  Pure-JS `sass`.
- **typed-css-modules** emits a default-export `.d.ts` only, **no maps**,
  plain-CSS parsing via postcss — the lightest workload of the field.
- **css-modules-kit codegen** emits `.d.ts` (no maps) to a separate
  `generated/` dir and is configured via `tsconfig.json`; it is one piece of a
  larger editor-plugin system, so its CLI numbers aren't its whole story.
- styletyper's watch loop deliberately debounces 50 ms (editors emit several
  events per save), so its watch latency has a ~50 ms floor by design.

## Results

<!-- RESULTS:BEGIN — snapshot of results/RESULTS.md + results/WATCH.md from the run described below. Regenerate with the commands above. -->

Snapshot: 2026-07-07.

- Machine: Apple Silicon (arm64), macOS — generic descriptor by design
- Node: v24.4.1, hyperfine: 1.20.0
- Methodology: hyperfine, 1 warmup + ≥5 measured runs per cell (7 for most), medians with (min–max)
- Measured on a busy developer workstation (editor, browser, containers running) — cells are accepted by dispersion (σ/median ≤ 0.12), re-run once otherwise; per-cell σ + 1-min load recorded in results/cells.json
- Worst accepted σ/median this run: 11.7%

## Tool versions

- styletyper `0.1.0`
- happy-css-modules `5.0.2`
- typed-scss-modules `8.1.1`
- typed-css-modules `0.9.1`
- css-modules-kit codegen `1.3.0`

## SCSS — cold (no outputs, no caches)

| Scale | styletyper | happy-css-modules | typed-scss-modules |
|---|---|---|---|
| 10 files × 20 classes | 187 ms (176 ms–217 ms) | 341 ms (332 ms–385 ms) | 475 ms (452 ms–486 ms) |
| 50 files × 20 classes | 222 ms (216 ms–260 ms) | 548 ms (543 ms–553 ms) | 639 ms (622 ms–735 ms) |
| 200 files × 20 classes | 336 ms (323 ms–364 ms) | 1321 ms (1203 ms–1363 ms) | 1156 ms (1132 ms–1182 ms) |
| 1000 files × 20 classes | 1019 ms (987 ms–1039 ms) | 5766 ms (5680 ms–5845 ms) | 4713 ms (4622 ms–5073 ms) |

## SCSS — warm rerun (outputs present, nothing changed)

| Scale | styletyper | happy-css-modules | typed-scss-modules |
|---|---|---|---|
| 10 files × 20 classes | 190 ms (183 ms–211 ms) | 117 ms (113 ms–162 ms) | 457 ms (447 ms–463 ms) |
| 50 files × 20 classes | 234 ms (218 ms–252 ms) | 124 ms (119 ms–139 ms) | 644 ms (610 ms–649 ms) |
| 200 files × 20 classes | 302 ms (298 ms–319 ms) | 140 ms (134 ms–196 ms) | 1498 ms (1426 ms–1666 ms) |
| 1000 files × 20 classes | 890 ms (845 ms–947 ms) | 269 ms (258 ms–304 ms) | 4183 ms (3986 ms–4795 ms) |

## SCSS — class density, cold (200 files)

| Density | styletyper | happy-css-modules | typed-scss-modules |
|---|---|---|---|
| 200 files × 5 classes | 311 ms (306 ms–322 ms) | 1111 ms (1066 ms–1185 ms) | 913 ms (899 ms–975 ms) |
| 200 files × 20 classes | 336 ms (323 ms–364 ms) | 1321 ms (1203 ms–1363 ms) | 1156 ms (1132 ms–1182 ms) |
| 200 files × 50 classes | 458 ms (450 ms–551 ms) | 2659 ms (2613 ms–2732 ms) | 2183 ms (2163 ms–2449 ms) |

## Plain CSS — cold

| Set | styletyper | happy-css-modules | typed-css-modules | css-modules-kit codegen |
|---|---|---|---|---|
| 200 files × 20 classes | 330 ms (318 ms–404 ms) | 1179 ms (1161 ms–1305 ms) | 346 ms (333 ms–388 ms) | 377 ms (374 ms–379 ms) |

## Plain CSS — warm rerun

| Set | styletyper | happy-css-modules | typed-css-modules | css-modules-kit codegen |
|---|---|---|---|---|
| 200 files × 20 classes | 306 ms (298 ms–309 ms) | 158 ms (148 ms–198 ms) | 332 ms (326 ms–351 ms) | 362 ms (356 ms–385 ms) |

## Watch mode — single-save latency (200 files × 20 classes, median of 7 saves)

| Tool | Median | All saves (ms) |
|---|---|---|
| styletyper | 71 ms | 71, 70, 73, 67, 71, 78, 73 |
| happy-css-modules | 23 ms | 24, 23, 32, 22, 18, 18, 25 |
| typed-scss-modules | 117 ms | 117, 34, 138, 132, 90, 125, 59 |

<!-- RESULTS:END -->
