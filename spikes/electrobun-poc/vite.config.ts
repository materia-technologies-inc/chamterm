import { defineConfig } from "vite";
import { resolve } from "node:path";
import { electrobunViteAliases } from "./.hutch/devkit/api/config/electrobun-vite";

// The page is loaded from views://, so its paths are relative.
export default defineConfig({
  resolve: { alias: electrobunViteAliases(resolve(import.meta.dirname, ".hutch/devkit")) },
  root: "src/mainview",
  base: "./",
  build: { outDir: "../../dist", emptyOutDir: true },
});
