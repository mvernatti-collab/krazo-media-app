import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

// Two pages: the public home page at / and the crew app at /crew.
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        home: resolve(__dirname, "index.html"),
        crew: resolve(__dirname, "crew/index.html"),
        watch: resolve(__dirname, "watch/index.html"),
      },
    },
  },
});
