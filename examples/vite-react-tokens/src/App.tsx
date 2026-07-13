import { useState } from "react";
import styles from "./App.module.scss";
import { Badge, type Tone } from "./components/Badge";
import { Button } from "./components/Button";
import { Card } from "./components/Card";

const tones: Tone[] = ["info", "success", "accent"];

export function App() {
	const [tone, setTone] = useState<Tone>("accent");
	return (
		<main className={styles.page}>
			<Card featured title="Design tokens, typed">
				Every stylesheet here uses tokens from src/styles/_tokens.scss without
				importing them — Vite's additionalData injects them, and styletyper
				replays that injection when it generates the types.
			</Card>
			<Card title="BEM names, camelCase access">
				This card isn't featured. The featured one above uses
				styles.cardFeatured — the camelCase alias of "card--featured".
			</Card>
			<div className={styles.actions}>
				{tones.map((t) => (
					<Button accent={t === tone} key={t} onClick={() => setTone(t)}>
						{t}
					</Button>
				))}
				<Badge tone={tone}>{tone} badge</Badge>
			</div>
		</main>
	);
}
