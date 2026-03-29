import { build, context } from "esbuild";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const outdir = join(__dirname, "dist");
const watchMode = process.argv.includes("--watch");

const copyTargets = [
  "manifest.json",
  "managed-storage-schema.json",
  "newtab.html",
  "options.html",
  "assets",
  "styles",
  "images",
  "icons",
  "samples"
];

function cleanDist() {
  if (existsSync(outdir)) {
    rmSync(outdir, { recursive: true, force: true });
  }
  mkdirSync(outdir, { recursive: true });
}

function copyStaticAssets() {
  for (const target of copyTargets) {
    cpSync(join(__dirname, target), join(outdir, target), {
      recursive: true
    });
  }
}

async function runBuild() {
  cleanDist();
  copyStaticAssets();

  const buildOptions = {
    absWorkingDir: __dirname,
    entryPoints: {
      background: "src/background/index.ts",
      newtab: "src/newtab/main.ts",
      options: "src/options/main.ts"
    },
    outdir,
    bundle: true,
    format: "esm",
    target: ["chrome120", "edge120"],
    sourcemap: false,
    logLevel: "info",
    minify: false,
    treeShaking: true
  };

  if (watchMode) {
    const ctx = await context(buildOptions);
    await ctx.watch();
    console.log("Watching DeckDuck sources...");
    return ctx;
  }

  const buildResult = await build(buildOptions);
  console.log("DeckDuck build complete.");
  return buildResult;
}

runBuild().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
