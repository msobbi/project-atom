// Explicit, local maintainer command for Cloudflare Workers.
import fs from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
const {
  CF_ACCOUNT_ID: account,
  CF_API_TOKEN: token,
  NEWS_KEY: key,
} = process.env;
if (!account || !token || !key || key.length < 16)
  throw Error(
    "Supply CF_ACCOUNT_ID, CF_API_TOKEN and a private NEWS_KEY of 16 or more characters",
  );
const base =
    "https://api.cloudflare.com/client/v4/accounts/" +
    encodeURIComponent(account) +
    "/workers/",
  path =
    process.env.ATOM_PRODUCTION === "yes"
      ? "scripts/project-atom"
      : "scripts/atom-preview";
async function api(p, method, body, auth = token) {
  let headers = { Authorization: "Bearer " + auth };
  if (!(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  let res = await fetch(base + p, { method, headers, body });
  let json = await res.json();
  if (!res.ok || !json.success) throw Error(p + " failed with " + res.status);
  return json.result;
}
const manifest = {},
  data = {};
for (let f of fs.readdirSync("public").filter((n) => n.endsWith(".mp4"))) {
  let b = fs.readFileSync("public/" + f),
    hash = createHash("sha256").update(b).digest("hex").slice(0, 32);
  manifest["/" + f] = { hash, size: b.length };
  data[hash] = b.toString("base64");
}
let { jwt, buckets } = await api(path + "/assets-upload-session", "POST", {
  manifest,
});
for (let bucket of buckets) {
  let fd = new FormData();
  for (let h of bucket)
    fd.append(h, new Blob([data[h]], { type: "video/mp4" }), h);
  let result = await api("assets/upload?base64=true", "POST", fd, jwt);
  if (result?.jwt) jwt = result.jwt;
}
let fd = new FormData();
fd.append(
  "metadata",
  new Blob(
    [
      JSON.stringify({
        main_module: "worker.js",
        compatibility_date: "2025-09-01",
        bindings: [{ type: "secret_text", name: "NEWS_KEY", text: key }],
        assets: { jwt },
      }),
    ],
    { type: "application/json" },
  ),
);
fd.append(
  "worker.js",
  new Blob([execFileSync(process.execPath, ["pack.mjs"])], {
    type: "application/javascript+module",
  }),
  "worker.js",
);
await api(path, "PUT", fd);
await api(path + "/subdomain", "POST", {
  enabled: true,
  previews_enabled: false,
});
console.log("Published", path);
