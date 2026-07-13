import styles from "./Button.module.scss";

export function Button({
	accent = false,
	children,
	onClick,
}: {
	accent?: boolean;
	children: React.ReactNode;
	onClick?: () => void;
}) {
	// `styles.buttonAccent` is the camelCase alias of `&--accent`. It's typed by
	// the generated .d.ts AND real at runtime, because vite.config.ts declares
	// localsConvention: "camelCase" and styletyper mirrors it.
	return (
		<button
			className={
				accent ? `${styles.button} ${styles.buttonAccent}` : styles.button
			}
			onClick={onClick}
			type="button"
		>
			{children}
		</button>
	);
}
