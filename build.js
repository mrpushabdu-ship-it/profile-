const fs = require("node:fs/promises");
const path = require("node:path");
const esbuild = require("esbuild");

const root = __dirname;
const frontend = path.join(root, "frontend");
const output = path.join(root, "dist");
const files = ["index.html", "admin.html", "styles.css", "script.js", "admin.js", "assets"];

async function build() {
  await fs.mkdir(output, { recursive: true });
  await fs.rm(path.join(output, "api-client.js"), { force: true });
  for (const file of files) {
    await fs.cp(path.join(frontend, file), path.join(output, file), { recursive: true });
  }
  await esbuild.build({
    entryPoints: [
      path.join(frontend, "script.js"),
      path.join(frontend, "admin.js")
    ],
    bundle: true,
    format: "esm",
    platform: "browser",
    target: ["es2020"],
    minify: true,
    define: {
      "process.env.API_ORIGIN": JSON.stringify(process.env.API_ORIGIN || "")
    },
    outdir: output
  });
  await esbuild.build({
    entryPoints: [path.join(frontend, "styles.css")],
    bundle: true,
    minify: true,
    outfile: path.join(output, "styles.css")
  });
  await esbuild.build({
    entryPoints: [path.join(frontend, "qr-client.js")],
    bundle: true,
    format: "iife",
    platform: "browser",
    target: ["es2020"],
    minify: true,
    outfile: path.join(output, "qr-client.js")
  });
  console.log("Static portfolio files copied to dist.");
}

build().catch((error) => {
  console.error("Could not build the portfolio:", error);
  process.exitCode = 1;
});
