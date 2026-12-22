import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts"],
  outDir: "./dist",
  sourcemap: true,
  clean: true,
  fixedExtension: false,
  dts: { resolve: ["type-fest"] },
  format: ["esm", "cjs"]
});
