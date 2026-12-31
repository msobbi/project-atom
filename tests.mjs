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
test("shipped page size and script policy", async () => {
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
  // Loaded only when Reddit is opened, and held to its own limit.
  r = await packed.fetch(new Request("https://localhost/reddit.js"), {});
  assert.match(r.headers.get("content-type"), /^text\/javascript/);
  total = gzipSync(await r.text()).length;
  console.log(total + " gzip bytes for Reddit");
  assert.ok(total < 4000);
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
test("accept the link forms each service actually shares", () => {
  const forms = [
    [
      "instagram",
      "https://www.instagram.com/someone/reel/Abcdefg-1/?igsh=x",
      "reel/Abcdefg-1/",
    ],
    [
      "instagram",
      "https://www.instagram.com/someone/p/Abcdefg-1/",
      "p/Abcdefg-1/",
    ],
    [
      "instagram",
      "https://www.instagram.com/reels/Abcdefg-1/",
      "reel/Abcdefg-1/",
    ],
    ["x", "https://x.com/who/status/123456/photo/1", "who/status/123456"],
    [
      "x",
      "https://mobile.twitter.com/who/status/123456?s=20",
      "who/status/123456",
    ],
    ["x", "x.com/who/status/123456", "who/status/123456"],
    [
      "tiktok",
      "https://www.tiktok.com/@a.b/photo/6718335390845095173",
      "@a.b/photo/6718335390845095173",
    ],
    ["tiktok", "www.tiktok.com/@a.b", "@a.b"],
    ["reddit", "https://new.reddit.com/r/technology/", "r/technology/"],
    ["reddit", "reddit.com/r/technology", "r/technology/"],
    [
      "reddit",
      "https://www.reddit.com/r/technology/comments/abcd/topic/xyz123/",
      "r/technology/comments/abcd/topic/xyz123/",
    ],
    [
      "reddit",
      "https://www.reddit.com/r/technology/comments/abcd/caf%C3%A9/",
      "r/technology/comments/abcd/",
    ],
    // An unusable title is dropped, never carried into the saved link.
    [
      "reddit",
      "https://www.reddit.com/r/technology/comments/abcd/<img>/",
      "r/technology/comments/abcd/",
    ],
    ["reddit", "u/some-one", "user/some-one/"],
    ["reddit", "https://www.reddit.com/user/some-one/", "user/some-one/"],
  ];
  for (const [app, raw, path] of forms) {
    const found = item(app, raw);
    assert.equal(found?.path, path, raw);
    // Saved entries are stored as full URLs and parsed again on every visit.
    const base = "https://" + (app === "x" ? "" : "www.") + app + ".com/";
    assert.deepEqual(item(app, base + found.path), found, "round trip " + raw);
  }
  for (const [app, bad] of [
    ["x", "x.com.evil.com/who/status/123456"],
    ["x", "https://evil.com/x.com/who/status/123456"],
    ["instagram", "https://www.instagram.com/a/b/reel/Abcdefg-1/"],
    ["tiktok", "https://vm.tiktok.com/ZMabcdefg/"],
  ])
    assert.equal(item(app, bad), undefined, bad);
});
const pack = async () =>
  (
    await import(
      "data:text/javascript;base64," +
        execFileSync(process.execPath, ["pack.mjs"]).toString("base64")
    )
  ).default;
test("X posts use an isolated frame that cannot share Atom's origin", async () => {
  const post = item("x", "https://x.com/who/status/123456");
  assert.equal(new URL(post.player).origin, "https://platform.twitter.com");
  const r = await (await pack()).fetch(new Request("https://localhost/"), {});
  assert.match(
    r.headers.get("content-security-policy"),
    /frame-src [^;]*https:\/\/platform\.twitter\.com/,
  );
  assert.doesNotMatch(
    (await request("/post?id=1")).headers.get("content-security-policy"),
    /allow-same-origin/,
  );
});
test("an unchanged page revalidates without sending the page again", async () => {
  const worker = await pack();
  const get = (tag) =>
    worker.fetch(
      new Request("https://localhost/", {
        headers: tag ? { "If-None-Match": tag } : {},
      }),
      {},
    );
  const first = await get();
  const tag = first.headers.get("etag");
  assert.match(tag, /^"[\w-]{16,}"$/);
  // Cloudflare weakens the tag when it compresses the response.
  for (const sent of [tag, "W/" + tag]) {
    const again = await get(sent);
    assert.equal(again.status, 304);
    assert.equal((await again.arrayBuffer()).byteLength, 0);
    assert.equal(
      again.headers.get("content-security-policy"),
      first.headers.get("content-security-policy"),
    );
  }
  assert.equal((await get('"stale-build-000000"')).status, 200);
});
test("city and technology feeds carry the right source and safe links", () => {
  const item = (url, title = "T") =>
    "<item><title>" +
    title +
    "</title><pubDate>Wed, 30 Dec 2026 02:28:07 GMT</pubDate><link>" +
    url +
    "</link></item>";
  for (const [i, url, source] of [
    [13, "https://www.abc.net.au/news/a", "ABC News"],
    [15, "https://www.abc.net.au/news/a", "ABC News"],
    [16, "https://www.theage.com.au/a", "The Age"],
    [18, "https://www.smh.com.au/a", "The Sydney Morning Herald"],
    [19, "https://arstechnica.com/a", "Ars Technica"],
    [22, "https://www.wired.com/story/a", "WIRED"],
    [24, "https://www.bbc.co.uk/sport/a", "BBC Sport"],
    [25, "https://psgtalk.com/a", "PSG Talk"],
    [26, "https://www.macrumors.com/a", "MacRumors"],
    [27, "https://www.slashfilm.com/a", "SlashFilm"],
    [28, "https://variety.com/a", "Variety"],
    [29, "https://thedriven.io/a", "The Driven"],
    [30, "https://www.teslarati.com/a", "Teslarati"],
  ]) {
    assert.equal(parse(item(url), i)[0].source, source);
    assert.equal(
      parse(item(url.replace(/\.(com|net|co|io)\b/, ".$1.evil")), i).length,
      0,
    );
  }
  assert.equal(
    parse(item("https://arstechnica.com/a", "We don&#039;t &#60;b&#62;"), 19)[0]
      .title,
    "We don't",
  );
  assert.equal(
    parse(item("https://arstechnica.com/a").repeat(100), 19).length,
    16,
  );
});
test("grouped feeds stay private, bounded and isolate one failure", async (t) => {
  const key = { headers: { "X-Atom-Key": "test" } },
    env = { NEWS_KEY: "test" };
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    calls++;
    if (url.includes("apple")) throw Error("down");
    return new Response(
      "<item><title>T</title><pubDate>Wed, 30 Dec 2026 02:28:07 GMT</pubDate><link>https://www.theguardian.com/a</link></item>",
    );
  });
  assert.equal((await request("/feeds?i=0")).status, 403);
  for (const bad of [
    "",
    "99",
    "0,0",
    "0,1,2,3,4",
    "a",
    "0,",
    "-1",
    "1.5",
    "1e0",
  ])
    assert.equal((await request("/feeds?i=" + bad, key, env)).status, 400, bad);
  assert.equal(calls, 0);
  const body = await (await request("/feeds?i=0,1,2", key, env)).json();
  assert.equal(calls, 3);
  assert.equal(body[0].length, 1);
  assert.equal(body[1], null);
  assert.equal(body[2][0].title, "T");
});
// The shape OpenRSS returned on 31 December 2026, with invented posts.
const entry = (n, body, path = "comments/abc" + n + "/a_post_" + n + "/") =>
  "<entry><updated>2026-12-30T0" +
  n +
  ":00:00.000Z</updated><id>x</id><title><![CDATA[Post " +
  n +
  " &amp; <b>more</b>]]></title><published>2026-12-30T0" +
  n +
  ':00:00.000Z</published><author><name>/u/someone</name><uri>x</uri></author><link href="https://www.reddit.com/r/soccer/' +
  path +
  '" rel="alternate"></link><content type="html">' +
  body.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") +
  '&lt;p&gt;- (/u/someone) &lt;a href="https://www.reddit.com/x"&gt;December 30, 2026&lt;/a&gt;&lt;/p&gt;</content></entry>';
