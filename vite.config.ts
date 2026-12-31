import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    outDir: "dist",
    sourcemap: false,
    target: "es2022",
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/react") || id.includes("node_modules/react-dom")) {
            return "vendor-react";
          }
          if (id.includes("node_modules/zod")) {
            return "vendor-zod";
          }
          if (id.includes("node_modules/lucide-react")) {
            return "vendor-icons";
          }
          if (id.includes("node_modules/qrcode")) {
            return "vendor-qr";
          }
          if (id.includes("shared/showcaseCatalog")) {
            return "showcase-catalog";
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 8238,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8239",
        changeOrigin: true,
      },
    },
  },
});
