import { defineConfig } from "vite";

export default defineConfig({
  // Beside its own index.html, wherever that is served from.
  base: "./",
  esbuild: {
    jsx: "automatic",
    jsxImportSource: "@toyz/loom",
    target: "es2022",
    keepNames: true,
  },
});
