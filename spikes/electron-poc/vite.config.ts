import { defineConfig } from "vite";

// The page is loaded from disk (file://), so its paths are relative.
export default defineConfig({
  root: "renderer",
  base: "./",
  build: { outDir: "../dist", emptyOutDir: true },
});
