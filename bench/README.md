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
hyperfine`). Fixtures are generated locally and gitignored; results
(`bench/results/`) are committed as the snapshot of record, and the tables
below mirror them.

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

Snapshot: 2026-07-11.

- Machine: Apple Silicon (arm64), macOS — generic descriptor by design
- Node: v24.4.1, hyperfine: 1.20.0
- Methodology: hyperfine, 1 warmup + ≥5 measured runs per cell (7 for most), medians with (min–max)
- Measured on a busy developer workstation (editor, browser, containers running) — cells are accepted by dispersion (σ/median ≤ 0.12), re-run once otherwise; per-cell σ + 1-min load recorded in results/cells.json
- Worst accepted σ/median this run: 11.9%

## Tool versions

- styletyper `0.2.0`
- happy-css-modules `5.0.2`
- typed-scss-modules `8.1.1`
- typed-css-modules `0.9.1`
- css-modules-kit codegen `1.3.0`

## SCSS — cold (no outputs, no caches)

| Scale | styletyper | happy-css-modules | typed-scss-modules |
|---|---|---|---|
| 10 files × 20 classes | 214 ms (209 ms–221 ms) | 384 ms (372 ms–473 ms) | 471 ms (465 ms–476 ms) |
| 50 files × 20 classes | 245 ms (240 ms–272 ms) | 686 ms (673 ms–726 ms) | 658 ms (645 ms–665 ms) |
| 200 files × 20 classes | 358 ms (354 ms–367 ms) | 1767 ms (1719 ms–1896 ms) | 1234 ms (1207 ms–1273 ms) |
| 1000 files × 20 classes | 923 ms (901 ms–1081 ms) | 8422 ms (8246 ms–8655 ms) | 4050 ms (4002 ms–4372 ms) |
| 2000 files × 20 classes | 2306 ms (2139 ms–2843 ms) | 20672 ms (20000 ms–22598 ms) | 8272 ms (7974 ms–8940 ms) |

## SCSS — warm rerun (outputs present, nothing changed)

| Scale | styletyper | happy-css-modules | typed-scss-modules |
|---|---|---|---|
| 10 files × 20 classes | 55 ms (52 ms–62 ms) | 124 ms (119 ms–131 ms) | 461 ms (454 ms–497 ms) |
| 50 files × 20 classes | 56 ms (54 ms–62 ms) | 133 ms (127 ms–143 ms) | 647 ms (644 ms–658 ms) |
| 200 files × 20 classes | 63 ms (60 ms–73 ms) | 147 ms (142 ms–153 ms) | 1233 ms (1209 ms–1275 ms) |
| 1000 files × 20 classes | 94 ms (91 ms–100 ms) | 320 ms (296 ms–344 ms) | 4215 ms (4167 ms–4841 ms) |
| 2000 files × 20 classes | 133 ms (129 ms–142 ms) | 457 ms (435 ms–523 ms) | 8506 ms (8145 ms–8665 ms) |

## SCSS — class density, cold (200 files)

| Density | styletyper | happy-css-modules | typed-scss-modules |
|---|---|---|---|
| 200 files × 5 classes | 418 ms (383 ms–498 ms) | 2038 ms (1918 ms–2312 ms) | 1028 ms (892 ms–1134 ms) |
| 200 files × 20 classes | 358 ms (354 ms–367 ms) | 1767 ms (1719 ms–1896 ms) | 1234 ms (1207 ms–1273 ms) |
| 200 files × 50 classes | 473 ms (462 ms–500 ms) | 3589 ms (3458 ms–3652 ms) | 2269 ms (2174 ms–2367 ms) |

## Plain CSS — cold

| Set | styletyper | happy-css-modules | typed-css-modules | css-modules-kit codegen |
|---|---|---|---|---|
| 200 files × 20 classes | 158 ms (154 ms–166 ms) | 1537 ms (1523 ms–1693 ms) | 357 ms (354 ms–391 ms) | 389 ms (383 ms–401 ms) |

## Plain CSS — warm rerun

| Set | styletyper | happy-css-modules | typed-css-modules | css-modules-kit codegen |
|---|---|---|---|---|
| 200 files × 20 classes | 63 ms (61 ms–106 ms) | 171 ms (160 ms–189 ms) | 345 ms (340 ms–370 ms) | 374 ms (372 ms–388 ms) |

## Watch mode — single-save latency (200 files × 20 classes, median of 7 saves)

| Tool | Median | All saves (ms) |
|---|---|---|
| styletyper | 72 ms | 72, 74, 72, 69, 69, 72, 76 |
| happy-css-modules | 15 ms | 15, 15, 10, 9, 11, 15, 15 |
| typed-scss-modules | 100 ms | 91, 126, 71, 100, 104, 121, 82 |

<!-- RESULTS:END -->
