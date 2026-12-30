import fs from "node:fs";
import { buildSync, transformSync } from "esbuild";
import { createHash } from "node:crypto";
const js = buildSync({
  entryPoints: ["public/atom.js"],
  target: "chrome80",
  minify: true,
  bundle: true,
  write: false,
  format: "iife",
}).outputFiles[0].text;
const css = transformSync(fs.readFileSync("public/atom.css", "utf8"), {
  loader: "css",
  minify: true,
  target: "chrome80",
}).code;
const hash = createHash("sha256").update(js).digest("base64");
const html = fs
  .readFileSync("public/index.html", "utf8")
  .replace(/<link rel="stylesheet"[^>]*>/, () => "<style>" + css + "</style>")
  .replace(
    /<script src="[^"]+"><\/script>/,
    () => "<script>" + js + "</script>",
  )
  .replace(
    "/mark.svg",
    "data:image/svg+xml;base64," +
      fs.readFileSync("public/mark.svg").toString("base64"),
  );
if (!html.includes(js) || !html.includes(css)) throw Error("Missing shell");
const packed = fs
  .readFileSync("worker.mjs", "utf8")
  .replace(
    "script-src 'self'",
    "script-src 'sha256-" + hash + "'; img-src 'self' data:",
  )
  .replace(/\/\*PACK\*\/\s*\{\}/, () =>
    JSON.stringify({ "/index.html": html }),
  );
// Identifies page and headers together, so any change invalidates the copy.
const build = createHash("sha256").update(packed).digest("base64url");
if (!packed.includes('/*BUILD*/ ""')) throw Error("Missing build tag");
process.stdout.write(
  packed.replace('/*BUILD*/ ""', () => JSON.stringify(build.slice(0, 22))),
);
