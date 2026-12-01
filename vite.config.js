import { defineConfig } from "vite";
import { resolve } from "node:path";
// GitHub Pages serves the site from /rally-riot/. Two pages: the game (index.html) and the developer page (dev.html).
export default defineConfig(({ command }) => ({
  base: command === "build" ? "/rally-riot/" : "/",
  server: { port: 5173 },
  build: { rolldownOptions: { input: { main: resolve(import.meta.dirname, "index.html"), dev: resolve(import.meta.dirname, "dev.html") } } },
}));
