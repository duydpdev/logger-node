import path from "node:path";
import { defineConfig } from "vite";
import dts from "vite-plugin-dts";

export default defineConfig({
  plugins: [dts({ insertTypesEntry: true, tsconfigPath: "./tsconfig.json", rollupTypes: true })],
  build: {
    lib: {
      entry: path.resolve(__dirname, "./lib/index.ts"),
      formats: ["es", "cjs"],
      fileName: "index",
    },
    sourcemap: true,
    copyPublicDir: false,
    rollupOptions: {
      external: ["axios", "pino", "rxjs", "path", "node:path", "node:async_hooks", "node:crypto", "crypto"],
      output: { preserveModules: false },
    },
  },
});
