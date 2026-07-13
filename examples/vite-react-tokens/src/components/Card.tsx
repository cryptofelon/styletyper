import styles from "./Card.module.scss";

export function Card({
	title,
	featured = false,
	children,
}: {
	title: string;
	featured?: boolean;
	children: React.ReactNode;
}) {
	// `styles.cardFeatured` (alias of "card--featured") and `styles.cardTitle`
	// (alias of "card__title" — underscores camelize too, styletyper 0.3.0+) are
	// real at runtime BECAUSE vite.config.ts declares localsConvention:
	// "camelCase" and styletyper mirrors it into the .d.ts. The original keys
	// stay typed as well: styles["card--featured"] works the same.
	return (
		<article
			className={
				featured ? `${styles.card} ${styles.cardFeatured}` : styles.card
			}
		>
			<h2 className={styles.cardTitle}>{title}</h2>
			<p className={styles.cardBody}>{children}</p>
			<a className={styles.cardLink} href="#top">
				Read more →
			</a>
		</article>
	);
}
