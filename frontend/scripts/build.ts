/**
 * Bundles the extension into dist/, which is the folder you load in Chrome.
 *
 *   npm run build
 *   npm run watch
 *   API_BASE_URL=https://x.vercel.app npm run build   # bake in the backend URL
 */
import { cpSync, rmSync } from "node:fs";
import { join } from "node:path";
import * as esbuild from "esbuild";

const root = join(__dirname, "..");
const dist = join(root, "dist");

const copyPublic: esbuild.Plugin = {
  name: "copy-public",
  setup(build) {
    // In watch mode, static files are re-copied whenever the TypeScript rebuilds.
    build.onEnd(() => cpSync(join(root, "public"), dist, { recursive: true }));
  },
};

async function main() {
  rmSync(dist, { recursive: true, force: true });

  const options: esbuild.BuildOptions = {
    entryPoints: [join(root, "src/newtab.ts"), join(root, "src/theme-init.ts")],
    outdir: dist,
    bundle: true,
    format: "iife",
    target: "chrome110",
    logLevel: "info",
    define: { __API_BASE_URL__: JSON.stringify(process.env.API_BASE_URL ?? "") },
    plugins: [copyPublic],
  };

  if (process.argv.includes("--watch")) {
    await (await esbuild.context(options)).watch();
  } else {
    await esbuild.build(options);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
