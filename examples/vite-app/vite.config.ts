import { defineConfig } from "vite";
import styletyper from "vite-plugin-styletyper";

export default defineConfig({
	// camelCase aliases at runtime (Vite exports them) — the plugin reads this
	// and types them too. Leave it out and both runtime and types are
	// original-names-only; either way they always match.
	css: { modules: { localsConvention: "camelCase" } },
	plugins: [styletyper()],
});
