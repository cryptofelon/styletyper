import { Button } from "./Button";
import badge from "./Badge.module.css";

export default function Home() {
	return (
		<main
			style={{
				maxWidth: 640,
				margin: "0 auto",
				padding: "64px 24px",
				display: "grid",
				gap: 20,
				justifyItems: "start",
			}}
		>
			<span className={badge.badge}>styletyper × next</span>
			<h1 style={{ margin: 0, letterSpacing: "-0.02em" }}>
				Typed CSS Modules in Next.js
			</h1>
			<p style={{ margin: 0, color: "#6b5f65" }}>
				Run <code>pnpm dev</code>, then edit <code>app/Button.module.scss</code>{" "}
				— add a class or rename one. The <code>.d.ts</code> regenerates on save,
				so <code>styles.*</code> autocompletes and typos are compile errors,
				with no Vite or webpack plugin.
			</p>
			<Button>Primary</Button>
		</main>
	);
}
