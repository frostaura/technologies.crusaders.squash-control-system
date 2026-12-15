import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/**
 * The academy is a static site on GitHub Pages under a sub-path
 * (`https://frostaura.github.io/technologies.crusaders.squash-control-system/`), so every URL it
 * writes is relative (`base: "./"`) and its routes live in the hash. That also makes `dist/`
 * work opened from disk, with no server at all.
 */
export default defineConfig({
  base: "./",
  plugins: [react()],
  server: { port: Number(process.env.ACADEMY_PORT ?? 5180), strictPort: true },
  preview: { port: Number(process.env.ACADEMY_PORT ?? 5180), strictPort: true },
});
