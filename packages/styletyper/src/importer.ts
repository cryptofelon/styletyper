import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { FileImporter } from "sass-embedded";

/**
 * Resolve bare package specifiers in `@use "@scope/pkg/subpath"` via Node's
 * package resolution, which honors the target package's `exports` map (e.g. a
 * design-system package mapping `"./theme/tokens/colors"` →
 * `"./src/theme/tokens/_colors.scss"`).
 *
 * This is the piece `NodePackageImporter` does NOT cover — it only handles
 * `pkg:`-scheme URLs, whereas stylesheets commonly write the bare specifier
 * directly (Vite's own sass integration resolves it that way during dev/build).
 * `loadPaths` can't substitute, because it does plain filesystem resolution and
 * can't apply an `exports` remap like `theme/…` → `src/theme/…`.
 */
export function packageSpecifierImporter(
	packageDir: string,
): FileImporter<"sync"> {
	// Used when sass can't tell us the importing file (rare); resolution then
	// happens from the package root.
	const fallbackFrom = path.join(packageDir, "__styletyper-entry__.scss");

	return {
		findFileUrl(url, context) {
			// Relative / absolute / scheme URLs are sass's / loadPaths' job.
			if (url.startsWith(".") || url.startsWith("/") || /^[a-z]+:/i.test(url)) {
				return null;
			}
			const from = context.containingUrl
				? fileURLToPath(context.containingUrl)
				: fallbackFrom;
			try {
				return pathToFileURL(createRequire(from).resolve(url));
			} catch {
				return null; // not a resolvable package → let other importers try
			}
		},
	};
}
