import type { Config } from "tailwindcss";
import product from "../frontend/tailwind.config";

/**
 * One token layer for the product and its academy. The academy takes the app's whole Tailwind
 * theme as a preset — every colour role, both themes, the type scale, radii and shadows come from
 * `src/frontend/src/lib/tokens.ts` — and adds nothing of its own, so a token change re-skins both.
 */
const config: Config = {
  presets: [product],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
};

export default config;
