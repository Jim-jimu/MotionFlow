import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  publicDir: path.resolve(__dirname, "../renderer/public"),
  resolve: {
    alias: {
      "@renderer": path.resolve(__dirname, "../renderer/src"),
      "@samples": path.resolve(__dirname, "../data/samples"),
    },
    dedupe: [
      "react",
      "react-dom",
      "remotion",
      "@remotion/player",
      "@remotion/transitions",
      "lucide-react",
      "zod",
    ],
  },
  server: {
    port: 5173,
    fs: {
      allow: [path.resolve(__dirname, "..")],
    },
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
      },
    },
  },
});
