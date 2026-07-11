// Deterministic fixture generator for the benchmark suite.
//
//   node gen-fixtures.mjs --out fixtures.noindex/scale-200 --files 200 --classes 20 \
//        --syntax scss --partial-share 0.25 --nesting bem
//
// Fully seeded (mulberry32) — identical inputs always produce byte-identical
// trees, and nothing derives from the clock, the machine, or the path.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({
	options: {
		out: { type: "string" },
		files: { type: "string", default: "10" },
		classes: { type: "string", default: "20" },
		syntax: { type: "string", default: "scss" }, // scss | css
		nesting: { type: "string", default: "bem" }, // bem | flat
		"partial-share": { type: "string", default: "0.25" }, // scss only
		seed: { type: "string", default: "1" },
	},
});
if (!values.out) throw new Error("--out is required");
const FILES = Number(values.files);
const CLASSES = Number(values.classes);
const SYNTAX = values.syntax;
const NESTING = values.nesting;
const PARTIAL_SHARE = SYNTAX === "scss" ? Number(values["partial-share"]) : 0;
const SEED = Number(values.seed);

// mulberry32 — tiny deterministic PRNG.
function prng(seed) {
	let a = seed >>> 0;
	return () => {
		a |= 0;
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const NOUNS = [
	"card",
	"panel",
	"badge",
	"chip",
	"toolbar",
	"banner",
	"avatar",
	"drawer",
];
const ADJS = [
	"order",
	"user",
	"billing",
	"search",
	"nav",
	"detail",
	"modal",
	"inline",
];
const ELEMENTS = ["title", "body", "icon", "footer", "label", "meta"];
const MODIFIERS = [
	"active",
	"disabled",
	"wide",
	"compact",
	"featured",
	"muted",
];

const pick = (rand, arr) => arr[Math.floor(rand() * arr.length)];
const hex = (rand) =>
	`#${Math.floor(rand() * 0xffffff)
		.toString(16)
		.padStart(6, "0")}`;

// ~50% kebab block names (exercises camelCase aliasing), ~50% camel.
function blockName(rand, fileIdx, blockIdx) {
	const kebab = rand() < 0.5;
	const adj = pick(rand, ADJS);
	const noun = pick(rand, NOUNS);
	return kebab
		? `${adj}-${noun}-${fileIdx}x${blockIdx}`
		: `${adj}${noun[0].toUpperCase()}${noun.slice(1)}${fileIdx}x${blockIdx}`;
}

function decls(rand, indent) {
	const lines = [
		`${indent}padding: ${4 + Math.floor(rand() * 12)}px ${8 + Math.floor(rand() * 8)}px;`,
		`${indent}color: ${hex(rand)};`,
	];
	if (rand() < 0.4)
		lines.push(`${indent}border-radius: ${2 + Math.floor(rand() * 10)}px;`);
	return lines;
}

// One file = ceil(classes/5) blocks of [block, 2 elements, 2 modifiers].
function scssFile(rand, fileIdx, usePartial) {
	const lines = [];
	if (usePartial) lines.push(`@use "./theme/shared" as sh;`, "");
	let emitted = 0;
	for (let b = 0; emitted < CLASSES; b++) {
		const block = blockName(rand, fileIdx, b);
		lines.push(`.${block} {`);
		lines.push(...decls(rand, "\t"));
		if (usePartial && b === 0) lines.push(`\tborder-color: sh.$accent;`);
		emitted++;
		for (let e = 0; e < 2 && emitted < CLASSES; e++, emitted++) {
			const el = `${ELEMENTS[e]}`;
			if (NESTING === "bem") {
				lines.push("", `\t&__${el} {`, ...decls(rand, "\t\t"), "\t}");
			} else {
				lines.push(`}`, "", `.${block}__${el} {`, ...decls(rand, "\t"));
			}
		}
		for (let m = 0; m < 2 && emitted < CLASSES; m++, emitted++) {
			const mod = `${MODIFIERS[m]}`;
			if (NESTING === "bem") {
				lines.push("", `\t&--${mod} {`, ...decls(rand, "\t\t"), "\t}");
			} else {
				lines.push(`}`, "", `.${block}--${mod} {`, ...decls(rand, "\t"));
			}
		}
		lines.push("}", "");
	}
	return lines.join("\n");
}

// Plain CSS: flat selectors only (maximum cross-tool comparability — no native
// nesting, since older extractors don't parse it).
function cssFile(rand, fileIdx) {
	const lines = [];
	let emitted = 0;
	for (let b = 0; emitted < CLASSES; b++) {
		const block = blockName(rand, fileIdx, b);
		lines.push(`.${block} {`, ...decls(rand, "\t"), "}", "");
		emitted++;
		for (let e = 0; e < 2 && emitted < CLASSES; e++, emitted++) {
			lines.push(`.${block}__${ELEMENTS[e]} {`, ...decls(rand, "\t"), "}", "");
		}
		for (let m = 0; m < 2 && emitted < CLASSES; m++, emitted++) {
			lines.push(`.${block}--${MODIFIERS[m]} {`, ...decls(rand, "\t"), "}", "");
		}
	}
	return lines.join("\n");
}

const out = path.resolve(values.out);
rmSync(out, { recursive: true, force: true });
mkdirSync(path.join(out, "src"), { recursive: true });

if (SYNTAX === "scss" && PARTIAL_SHARE > 0) {
	mkdirSync(path.join(out, "src", "theme"), { recursive: true });
	writeFileSync(
		path.join(out, "src", "theme", "_shared.scss"),
		[
			"$radius: 8px;",
			"$accent: #4f46e5;",
			"@mixin focus-ring {",
			"\toutline: 2px solid $accent;",
			"}",
			"",
		].join("\n"),
	);
}

const every = PARTIAL_SHARE > 0 ? Math.round(1 / PARTIAL_SHARE) : 0;
for (let i = 0; i < FILES; i++) {
	const rand = prng(SEED * 1_000_003 + i);
	const usePartial = every > 0 && i % every === 0;
	const name = `Widget${i}.module.${SYNTAX}`;
	const content =
		SYNTAX === "css" ? cssFile(rand, i) : scssFile(rand, i, usePartial);
	writeFileSync(path.join(out, "src", name), content);
}

console.log(
	`generated ${FILES} ${SYNTAX} file(s) × ${CLASSES} classes (nesting=${NESTING}, partial-share=${PARTIAL_SHARE}) → ${values.out}`,
);
