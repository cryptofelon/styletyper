import withStyletyper from "next-plugin-styletyper";

/** @type {import('next').NextConfig} */
const nextConfig = {
	// This repo lints with oxlint at the root, so skip Next's own ESLint pass
	// during `next build` (there's no eslint config to find anyway).
	eslint: { ignoreDuringBuilds: true },
};

// Generates a typed .d.ts next to every app/**/*.module.{scss,css} — for the whole
// app on `next build`, and live on save in `next dev`. `localsConvention` defaults
// to "asIs" (Next-sound); pass { src: "app" } etc. to override.
export default withStyletyper(nextConfig);
