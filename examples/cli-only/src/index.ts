// Typed by the committed Card.module.scss.d.ts, generated with `pnpm gen`
// (the `styletyper` CLI — no Vite anywhere in this example). With the
// typescript-plugin-styletyper editor plugin, F12 on `styles.card__title`
// jumps to the `&__title` line inside the .scss.
import styles from "./Card.module.scss";

export function cardClassNames(featured: boolean, compact: boolean): string {
	const classes = [styles.card];
	if (featured) classes.push(styles.cardFeatured); // &--featured, camelCased
	if (compact) classes.push(styles["card-compact"]); // original kebab key
	return classes.join(" ");
}

export const titleClassName: string = styles.card__title;