const atomFeed = (...entries) =>
  '<feed xmlns="http://www.w3.org/2005/Atom"><title>t</title><updated>2026-12-30T09:00:00Z</updated>' +
  entries.join("") +
  "</feed>";
const secret = [{ headers: { "X-Atom-Key": "test" } }, { NEWS_KEY: "test" }];
test("Reddit posts keep their text, photo and article link, and nothing unsafe", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(
        atomFeed(
          entry(
            1,
            "<p>\n      First &amp; line\n    </p><p>Second</p><script>x</script>",
          ),
          entry(
            2,
            '<p><a href="https://www.reddit.com/r/x"><img src="https://preview.redd.it/a.jpeg?width=640&amp;s=1"></a></p>',
          ),
          entry(
            3,
            '<p><a href="https://example.com/story?a=1&amp;b=2">https://example.com/story?a=1&amp;b=2</a></p>',
          ),
          entry(
            4,
            '<img src="https://evil.invalid/a.png"><a href="javascript:alert(1)">javascript:alert(1)</a>',
          ),
          entry(5, "<p>x</p>", "wiki/index/"),
        ),
        { headers: { "cache-control": "public,max-age=9000", age: "1000" } },
      ),
  );
  const body = await (
    await request("/reddit?r=soccer&sort=hot", ...secret)
  ).json();
  assert.equal(body.wait, 8000);
  assert.equal(body.posts.length, 4);
  const [text, photo, article, unsafe] = body.posts;
  assert.deepEqual(text, {
    id: "abc1",
    slug: "a_post_1",
    r: "soccer",
    title: "Post 1 & more",
    by: "u/someone",
    date: Date.parse("2026-12-30T01:00:00Z"),
    text: "First & line\nSecond",
  });
  assert.equal(photo.image, "https://preview.redd.it/a.jpeg?width=640&s=1");
  assert.equal(photo.text, "");
  assert.equal(article.out, "https://example.com/story?a=1&b=2");
  assert.equal(article.text, "");
  assert.equal(unsafe.image, undefined);
  assert.equal(unsafe.out, undefined);
});
test("Reddit is private, and only fixed OpenRSS addresses can be asked for", async (t) => {
  const asked = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    asked.push(url);
    assert.match(
      options.headers["User-Agent"],
      /^AtomReader\/\S+ \(personal feed reader\)$/,
    );
    assert.match(options.headers.Accept, /application\/atom\+xml/);
    return new Response(atomFeed(entry(1, "<p>x</p>")));
  });
  assert.equal((await request("/reddit?r=soccer")).status, 403);
  for (const bad of [
    "",
    "?r=../x",
    "?r=a",
    "?r=soccer&sort=best",
    "?r=soccer&id=../../x&slug=a",
    "?r=soccer&id=abc1",
    "?r=soccer&id=abc1&slug=a/b",
    "?r=soccer&id=abc1&slug=%25zz",
  ])
    assert.equal((await request("/reddit" + bad, ...secret)).status, 400, bad);
  assert.equal(asked.length, 0);
  for (const q of [
    "?r=soccer",
    "?r=soccer&sort=new",
    "?r=soccer&sort=top",
    "?r=soccer&id=abc1&slug=le%25C3%25A3o_x",
  ])
    assert.equal((await request("/reddit" + q, ...secret)).status, 200, q);
  const base = "https://openrss.org/feed/www.reddit.com/r/soccer/";
  assert.deepEqual(asked, [
    base + "hot/",
    base + "new/",
    base + "top/?t=day",
    base + "comments/abc1/le%C3%A3o_x/",
  ]);
});
test("Reddit comments are read from a thread", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(
        atomFeed(
          entry(1, "<div><p>Agreed</p></div>", "comments/abc1/comment/zz1/"),
          entry(2, "<p>The post itself</p>", "comments/abc1/a_post/"),
        ),
      ),
  );
  const body = await (
    await request("/reddit?r=soccer&id=abc1&slug=a_post", ...secret)
  ).json();
  assert.deepEqual(body.comments, [
    {
      by: "u/someone",
      date: Date.parse("2026-12-30T01:00:00Z"),
      text: "Agreed",
    },
  ]);
});
test("Reddit follows a corrected address, and only on OpenRSS", async (t) => {
  let to = "https://openrss.org/feed/www.reddit.com/r/TeslaAustralia/hot/";
  const asked = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    asked.push(url);
    return asked.length % 2
      ? new Response(null, { status: 301, headers: { Location: to } })
      : new Response(atomFeed(entry(1, "<p>x</p>")));
  });
  const ask = () => request("/reddit?r=teslaaustralia", ...secret);
  assert.equal((await ask()).status, 200);
  assert.equal(asked[1], to);
  asked.length = 0;
  to = "https://evil.invalid/feed/www.reddit.com/r/x/hot/";
  assert.equal((await ask()).status, 502);
  assert.equal(asked.length, 1);
});
test("Reddit passes on a feed being prepared and a request to slow down", async (t) => {
  let reply;
  t.mock.method(globalThis, "fetch", async () => reply);
  const ask = () => request("/reddit?r=soccer", ...secret);
  reply = new Response(
    "<feed><meta><generating>true</generating></meta></feed>",
    { headers: { "cache-control": "public,max-age=4" } },
  );
  assert.deepEqual(await (await ask()).json(), {
    posts: [],
    wait: 4,
    preparing: true,
  });
  reply = new Response("", { status: 429, headers: { "Retry-After": "300" } });
  let r = await ask();
  assert.equal(r.status, 429);
  assert.deepEqual(await r.json(), { wait: 300 });
  reply = new Response("", { status: 404 });
  assert.equal((await ask()).status, 404);
});
