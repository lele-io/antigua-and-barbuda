import { defineConfig } from "vite";
import { resolve } from "node:path";
// GitHub Pages serves the site from /<repo name>/ (taken from GITHUB_REPOSITORY in Actions, so a repo rename just works).
// Two pages: the game (index.html) and the developer page (dev.html).
const repo = (process.env.GITHUB_REPOSITORY || "lele-io/antigua-and-barbuda").split("/")[1];
export default defineConfig(({ command }) => ({
  base: command === "build" ? `/${repo}/` : "/",
  server: { port: 5173 },
  build: {
    rolldownOptions: {
      input: { main: resolve(import.meta.dirname, "index.html"), dev: resolve(import.meta.dirname, "dev.html") },
      // big libraries in their own files: they download in parallel with the game code and stay cached across game updates
      // (a deploy only changes the small game chunk, so returning players skip ~4 MB)
      output: { codeSplitting: { groups: [
        { name: "rapier", test: /node_modules[\/]@dimforge/ },
        { name: "three", test: /node_modules[\/]three/ },
      ] } },
    },
  },
}));
