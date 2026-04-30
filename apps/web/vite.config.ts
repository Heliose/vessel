import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Base "./" so the build works under both a domain root and a static-host subpath
// (GitHub Pages, Netlify subfolders, even file:// when opened directly).
export default defineConfig({
  plugins: [react()],
  base: "./",
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@vessel/three-d": path.resolve(__dirname, "../../packages/three-d/src/index.ts"),
    },
  },
  server: { port: 5173, host: true },
});
