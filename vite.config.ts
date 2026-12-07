import { defineConfig } from "vite";
import { getBuildVersion } from "./scripts/version.ts";

export default defineConfig({
  root: "src/client",
  define: {
    __APP_VERSION__: JSON.stringify(getBuildVersion()),
  },
  publicDir: "../../public",
  build: {
    outDir: "../../dist/client",
    emptyOutDir: true,
    target: "es2022",
  },
  server: {
    host: "0.0.0.0",
    port: 4321,
  },
});
