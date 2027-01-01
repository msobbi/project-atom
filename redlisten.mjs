// Run on your own computer: node redlisten.mjs <wrangler folder> [another]
// Checks that a free RedListen key returns today's top Reddit posts, then stores
// it as the Worker secret REDLISTEN_KEY in each folder's Worker. One hidden
// paste. The key is sent only to RedListen and Cloudflare. It is never shown,
// and never saved on this computer. One run uses 6 of the month's free requests.
import { createInterface } from "node:readline/promises";
import { spawnSync } from "node:child_process";
import { Writable } from "node:stream";
import { pathToFileURL } from "node:url";
import { listed } from "./worker.mjs";
const communities = ["soccer", "apple", "psg", "movies", "TeslaAustralia"];
const age = (ms) => {
  const hours = Math.max(0, Math.round(ms / 36e5));
  return hours + " hour" + (hours === 1 ? "" : "s") + " old";
};
export async function check(
  key,
  { now = Date.now(), pause = 1000, fetch = globalThis.fetch, say } = {},
) {
  const lines = [],
    seen = { ok: false, lines },
    tell = (line) => {
      line = line.replaceAll(key, "HIDDEN");
      lines.push(line);
      if (say) say(line);
    },
    end = (line) => (tell(line), seen),
    ask = (path) =>
      fetch("https://api.redlisten.com/" + path, {
        headers: {
          Authorization: "Bearer " + key,
          "User-Agent": "AtomReader/2.0 (personal feed reader)",
        },
        redirect: "manual",
        signal: AbortSignal.timeout(20000),
      }).catch(() => new Response("{}", { status: 504 }));
  if (!/^rl_live_[\w-]{8,}$/.test(key))
    return end("That is not a RedListen key. It starts with rl_live_.");
  let r = await ask("v1/me");
  if (r.status !== 200)
    return end("RedListen did not accept that key (" + r.status + ").");
  const { plan, limits, usage } = await r.json();
  if (plan !== "free")
    return end("That key is on a paid plan, so Atom will not use it.");
  tell(
    "Key accepted. " +
      (limits.monthly_quota - usage.requests) +
      " of " +
      limits.monthly_quota.toLocaleString("en-AU") +
      " free requests left this month.",
  );
  let fresh = 0;
  for (const name of communities) {
    await new Promise((done) => setTimeout(done, pause));
    r = await ask("r/" + name + "/top?t=day&limit=25");
    const posts =
      r.status === 200
        ? listed(await r.json().catch(() => ({ data: {} })))
        : [];
    if (!posts.length) {
      tell("r/" + name + ": no posts today (" + r.status + ").");
      continue;
    }
    if (now - posts[0].date < 2 * 864e5) fresh++;
    tell(
      "r/" +
        name +
        ": " +
        posts.length +
        " posts. Top, " +
        age(now - posts[0].date) +
        ": “" +
        posts[0].title.slice(0, 80) +
        "”",
    );
  }
  seen.ok = fresh > 0;
  tell(
    seen.ok
      ? "Working: today's posts from " + fresh + " communities."
      : "No posts from today came back. Nothing was stored.",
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
  console.log("Paste your RedListen key, then press Return. It stays hidden.");
  const key = (await rl.question("")).trim();
  rl.close();
  if (!(await check(key, { say: console.log })).ok) process.exit(1);
  let failed = 0;
  for (const folder of process.argv.slice(2)) {
    const { status } = spawnSync(
      "./node_modules/.bin/wrangler",
      ["secret", "put", "REDLISTEN_KEY"],
      { cwd: folder, input: key, stdio: ["pipe", "ignore", "inherit"] },
    );
    if (status !== 0) failed = 1;
    console.log(
      (status === 0 ? "Stored in " : "Cloudflare did not store it in ") +
        folder.split("/").pop() +
        ".",
    );
  }
  process.exit(failed);
}
