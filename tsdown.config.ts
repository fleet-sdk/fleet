import { defineConfig } from "tsdown";

export default defineConfig({
  // paths are resolved from the package being built, not from this file's directory
  cwd: process.cwd(),
  entry: ["src/index.ts"],
  outDir: "./dist",
  sourcemap: true,
  clean: true,
  fixedExtension: false,
  dts: true,
  // `type-fest` is a dev dependency, so its types must be inlined
  deps: { dts: { alwaysBundle: ["type-fest"] } },
  format: ["esm", "cjs"]
});
