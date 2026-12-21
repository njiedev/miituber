import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import process from "node:process";
import { defineConfig } from "vite";
import { creatorArchiveSha256 } from "./src/lib/creatorArchive";

const host = process.env.TAURI_DEV_HOST;
const archive = new URL("./src/assets/creator.zip", import.meta.url);

export default defineConfig({
  plugins: [{
    name: "verify-creator-assets",
    buildStart() {
      if (createHash("sha256").update(readFileSync(archive)).digest("hex") !== creatorArchiveSha256) {
        this.error("Creator assets do not match the release manifest.");
      }
    },
  }],
  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
});
