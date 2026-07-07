import { scssDts } from "@anterra/scss-dts/vite";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [scssDts()],
});
