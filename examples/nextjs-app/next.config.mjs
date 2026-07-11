/** @type {import('next').NextConfig} */
const nextConfig = {
	// This repo lints with oxlint at the root, so skip Next's own ESLint pass
	// during `next build` (there's no eslint config to find anyway).
	eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
