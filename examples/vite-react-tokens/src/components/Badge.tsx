import styles from "./Badge.module.scss";

export type Tone = "info" | "success" | "accent";

export function Badge({
	tone,
	children,
}: {
	tone: Tone;
	children: React.ReactNode;
}) {
	// Dynamic lookup through the ORIGINAL kebab keys — TypeScript narrows the
	// template literal to "badge--info" | "badge--success" | "badge--accent"
	// and checks each against the generated .d.ts. This is why "camelCase"
	// (originals + aliases) beats "camelCaseOnly" for real-world code.
	return (
		<span className={`${styles.badge} ${styles[`badge--${tone}`]}`}>
			{children}
		</span>
	);
}
