import { defineConfig } from "vite";
import { resolve } from "node:path";
// GitHub Pages serves the site from /<repo name>/ (taken from GITHUB_REPOSITORY in Actions, so a repo rename just works).
// Two pages: the game (index.html) and the developer page (dev.html).
const repo = (process.env.GITHUB_REPOSITORY || "lele-io/antigua-and-barbuda").split("/")[1];
export default defineConfig(({ command }) => ({
  base: command === "build" ? `/${repo}/` : "/",
  server: { port: 5173 },
  build: { rolldownOptions: { input: { main: resolve(import.meta.dirname, "index.html"), dev: resolve(import.meta.dirname, "dev.html") } } },
}));
