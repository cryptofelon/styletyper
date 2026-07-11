import { defineConfig } from "styletyper";

// The reason a Next.js (or any CLI) project reaches for a config file: put the
// scan dir and a shared prelude here ONCE, instead of repeating flags in every
// package.json script. Any CLI flag still overrides these.
//
// `defineConfig` is just an identity helper for editor autocomplete — a plain
// object works too.
export default defineConfig({
	src: "app", // the Next.js App Router lives in app/
	preludeFile: "app/styles/_prelude.scss", // $brand etc. in every .scss, no @use
});
