# Benchmark results

- Machine: Apple Silicon (arm64), macOS — generic descriptor by design
- Node: v24.4.1, hyperfine: 1.20.0
- Methodology: hyperfine, 1 warmup + ≥5 measured runs per cell (7 for most), medians with (min–max)
- Measured on a busy developer workstation (editor, browser, containers running) — cells are accepted by dispersion (σ/median ≤ 0.12), re-run once otherwise; per-cell σ + 1-min load recorded in results/cells.json
- Worst accepted σ/median this run: 39.5%

## Tool versions

- styletyper `0.1.0`
- happy-css-modules `5.0.2`
- typed-scss-modules `8.1.1`
- typed-css-modules `0.9.1`
- css-modules-kit codegen `1.3.0`

## SCSS — cold (no outputs, no caches)

| Scale | styletyper | happy-css-modules | typed-scss-modules |
|---|---|---|---|
| 10 files × 20 classes | 199 ms (191 ms–229 ms) | 334 ms (330 ms–339 ms) | 453 ms (444 ms–457 ms) |
| 50 files × 20 classes | 227 ms (222 ms–238 ms) | 539 ms (528 ms–633 ms) | 640 ms (632 ms–645 ms) |
| 200 files × 20 classes | 366 ms (333 ms–466 ms) | 1246 ms (1236 ms–1312 ms) | 1258 ms (1189 ms–1306 ms) |
| 1000 files × 20 classes | 882 ms (875 ms–898 ms) | 5358 ms (5353 ms–5449 ms) | 3698 ms (3677 ms–3821 ms) |
| 2000 files × 20 classes | 1860 ms (1579 ms–1926 ms) | 19001 ms (15964 ms–21183 ms) | 8278 ms (8186 ms–8596 ms) |

## SCSS — warm rerun (outputs present, nothing changed)

| Scale | styletyper | happy-css-modules | typed-scss-modules |
|---|---|---|---|
| 10 files × 20 classes | 54 ms (50 ms–77 ms) | 116 ms (113 ms–123 ms) | 456 ms (450 ms–466 ms) |
| 50 files × 20 classes | 56 ms (54 ms–72 ms) | 123 ms (119 ms–143 ms) | 633 ms (618 ms–654 ms) |
| 200 files × 20 classes | 62 ms (60 ms–82 ms) | 148 ms (138 ms–191 ms) | 1182 ms (1161 ms–1241 ms) |
| 1000 files × 20 classes | 88 ms (84 ms–95 ms) | 231 ms (224 ms–271 ms) | 3724 ms (3649 ms–3996 ms) |
| 2000 files × 20 classes | 136 ms (132 ms–188 ms) | 500 ms (443 ms–516 ms) | 7642 ms (6616 ms–8657 ms) |

## SCSS — class density, cold (200 files)

| Density | styletyper | happy-css-modules | typed-scss-modules |
|---|---|---|---|
| 200 files × 5 classes | 389 ms (371 ms–399 ms) | 1485 ms (1431 ms–1558 ms) | 927 ms (906 ms–1003 ms) |
| 200 files × 20 classes | 366 ms (333 ms–466 ms) | 1246 ms (1236 ms–1312 ms) | 1258 ms (1189 ms–1306 ms) |
| 200 files × 50 classes | 495 ms (471 ms–559 ms) | 6641 ms (3513 ms–11207 ms) | 2216 ms (2069 ms–2369 ms) |

## Plain CSS — cold

| Set | styletyper | happy-css-modules | typed-css-modules | css-modules-kit codegen |
|---|---|---|---|---|
| 200 files × 20 classes | 423 ms (380 ms–520 ms) | 1211 ms (1121 ms–1552 ms) | 323 ms (318 ms–335 ms) | 358 ms (353 ms–371 ms) |

## Plain CSS — warm rerun

| Set | styletyper | happy-css-modules | typed-css-modules | css-modules-kit codegen |
|---|---|---|---|---|
| 200 files × 20 classes | 63 ms (61 ms–77 ms) | 141 ms (135 ms–193 ms) | 321 ms (316 ms–395 ms) | 363 ms (351 ms–455 ms) |
