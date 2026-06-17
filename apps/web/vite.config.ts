import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"

export default defineConfig({
  plugins: [react()],
  server: {
    port: 4310,
    proxy: {
      "/api": "http://localhost:4320",
      "/auth": "http://localhost:4320",
      "/health": "http://localhost:4320",
    },
  },
  resolve: {
    alias: {
      "@jam/shared": new URL("../../packages/shared/src/index.ts", import.meta.url).pathname,
    },
  },
})
