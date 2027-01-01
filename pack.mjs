import fs from "node:fs";
import { buildSync, transformSync } from "esbuild";
import { createHash } from "node:crypto";
const bundle = (file, format) =>
  buildSync({
    entryPoints: ["public/" + file],
    target: "chrome80",
    minify: true,
    bundle: true,
    write: false,
    format,
    external: ["/x.js", "/reddit.js", "/sports.js", "/foryou.js"],
  }).outputFiles[0].text;
const js = bundle("atom.js", "iife"),
  // Fetched when first opened, so the launcher stays small.
  x = bundle("x.js", "esm"),
  reddit = bundle("reddit.js", "esm"),
  sports = bundle("sports.js", "esm"),
  foryou = bundle("foryou.js", "esm");
const css = transformSync(
  fs.readFileSync("public/atom.css", "utf8") +
    fs.readFileSync("public/list.css", "utf8"),
  { loader: "css", minify: true, target: "chrome80" },
).code;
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
    "script-src 'sha256-" +
      hash +
      "' 'self'; img-src 'self' data: https://preview.redd.it https://external-preview.redd.it https://i.redd.it https://pbs.twimg.com",
  )
  .replace(/\/\*PACK\*\/\s*\{\}/, () =>
    JSON.stringify({
      "/index.html": html,
      "/x.js": x,
      "/reddit.js": reddit,
      "/sports.js": sports,
      "/foryou.js": foryou,
    }),
  );
// Identifies page and headers together, so any change invalidates the copy.
const build = createHash("sha256").update(packed).digest("base64url");
if (!packed.includes('/*BUILD*/ ""')) throw Error("Missing build tag");
process.stdout.write(
  packed.replace('/*BUILD*/ ""', () => JSON.stringify(build.slice(0, 22))),
);
