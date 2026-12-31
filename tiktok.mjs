// Optional one-time setup, run by the account owner:
//   node tiktok.mjs <user_data_tiktok.json> <wrangler folder>
// Reads the likes and favourites in TikTok's official data export and stores
// only their video numbers as a Worker secret, behind Atom's access code.
// Nothing else in the export is read out, kept or sent.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
// TikTok has changed the names of its sections before, so this looks for any
// list called likes or favourites that holds dated video links.
export function likes(data) {
  const found = new Map();
  const walk = (value, inside) => {
    if (Array.isArray(value)) {
      if (inside)
        for (const entry of value) {
          const all = Object.entries(entry || {}),
            link = all.find(([, v]) => /\/video\/\d{15,22}/.test(v));
          if (!link) continue;
          const id = /\/video\/(\d+)/.exec(link[1])[1],
            date = (all.find(([k]) => /date/i.test(k)) || [, ""])[1];
          if (!found.has(id) || found.get(id) < date) found.set(id, date);
        }
    } else if (value && typeof value === "object")
      for (const k in value)
        walk(
          value[k],
          inside || /^(like|favou?rite|item ?favou?rite)/i.test(k),
        );
  };
  walk(data, false);
  return [...found].sort((a, b) => (a[1] < b[1] ? 1 : -1)).map(([id]) => id);
}
// A Worker secret holds 5 kB, which is about 380 videos this way.
export const pack = (ids) =>
  ids
    .slice(0, 380)
    .map((id) => BigInt(id).toString(36).padStart(13, "0"))
    .join("");
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [, , file, folder] = process.argv;
  const stop = (why) => {
    console.log(why);
    process.exit(1);
  };
  if (!file) stop("Add the path to user_data_tiktok.json.");
  let data;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    stop("That is not a TikTok export in JSON format.");
  }
  const ids = likes(data);
  if (!ids.length) stop("No likes or favourites were found in this export.");
  console.log(
    ids.length +
      " found. The newest " +
      Math.min(380, ids.length) +
      " are used.",
  );
  if (!folder) stop("Works. Add the wrangler folder to save them.");
  const saved = spawnSync(
    "./node_modules/.bin/wrangler",
    ["secret", "put", "TIKTOK_LIKES"],
    { cwd: folder, input: pack(ids), stdio: ["pipe", "inherit", "inherit"] },
  );
  if (saved.status) stop("Cloudflare did not save them.");
  console.log("Done. Atom For You will now include them.");
}
