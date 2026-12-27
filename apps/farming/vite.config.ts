import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "/farming/",
  server: { port: 5174, strictPort: true },
  build: {
    outDir: "../../farming",
    sourcemap: false,
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Keep the modern 3D renderer vendor separate from the farm scene code.
          // This lets browsers cache Three.js independently while the legacy Phaser
          // runtime remains in its own on-demand chunks for rollback compatibility.
          if (id.includes("/node_modules/three/")) return "three-vendor";
          if (id.includes("/node_modules/phaser3-rex-plugins/")) return "rex-ui";
          if (id.includes("/node_modules/phaser/")) return "phaser";
          if (id.includes("/node_modules/react/") || id.includes("/node_modules/react-dom/")) return "react-vendor";
        }
      }
    }
  },
  test: { environment: "node" }
});