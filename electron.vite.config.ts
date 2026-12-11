import { defineConfig, externalizeDepsPlugin } from "electron-vite";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        input: {
          index: "src/main/index.ts"
        }
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        input: {
          index: "src/preload/index.ts"
        }
      }
    }
  },
  renderer: {
    build: {
      rollupOptions: {
        // Hauptoberfläche und schwebendes Timerfenster werden getrennt gebaut.
        input: {
          index: resolve(__dirname, "src/renderer/index.html"),
          floating: resolve(__dirname, "src/renderer/floating.html"),
        },
      },
    },
    resolve: {
      alias: {
        "@": "/src/renderer/src"
      }
    },
    plugins: [react()]
  }
});
