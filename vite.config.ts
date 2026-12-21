import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwind()],
  server: {
    watch: {
      ignored: ["**/data/**", "**/uploads/**", "**/server/**", "**/ai/**"],
    },
    proxy: {
      "/api": process.env.SHIKKHABRIDGE_API_PROXY || "http://127.0.0.1:3001",
    },
  },
});
