// One-time setup, run by the account owner: node newsblur.mjs <wrangler folder>
// Signs in to NewsBlur through its documented API, reads each community once
// with Atom's own code, then stores the session as a Worker secret. The
// password is never shown, saved or sent anywhere but NewsBlur.
import { createInterface } from "node:readline/promises";
import { spawnSync } from "node:child_process";
import { Writable } from "node:stream";
import worker from "./worker.mjs";
const folder = process.argv[2],
  names = ["soccer", "apple", "psg", "movies", "TeslaAustralia"];
let quiet = false;
const rl = createInterface({
  input: process.stdin,
  output: new Writable({
    write(text, _, done) {
      if (!quiet) process.stdout.write(text);
      done();
    },
  }),
  terminal: true,
});
const username = (await rl.question("NewsBlur username: ")).trim();
process.stdout.write("NewsBlur password (hidden): ");
quiet = true;
const password = await rl.question("");
rl.close();
console.log();
const stop = (why) => {
  console.log(why);
  process.exit(1);
};
const answer = await fetch("https://www.newsblur.com/api/login", {
  method: "POST",
  headers: { "User-Agent": "AtomReader/2.0 (personal feed reader)" },
  body: new URLSearchParams({ username, password }),
  redirect: "manual",
}).catch(() => stop("Could not reach NewsBlur."));
const { code } = await answer.json().catch(() => ({}));
const session = answer.headers
  .getSetCookie()
  .map((c) => (/^newsblur_sessionid=([\w-]+)/.exec(c) || [])[1])
  .find(Boolean);
if (code !== 1 || !session)
  stop("NewsBlur did not accept that sign-in. Nothing was saved.");
let good = 0;
for (const r of names) {
  const reply = await worker.fetch(
    new Request("https://localhost/reddit?no=Open+RSS&r=" + r, {
      headers: { "X-Atom-Key": "setup" },
    }),
    { NEWS_KEY: "setup", NEWSBLUR_SESSION: session },
  );
  const { posts = [] } = await reply.json();
  if (posts.length) good++;
  console.log(
    "r/" +
      r +
      ": " +
      (posts.length
        ? posts.length + " posts, newest “" + posts[0].title + "”"
        : "no posts yet"),
  );
  await new Promise((done) => setTimeout(done, 1500));
}
if (!good) stop("No community answered, so nothing was saved.");
if (!folder) stop("Works. Add the wrangler folder to save the session.");
const saved = spawnSync(
  "./node_modules/.bin/wrangler",
  ["secret", "put", "NEWSBLUR_SESSION"],
  { cwd: folder, input: session, stdio: ["pipe", "inherit", "inherit"] },
);
if (saved.status) stop("Cloudflare did not save the session.");
console.log("Done. Atom can now read Reddit through NewsBlur.");
