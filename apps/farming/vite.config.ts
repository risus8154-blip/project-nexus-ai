import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "/farming/",
  server: { port: 5174, strictPort: true },
  build: { outDir: "../../farming", sourcemap: true, emptyOutDir: true },
  test: { environment: "node", include: ["src/**/*.test.ts"], exclude: ["tests/pending-backend/**"] }
});