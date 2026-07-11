import {
	isExportableIdentifier,
	isValidIdentifier,
	type LocalsConvention,
	toCamelCase,
} from "./options";

/** A class identifier as emitted into the `.d.ts`, tagged for source mapping. */
export interface EmittedToken {
	/** The original SCSS class name this identifier derives from (for the map). */
	origin: string;
	/** 0-based line in the generated `.d.ts`. */
	line: number;
	/** 0-based column where the identifier (or its opening quote) starts. */
	column: number;
}

export interface EmitResult {
	/** The full `.d.ts` text (ends with a trailing newline). */
	dts: string;
	/** Every emitted class identifier, for building the declaration source map. */
	tokens: EmittedToken[];
}

interface KeyEntry {
	key: string;
	origin: string;
}

// Ordered, de-duplicated keys, each remembering the SCSS class it came from so the
// camelCase alias maps back to the same source location as the original.
function expandKeys(
	classNames: string[],
	convention: LocalsConvention,
): KeyEntry[] {
	const entries: KeyEntry[] = [];
	const seen = new Set<string>();
	const add = (key: string, origin: string): void => {
		if (seen.has(key)) return;
		seen.add(key);
		entries.push({ key, origin });
	};
	// Match css-loader/Vite semantics:
	//   asIs                    → original ONLY (no camelCase alias) — Next.js default
	//   camelCase / dashes      → original + camelized (both kept)
	//   camelCaseOnly / dashesOnly → camelized ONLY (original removed)
	// `toCamelCase` only camelizes dash separators, so the camelized form is the
	// same for camelCase and dashes (CSS class names only have dashes).
	const dropOriginal =
		convention === "camelCaseOnly" || convention === "dashesOnly";
	const addCamel = convention !== "asIs";
	for (const origin of classNames) {
		if (!dropOriginal) add(origin, origin);
		if (addCamel) add(toCamelCase(origin), origin);
	}
	return entries;
}

const OBJECT_MEMBER_PREFIX = "\treadonly ";
const NAMED_EXPORT_PREFIX = "export const ";

/**
 * Build the ESM `.d.ts`. Emits BOTH import shapes:
 *  - `export default styles` — for `import styles from "./X.module.scss"`.
 *  - `export const <id>: string` per valid-identifier key — for the
 *    `import * as styles` namespace form (`styles.foo`).
 *
 * Values are typed `string` (the runtime value is the *scoped* class name, not a
 * literal); type-safety comes from the KEYS — a missing class is a type error.
 */
export function emitDts(
	classNames: string[],
	mapFileName: string,
	convention: LocalsConvention,
): EmitResult {
	const keys = expandKeys(classNames, convention);
	const tokens: EmittedToken[] = [];
	const lines: string[] = [];

	lines.push("declare const styles: {");
	for (const { key, origin } of keys) {
		const ident = isValidIdentifier(key) ? key : JSON.stringify(key);
		tokens.push({
			origin,
			line: lines.length,
			column: OBJECT_MEMBER_PREFIX.length,
		});
		lines.push(`${OBJECT_MEMBER_PREFIX}${ident}: string;`);
	}
	lines.push("};");
	lines.push("export default styles;");

	for (const { key, origin } of keys) {
		// Reserved words (e.g. `switch`) are valid object members but illegal as a
		// `export const` binding — they stay reachable via the default export.
		if (!isExportableIdentifier(key)) continue;
		tokens.push({
			origin,
			line: lines.length,
			column: NAMED_EXPORT_PREFIX.length,
		});
		lines.push(`${NAMED_EXPORT_PREFIX}${key}: string;`);
	}

	lines.push(`//# sourceMappingURL=${mapFileName}`);
	lines.push("");

	return { dts: lines.join("\n"), tokens };
}
