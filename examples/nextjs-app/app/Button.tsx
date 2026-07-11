"use client";

import { useState } from "react";
import styles from "./Button.module.scss";

export function Button({ children }: { children: React.ReactNode }) {
	const [count, setCount] = useState(0);
	// Both `styles.button` and `styles["button--primary"]` are typed by the
	// generated Button.module.scss.d.ts — try `styles.buton`, it's a compile
	// error, and F12 jumps to the selector in the .scss.
	//
	// NOTE: Next's CSS Modules don't camelCase class names, so use the original
	// `styles["button--primary"]` here. styletyper also types the camelCase alias
	// `styles.buttonPrimary` (css-loader/Vite's convention), but Next doesn't
	// export it at runtime — the original key is the one that works in Next.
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
