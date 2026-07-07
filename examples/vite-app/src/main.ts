// `styles` is fully typed by the committed Button.module.scss.d.ts (generated
// by the scss-dts Vite plugin — see vite.config.ts). A typo like
// `styles.buton` is a compile-time error, and with the
// @anterra/typescript-plugin-scss-dts editor plugin, F12 on `styles.button`
// jumps into the .scss selector.
import styles from "./Button.module.scss";

const app = document.querySelector<HTMLDivElement>("#app");

const primary = document.createElement("button");
primary.className = `${styles.button} ${styles.buttonPrimary}`; // &--primary, camelCased
primary.textContent = "Primary";

const large = document.createElement("button");
large.className = `${styles.button} ${styles["button-lg"]}`; // original kebab key
large.textContent = "Large";

app?.append(primary, large);
