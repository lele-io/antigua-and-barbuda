import { defineConfig } from "vite";
import { resolve } from "node:path";
// Served at the root of the custom domain 235812.xyz (public/CNAME), so the base is "/".
// Two pages: the game (index.html) and the developer page (dev.html).
export default defineConfig(() => ({
  base: "/",
  server: { port: 5173 },
  build: {
    rolldownOptions: {
      input: { main: resolve(import.meta.dirname, "index.html"), dev: resolve(import.meta.dirname, "dev.html"), island: resolve(import.meta.dirname, "island.html"), pokemon: resolve(import.meta.dirname, "pokemon.html"), pokeseason: resolve(import.meta.dirname, "pokeseason.html") },
      // big libraries in their own files: they download in parallel with the game code and stay cached across game updates
      // (a deploy only changes the small game chunk, so returning players skip ~4 MB)
      output: { codeSplitting: { groups: [
        { name: "rapier", test: /node_modules[\/]@dimforge/ },
        { name: "three", test: /node_modules[\/]three/ },
      ] } },
    },
  },
}));
