import { execFileSync } from "node:child_process";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import worker, { parse } from "./worker.mjs";
const request = (p, options = {}, env = {}) =>
  worker.fetch(new Request("https://localhost" + p, options), env);
test("private RSS and fixed inputs", async () => {
  assert.equal((await request("/feed?i=0")).status, 403);
  assert.equal(
    (
      await request(
        "/feed?i=99",
        { headers: { "X-Atom-Key": "test" } },
        { NEWS_KEY: "test" },
      )
    ).status,
    400,
  );
  assert.equal((await request("/probe", { method: "POST" })).status, 405);
  assert.equal((await request("/post?id=%22script")).status, 404);
});
test("attribution, text and safe publisher links", () => {
  const item = (url) =>
    "<item><title>Example &amp; test</title><pubDate>Wed, 30 Dec 2026 02:28:07 GMT</pubDate><description>&lt;img src=x&gt;Summary</description><link>" +
    url +
    "</link></item>";
  const items = parse(
    item("https://www.theguardian.com/a") +
      item("https://www.bbc.com.evil.invalid/a") +
      item("javascript:alert(1)"),
    1,
  );
  assert.equal(items.length, 1);
  assert.equal(items[0].summary, "Summary");
  assert.equal(items[0].title, "Example & test");
});
test("bounded network probe and restrictive headers", async () => {
  for (let n of [1, 524288, 99999999]) {
    let r = await request("/probe?n=" + n);
    assert.match(
      r.headers.get("content-security-policy"),
      /frame-ancestors 'none'/,
    );
    assert.equal((await r.arrayBuffer()).byteLength, n === 524288 ? n : 0);
  }
});
test("shipped launcher size and script policy", async () => {
  let code = execFileSync(process.execPath, ["pack.mjs"]);
  let packed = (
    await import("data:text/javascript;base64," + code.toString("base64"))
  ).default;
  let r = await packed.fetch(new Request("https://localhost/"), {});
  let html = await r.text();
  assert.match(r.headers.get("content-security-policy"), /script-src 'sha256-/);
  assert.ok(html.includes("<script>") && !html.includes("<script src"));
  let total = gzipSync(html).length;
  console.log(total + " gzip bytes");
  assert.ok(total < 20000);
});
test("all samples present", () => {
  for (let h of [360, 480, 720, 1080])
    for (let fps of [24, 30, 60])
      assert.equal(
        readFileSync("public/" + h + "-" + fps + ".mp4").toString(
          "ascii",
          4,
          8,
        ),
        "ftyp",
      );
});
import { item } from "./public/library.js";
test("normalise strict social links without share parameters", () => {
  assert.equal(
    item(
      "tiktok",
      "https://www.tiktok.com/@someone/video/6718335390845095173?token=test",
    ).path,
    "@someone/video/6718335390845095173",
  );
  assert.equal(
    item("instagram", "https://www.instagram.com/reel/Abcdefg-1/?igsh=secret")
      .player,
    "https://www.instagram.com/reel/Abcdefg-1/embed/",
  );
  assert.equal(
    item("reddit", "https://www.reddit.com/r/technology/comments/abcd/topic/")
      .label,
    "topic",
  );
  assert.equal(
    item("x", "https://x.com/who/status/123456?ref=abc").id,
    "123456",
  );
  for (let app of ["instagram", "x", "reddit", "tiktok"])
    for (let bad of [
      "https://instagram.com.evil.com/test",
      "<img>",
      "javascript:foo",
      "..",
      "https://a@x.com/a",
    ])
      assert.equal(item(app, bad), undefined);
});
test("isolate X widgets and reject injected IDs", async () => {
  assert.equal((await request("/post?id=%22alert")).status, 404);
  assert.match(
    (await request("/post?id=12345")).headers.get("content-security-policy"),
    /sandbox allow-scripts/,
  );
});
