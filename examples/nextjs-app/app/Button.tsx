"use client";

import { useState } from "react";
import styles from "./Button.module.scss";

export function Button({ children }: { children: React.ReactNode }) {
	const [count, setCount] = useState(0);
	// `styles.button` and `styles["button--primary"]` are typed by the generated
	// Button.module.scss.d.ts and are EXACTLY the keys Next exports at runtime —
	// styletyper.config.mjs sets `localsConvention: "asIs"` to match Next's CSS
	// Modules. Try `styles.buttonPrimary`: it's a compile error (no camelCase
	// alias exists), just like at runtime. F12 jumps to the selector in the .scss.
	return (
		<button
			className={`${styles.button} ${styles["button--primary"]}`}
			onClick={() => setCount((c) => c + 1)}
			type="button"
		>
			{children} — clicked {count}×
		</button>
	);
}
