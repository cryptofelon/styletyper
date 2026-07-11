// In a real Next.js app this would be `Button.tsx` importing React — the typed
// className part is identical. It's a plain .ts here so the example needs no
// react/next install; the point is that these keys are fully typed and a typo is
// a compile-time error.
import badgeStyles from "./Badge.module.css";
import buttonStyles from "./Button.module.scss";

export function buttonClass(primary: boolean): string {
	// `buttonStyles.buttonPrimary` is the camelCased `&--primary`. F12 on it jumps
	// to the `&--primary` line in Button.module.scss — tsserver follows the
	// generated .d.ts.map natively, no editor plugin.
	return [buttonStyles.button, primary && buttonStyles.buttonPrimary]
		.filter(Boolean)
		.join(" ");
}

export const badgeClass: string = badgeStyles.badge;
