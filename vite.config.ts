import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import process from "node:process";
import { defineConfig } from "vite";
import { creatorArchiveSha256 } from "./src/lib/creatorArchive";

const host = process.env.TAURI_DEV_HOST;
const archive = process.env.MIITUBER_CREATOR_ARCHIVE;
if (archive && process.env.CI) {
  throw new Error("Private Creator assets cannot be bundled in CI.");
}
const archiveName = "assets/creator-assets.zip";

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  define: { __CREATOR_ARCHIVE_URL__: archive && command === "build" ? JSON.stringify("/" + archiveName) : "null" },
  plugins: archive ? [{
    name: "private-creator-archive",
    apply: "build",
    buildStart() {
      const source = readFileSync(archive);
      if (createHash("sha256").update(source).digest("hex") !== creatorArchiveSha256) {
        this.error("Unexpected Creator archive. Build cancelled before bundling.");
      }
      this.emitFile({ type: "asset", fileName: archiveName, source });
    },
  }] : [],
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
}));
