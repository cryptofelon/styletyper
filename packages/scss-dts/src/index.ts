// Public programmatic API — the core generator, shared by the CLI and by the
// Vite plugin (which lives on the `./vite` subpath so that importing the core
// never touches vite).
export { generateScssDts } from "./generate";
export type { GenerateResult } from "./generate";
export { extractClasses } from "./extract";
export type { ExtractResult } from "./extract";
export { isModuleStylesheet, MODULE_SUFFIXES, scanModuleScss } from "./scan";
export type {
	CompileOptions,
	GenerateOptions,
	LocalsConvention,
} from "./options";
