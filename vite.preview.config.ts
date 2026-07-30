import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  root: resolve(import.meta.dirname, "preview"),
  publicDir: resolve(import.meta.dirname, "public"),
  server: {
    port: 4178,
    strictPort: true,
  },
});
