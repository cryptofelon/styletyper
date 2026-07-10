// Public programmatic API — the core generator, shared by the `styletyper` CLI
// and by the standalone `vite-plugin-styletyper` package (which depends on this
// one). Importing the core never touches vite.
export { generateScssDts } from "./generate";
export type { GenerateResult } from "./generate";
export { extractClasses } from "./extract";
export type { ExtractResult } from "./extract";
export {
	findWorkspaceRoot,
	isModuleStylesheet,
	MODULE_SUFFIXES,
	nearestPackageDir,
	scanModuleScss,
} from "./scan";
export { disposeCompiler } from "./compiler";
export type {
	CompileOptions,
	GenerateOptions,
	LocalsConvention,
} from "./options";
