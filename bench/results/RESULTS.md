# Benchmark results

- Machine: Apple Silicon (arm64), macOS — generic descriptor by design
- Node: v24.4.1, hyperfine: 1.20.0
- Methodology: hyperfine, 1 warmup + ≥5 measured runs per cell (7 for most), medians with (min–max)
- Measured on a busy developer workstation (editor, browser, containers running) — cells are accepted by dispersion (σ/median ≤ 0.12), re-run once otherwise; per-cell σ + 1-min load recorded in results/cells.json
- Worst accepted σ/median this run: 11.9%

## Tool versions

- styletyper `0.1.0`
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
