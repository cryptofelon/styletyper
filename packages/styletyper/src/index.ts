// Public programmatic API — the core generator, shared by the `styletyper` CLI
// and by the standalone `vite-plugin-styletyper` package (which depends on this
// one). Importing the core never touches vite.
export { generateDts, generateStylesheetDts } from "./generate";
export type { GenerateResult } from "./generate";
export { extractClasses } from "./extract";
export type { ExtractResult } from "./extract";
export {
	cleanOrphanDts,
	findWorkspaceRoot,
	hasSkippedSegment,
	isModuleStylesheet,
	MODULE_SUFFIXES,
	nearestPackageDir,
	removeGeneratedOutputs,
	scanModuleStylesheets,
} from "./scan";
export { disposeCompiler } from "./compiler";
export { createCache } from "./cache";
export type { DtsCache } from "./cache";
export {
	CONFIG_FILENAME,
	defineConfig,
	loadConfig,
	resolveSettings,
} from "./config";
export type { CliFlags, ResolvedSettings, StyletyperConfig } from "./config";
export type {
	CompileOptions,
	GenerateOptions,
	LocalsConvention,
} from "./options";
