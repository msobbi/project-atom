// Run on your own computer: node weir.mjs <wrangler folder> [sample file]
// Checks that a free Weir key returns recent X posts, then stores it as the
// Worker secret WEIR_KEY. One hidden paste. The key is sent only to Weir and
// Cloudflare. It is never shown, and never saved on this computer.
// One run costs at most 42 of the month's free credits.
import { createInterface } from "node:readline/promises";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { Writable } from "node:stream";
import { pathToFileURL } from "node:url";
const api = "https://api.weirapp.io/v1/",
  // Weir searches at most 10 accounts at once.
  groups = [
    ["PSG_English", "PSG_inside", "FabrizioRomano", "David_Ornstein"].concat([
      "markgurman",
      "Tesla",
      "TeslaNewswire",
      "RockstarGames",
    ]),
    ["9to5mac", "MKBHD", "DiscussingFilm"].concat(["abcnews", "BBCBreaking"]),
  ];
const age = (ms) => {
  const hours = Math.max(0, Math.round(ms / 36e5)),
    [n, unit] = hours < 48 ? [hours, "hour"] : [Math.round(hours / 24), "day"];
  return n + " " + unit + (n === 1 ? "" : "s") + " old";
};
export async function check(
  key,
  { now = Date.now(), pause = 1500, fetch = globalThis.fetch, say } = {},
) {
  const lines = [],
    posts = [],
    seen = { ok: false, lines, posts, busy: 0 },
    tell = (line) => {
      line = line.replaceAll(key, "HIDDEN");
      lines.push(line);
      if (say) say(line);
    },
    ask = (path, body) =>
      fetch(api + path, {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + key,
          "User-Agent": "AtomReader/2.0 (personal feed reader)",
          ...(body && { "Content-Type": "application/json" }),
        },
        ...(body && { body: JSON.stringify(body) }),
        redirect: "manual",
        signal: AbortSignal.timeout(20000),
      }).catch(() => new Response("{}", { status: 504 })),
    end = (line) => (tell(line), seen);
  // Test keys answer with samples, not with real posts.
  if (/^weir_test_/.test(key))
    return end("That is a test key. Make a live one, which starts weir_live_.");
  if (!/^weir_live_[\w-]{8,}$/.test(key))
    return end("That is not a Weir key. It starts with weir_live_.");
  let r = await ask("usage");
  if (r.status !== 200)
    return end("Weir did not accept that key (" + r.status + ").");
  const { freeGrant, available } = (await r.json()).data;
  if (!freeGrant) return end("That account has no free monthly credits.");
  tell(
    "Key accepted. Free this month: " +
      freeGrant.granted +
      " credits, " +
      freeGrant.remaining +
      " left.",
  );
  if (available < 42) return end("Too few credits are left for a check.");
  for (const fromUsers of groups) {
    for (let turn = 0; turn < 4; turn++) {
      if (posts.length || turn) await new Promise((d) => setTimeout(d, pause));
      r = await ask("x/search", {
        fromUsers,
        onlyOriginal: true,
        sort: "latest",
        limit: 20,
      });
      if (![429, 503, 504].includes(r.status)) break;
      seen.busy++;
      const wait = Math.min(15, +r.headers.get("Retry-After") || 0);
      if (turn < 3) {
        tell("Weir is busy. Trying again…");
        await new Promise((d) => setTimeout(d, wait * 1000));
      }
    }
    if (r.status !== 200)
      return end("Weir gave no posts (" + r.status + "). Nothing was stored.");
    posts.push(...(await r.json()).data);
  }
  const newest = {};
  for (const p of posts) {
    const at = Date.parse(p.createdAt),
      name = p.author.username;
    if (!newest[name] || at > newest[name].at)
      newest[name] = { at, text: p.text };
  }
  for (const [name, { at, text }] of Object.entries(newest))
    tell(
      "@" +
        name +
        ": newest " +
        age(now - at) +
        ". “" +
        text.replace(/\s+/g, " ").slice(0, 80) +
        "”",
    );
  seen.ok = Object.values(newest).some(({ at }) => now - at < 2 * 864e5);
  tell(
    seen.ok
      ? "Working: recent posts from " +
          Object.keys(newest).length +
          " accounts."
      : "No recent posts came back. Nothing was stored.",
  );
  return seen;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  // Nothing that is typed or pasted here is ever shown.
  const rl = createInterface({
    input: process.stdin,
    output: new Writable({ write: (text, _, done) => done() }),
    terminal: true,
  });
  rl.on("SIGINT", () => process.exit(1));
  console.log("Paste your Weir key, then press Return. It stays hidden.");
  const key = (await rl.question("")).trim();
  rl.close();
  const { ok, posts, busy } = await check(key, { say: console.log }),
    [, , folder, sample] = process.argv;
  if (!ok) process.exit(1);
  if (sample) writeFileSync(sample, JSON.stringify({ busy, posts }));
  if (!folder) process.exit();
  console.log("Storing it on your Atom preview…");
  const saved = spawnSync(
    "./node_modules/.bin/wrangler",
    ["secret", "put", "WEIR_KEY"],
    { cwd: folder, input: key, stdio: ["pipe", "ignore", "inherit"] },
  );
  console.log(
    saved.status === 0
      ? "Done. The key is stored on your Atom preview."
      : "Cloudflare did not store the key.",
  );
  process.exit(saved.status || 0);
}
