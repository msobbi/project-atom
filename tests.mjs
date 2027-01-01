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
  r = await packed.fetch(new Request("https://localhost/x.js"), {});
  total = gzipSync(await r.text()).length;
  console.log(total + " gzip bytes for X");
  assert.ok(total < 6000);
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
    item("reddit", "https://www.reddit.com/r/technology/comments/abcd/topic/")
      .label,
    "topic",
  );
  assert.equal(
    item("x", "https://x.com/who/status/123456?ref=abc").id,
    "123456",
  );
  for (let app of ["x", "reddit", "tiktok"])
    for (let bad of [
      "https://tiktok.com.evil.com/test",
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
    by: "Open RSS",
    holds: {},
  });
  reply = new Response("", { status: 429, headers: { "Retry-After": "300" } });
  let r = await ask();
  assert.equal(r.status, 429);
  assert.deepEqual(await r.json(), { wait: 300, holds: { "Open RSS": 300 } });
  reply = new Response("", { status: 404 });
  assert.equal((await ask()).status, 404);
});
// NewsBlur's answers, in the shape its open source server builds them.
const signed = {
  NEWS_KEY: "test",
  NEWSBLUR_SESSION: "abc123session",
};
const story = (n, body, path = "abc" + n + "/a_post_" + n + "/") => ({
  story_title: "Post " + n + " & more",
  story_authors: "someone",
  story_timestamp: String(1798671600 + n * 60),
  story_permalink: "https://www.reddit.com/r/psg/comments/" + path,
  story_content:
    body +
    '<p>Posted by <a href="https://www.reddit.com/user/someone">u/someone</a> &middot; <a href="https://www.reddit.com/r/psg/">[comments]</a></p>',
});
const followed = {
  authenticated: true,
  feeds: {
    7: { id: 7, feed_address: "https://www.reddit.com/r/psgfans/.rss" },
    42: { id: 42, feed_address: "https://www.reddit.com/r/psg/.rss" },
  },
};
function blur(t, answers) {
  const asked = [];
  t.mock.method(globalThis, "fetch", async (url, o = {}) => {
    const u = new URL(url);
    asked.push(
      (o.method || "GET") +
        " " +
        (u.host === "www.newsblur.com" ? u.pathname : u.host) +
        (o.body ? " " + o.body : ""),
    );
    if (u.host === "www.newsblur.com") {
      assert.equal(o.headers.Cookie, "newsblur_sessionid=abc123session");
      assert.equal(o.redirect, "manual", "the session must not be forwarded");
    } else assert.ok(!o.headers.Cookie, "the session left NewsBlur");
    const hit = Object.keys(answers).find((k) =>
      (u.host + u.pathname).includes(k),
    );
    const a = answers[hit];
    if (a === undefined) return new Response("", { status: 500 });
    const value = typeof a === "function" ? a(o) : a;
    return value instanceof Response ? value : Response.json(value);
  });
  return asked;
}
const ask = async (query) => {
  const r = await request("/reddit?" + query, secret[0], signed);
  return [r.status, await r.json()];
};
test("NewsBlur is asked first, with text, photo and article link", async (t) => {
  const asked = blur(t, {
    "/reader/feeds": followed,
    "/reader/feed/42": {
      authenticated: true,
      stories: [
        story(
          2,
          '<p>Hello <b>there</b></p><script>bad()</script><p><img src="https://i.redd.it/a.jpeg" /></p>',
        ),
        story(
          1,
          '<p><a href="https://example.com/story">https://example.com/story</a></p>',
        ),
        // Another community's post in this feed is not trusted.
        {
          ...story(3, ""),
          story_permalink: "https://www.reddit.com/r/other/comments/a/b/",
        },
        { ...story(4, ""), story_permalink: "https://evil.com/r/psg" },
      ],
    },
  });
  const [status, body] = await ask("r=PSG&sort=hot");
  assert.equal(status, 200);
  assert.deepEqual(asked, ["GET /reader/feeds", "GET /reader/feed/42"]);
  assert.deepEqual(body.posts, [
    {
      id: "abc2",
      slug: "a_post_2",
      r: "psg",
      title: "Post 2 & more",
      by: "u/someone",
      date: 1798671720000,
      text: "Hello there",
      image: "https://i.redd.it/a.jpeg",
    },
    {
      id: "abc1",
      slug: "a_post_1",
      r: "psg",
      title: "Post 1 & more",
      by: "u/someone",
      date: 1798671660000,
      text: "",
      out: "https://example.com/story",
    },
  ]);
  assert.equal(body.by, "NewsBlur");
  assert.equal(body.feed, 42);
  assert.ok(body.wait >= 1800, "asked too often");
});
test("a known NewsBlur feed takes one request, a new community is followed once", async (t) => {
  let asked = blur(t, {
    "/reader/feed/42": { authenticated: true, stories: [story(1, "")] },
  });
  assert.equal((await ask("r=psg&feed=42"))[0], 200);
  assert.deepEqual(asked, ["GET /reader/feed/42"]);
  t.mock.restoreAll();
  asked = blur(t, {
    "/reader/feeds": { authenticated: true, feeds: {} },
    "/reader/add_url": { authenticated: true, code: 1, feed: { id: 9 } },
    "/reader/feed/9": { authenticated: true, stories: [story(1, "")] },
  });
  assert.equal((await ask("r=psg"))[1].feed, 9);
  assert.deepEqual(asked, [
    "GET /reader/feeds",
    "POST /reader/add_url url=https%3A%2F%2Fwww.reddit.com%2Fr%2Fpsg",
    "GET /reader/feed/9",
  ]);
});
test("Open RSS is asked only when NewsBlur fails, and not during its wait", async (t) => {
  const xml = () =>
    new Response(atomFeed(entry(1, "")), {
      headers: { "Cache-Control": "public,max-age=9000" },
    });
  for (const broken of [
    { "/reader/": new Response("", { status: 502 }) },
    { "/reader/": { authenticated: false } },
    { "/reader/": new Response("<html>", { status: 200 }) },
    { "/reader/": { authenticated: true, stories: [], feeds: followed.feeds } },
  ]) {
    const asked = blur(t, { ...broken, "openrss.org": xml });
    const [status, body] = await ask("r=psg&feed=42");
    assert.equal(status, 200, JSON.stringify(broken));
    assert.equal(body.by, "Open RSS");
    assert.equal(body.posts.length, 1);
    assert.equal(asked.filter((a) => a.includes("openrss")).length, 1);
    t.mock.restoreAll();
  }
  let asked = blur(t, {
    "/reader/": { authenticated: false },
    "openrss.org": new Response("", {
      status: 503,
      headers: { "Retry-After": "3600" },
    }),
  });
  let [status, body] = await ask("r=psg&feed=42");
  assert.equal(status, 429);
  assert.equal(body.holds["Open RSS"], 3600);
  assert.equal(body.signedOut, true);
  t.mock.restoreAll();
  asked = blur(t, { "/reader/": { authenticated: false }, "openrss.org": xml });
  [status, body] = await ask("r=psg&feed=42&no=Open+RSS");
  assert.ok(!asked.some((a) => a.includes("openrss")), "asked during a wait");
  assert.equal(status, 502);
});
test("a NewsBlur stumble is retried before Open RSS's long wait ends", async (t) => {
  blur(t, {
    "/reader/": new Response("", { status: 502 }),
    "openrss.org": new Response("", {
      status: 503,
      headers: { "Retry-After": "3600" },
    }),
  });
  const [status, body] = await ask("r=psg&feed=42");
  assert.equal(status, 429);
  assert.equal(body.wait, 900);
  assert.equal(body.holds["Open RSS"], 3600);
});
test("without a NewsBlur session only Open RSS is used", async (t) => {
  const asked = blur(t, {
    "openrss.org": new Response(atomFeed(entry(1, ""))),
  });
  const r = await request("/reddit?r=psg", ...secret);
  assert.equal((await r.json()).by, "Open RSS");
  assert.deepEqual(asked, ["GET openrss.org"]);
});
test("NewsBlur comments are read, then the thread is unfollowed", async (t) => {
  const address = "https://www.reddit.com/r/psg/comments/abc1/a_post_1/";
  const reply = (n, text) => ({
    ...story(n, ""),
    story_permalink: address + "c" + n + "/",
    story_content:
      "<p>" + text + '</p><p><a href="' + address + '">[context]</a></p>',
  });
  const asked = blur(t, {
    "/reader/add_url": {
      authenticated: true,
      code: 1,
      feed: { id: 77, feed_address: address },
    },
    "/reader/feed/77": {
      authenticated: true,
      stories: [reply(2, "Second"), reply(3, "Third"), story(1, "The post")],
    },
    "/reader/delete_feed": { authenticated: true, code: 1 },
  });
  const [status, body] = await ask("r=psg&id=abc1&slug=a_post_1");
  assert.equal(status, 200);
  assert.deepEqual(
    body.comments.map((c) => c.text),
    ["Second", "Third"],
  );
  assert.deepEqual(asked, [
    "POST /reader/add_url url=" + encodeURIComponent(address),
    "GET /reader/feed/77",
    "POST /reader/delete_feed feed_id=77",
  ]);
  t.mock.restoreAll();
  // Only the thread that was just opened may be unfollowed.
  const other = blur(t, {
    "/reader/add_url": {
      authenticated: true,
      code: 1,
      feed: { id: 42, feed_address: "https://www.reddit.com/r/psg/.rss" },
    },
    "openrss.org": new Response(atomFeed()),
  });
  await ask("r=psg&id=abc1&slug=a_post_1");
  assert.ok(!other.some((a) => a.includes("delete_feed")));
});
test("the NewsBlur session never reaches the browser", async (t) => {
  blur(t, {
    "/reader/feeds": followed,
    "/reader/feed/42": { authenticated: true, stories: [story(1, "")] },
  });
  const r = await request("/reddit?r=psg", secret[0], signed);
  assert.ok(!JSON.stringify([...r.headers]).includes("abc123"));
  assert.ok(!(await r.text()).includes("abc123"));
  for (const bad of ["feed=1x", "feed=-1", "feed=", "feed=1/../2"])
    assert.equal((await ask("r=psg&" + bad))[0], 400, bad);
});
// RedListen's answers, in the listing format Reddit's own API used.
const voted = { ...signed, REDLISTEN_KEY: "rl_live_pretend" };
const listed = (id, more = {}) => ({
  kind: "t3",
  data: {
    id,
    subreddit: "soccer",
    title: "Post " + id + " &amp; more",
    author: "someone",
    created_utc: 1798671600.5,
    permalink: "/r/soccer/comments/" + id + "/a_post/",
    is_self: true,
    selftext: "",
    url: "https://www.reddit.com/r/soccer/comments/" + id + "/a_post/",
    score: 9,
    ...more,
  },
});
const listing = (...children) => ({ kind: "Listing", data: { children } });
function redlisten(t, answer) {
  const asked = [];
  t.mock.method(globalThis, "fetch", async (url, o = {}) => {
    const u = new URL(url);
    asked.push(u.host + u.pathname + u.search);
    if (u.host !== "api.redlisten.com") {
      assert.ok(!JSON.stringify([url, o]).includes("rl_live"), "the key left");
      return new Response("{}", { status: 500 });
    }
    assert.equal(o.headers.Authorization, "Bearer rl_live_pretend");
    assert.equal(o.redirect, "manual", "the key must not be forwarded");
    const out = answer(u, asked.length);
    return out instanceof Response ? out : Response.json(out);
  });
  return asked;
}
const best = async (query, env = voted) => {
  const r = await request("/reddit?" + query, secret[0], env);
  return [r.status, await r.json()];
};
test("Reddit's best of today comes from RedListen in one request, in order of votes", async (t) => {
  const asked = redlisten(t, () =>
    listing(
      listed("aaa1", {
        selftext: "**Raw**",
        selftext_html:
          '&lt;div class="md"&gt;&lt;p&gt;It&amp;#39;s &lt;b&gt;full&lt;/b&gt; time&lt;/p&gt;&lt;script&gt;bad()&lt;/script&gt;&lt;/div&gt;',
      }),
      listed("aaa2", {
        is_self: false,
        url: "https://www.example.com/story?a=1&amp;b=2",
        preview: {
          images: [
            {
              source: { url: "https://external-preview.redd.it/big.jpg?s=1" },
              resolutions: [
                { width: 320, url: "https://external-preview.redd.it/s.jpg" },
                {
                  width: 960,
                  url: "https://external-preview.redd.it/m.jpg?w=960&amp;s=2",
                },
              ],
            },
          ],
        },
      }),
      listed("aaa3", { is_self: false, url: "https://i.redd.it/pic.jpeg" }),
      listed("aaa4", {
        is_self: false,
        url: "javascript:alert(1)",
        preview: { images: [{ source: { url: "https://evil.example/x" } }] },
      }),
      listed("aaa5", {
        permalink: "https://evil.example/r/soccer/comments/x/",
      }),
      { kind: "more", data: {} },
      ...["b1", "b2", "b3", "b4", "b5", "b6"].map((id) => listed(id)),
    ),
  );
  const [status, body] = await best("r=soccer&sort=top&feed=42");
  assert.equal(status, 200);
  assert.deepEqual(asked, ["api.redlisten.com/r/soccer/top?t=day&limit=25"]);
  assert.equal(body.by, "RedListen");
  assert.ok(!body.newest, "it has real votes, so Hot and Top are true");
  assert.ok(body.wait >= 10800, "free requests are spread out");
  assert.deepEqual(
    body.posts.map((p) => p.id),
    ["aaa1", "aaa2", "aaa3", "aaa4", "b1", "b2", "b3", "b4", "b5", "b6"],
  );
  const [one, two, three, four] = body.posts;
  assert.deepEqual(one, {
    id: "aaa1",
    slug: "a_post",
    r: "soccer",
    title: "Post aaa1 & more",
    by: "u/someone",
    date: 1798671600500,
    text: "It's full time",
  });
  assert.equal(two.image, "https://external-preview.redd.it/m.jpg?w=960&s=2");
  assert.equal(two.out, "https://www.example.com/story?a=1&b=2");
  assert.equal(three.image, "https://i.redd.it/pic.jpeg");
  assert.ok(!three.out && !four.out && !four.image);
  assert.doesNotMatch(JSON.stringify(body), /rl_live|script|evil/);
});
test("Hot and New ask RedListen for that list, and a quiet day looks back a week", async (t) => {
  const asked = redlisten(t, (u) =>
    u.search.includes("t=day") ? listing() : listing(listed("bbb1")),
  );
  await best("r=soccer&sort=hot");
  await best("r=soccer&sort=new");
  const [, body] = await best("r=soccer&sort=top");
  assert.equal(body.posts.length, 1);
  assert.deepEqual(
    asked.map((a) => a.replace("api.redlisten.com/r/soccer/", "")),
    [
      "hot?limit=25",
      "new?limit=25",
      "top?t=day&limit=25",
      "top?t=week&limit=25",
    ],
  );
});
test("a quiet community shows today's posts first, then the week's best", async (t) => {
  const many = (n, from) =>
    Array.from({ length: n }, (_, i) => listed("q" + (from + i)));
  let today = many(2, 0);
  const asked = redlisten(t, (u) =>
    u.search.includes("t=day")
      ? listing(...today)
      : listing(listed("w1"), listed("q1"), ...many(30, 50)),
  );
  const [, quiet] = await best("r=psg&sort=top");
  assert.deepEqual(
    quiet.posts.slice(0, 4).map((p) => p.id),
    ["q0", "q1", "w1", "q50"],
  );
  assert.equal(quiet.posts.length, 20);
  assert.equal(asked.length, 2);
  // A busy one has enough of its own, so the second request is saved.
  today = many(10, 0);
  await best("r=psg&sort=top");
  assert.equal(asked.length, 3);
});
test("RedListen posts and comments keep their words when only plain text is sent", async (t) => {
  const words =
    "**Hi** all,\n\nsee [the rules](https://www.example.com/a) &amp; say 1 &lt; 2\n\n&#x200B;\n\nThanks";
  redlisten(t, (u) =>
    u.pathname.startsWith("/comments/")
      ? [
          listing(),
          listing({
            kind: "t1",
            data: { author: "fan", created_utc: 1798671600, body: words },
          }),
        ]
      : listing(listed("ttt1", { selftext: words, selftext_html: null })),
  );
  const expected = "Hi all,\nsee the rules & say 1 < 2\nThanks";
  const [, { posts }] = await best("r=soccer&sort=hot");
  assert.equal(posts[0].text, expected);
  const [, { comments }] = await best("r=soccer&id=ttt1&slug=a_post");
  assert.equal(comments[0].text, expected);
});
test("when RedListen's free month is used, it rests and NewsBlur takes over", async (t) => {
  let used = true;
  t.mock.method(globalThis, "fetch", async (url) => {
    const u = new URL(url);
    if (u.host === "api.redlisten.com")
      return Response.json(
        { error: { status: 429, code: used ? "quota_exceeded" : "rate" } },
        { status: 429, headers: { "Retry-After": "30" } },
      );
    return Response.json(
      u.pathname === "/reader/feed/42"
        ? { authenticated: true, stories: [story(1, "<p>Hi</p>")] }
        : followed,
    );
  });
  const [status, body] = await best("r=psg&sort=top&feed=42");
  assert.equal(status, 200);
  assert.equal(body.by, "NewsBlur");
  assert.equal(body.posts.length, 1);
  const end = new Date();
  const left =
    (Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1) - end) / 1000;
  assert.ok(Math.abs(body.holds.RedListen - Math.min(172800, left)) < 5);
  used = false;
  assert.equal((await best("r=psg&sort=top&feed=42"))[1].holds.RedListen, 30);
});
test("a refused RedListen key, a fault or a strange answer falls back quietly", async (t) => {
  const answers = [
    () => new Response("{}", { status: 401 }),
    () => new Response("no", { status: 500 }),
    () => new Response("<html>"),
    () => ({ data: null }),
  ];
  for (const answer of answers) {
    const asked = redlisten(t, answer);
    await best("r=soccer&sort=top");
    assert.match(asked[0], /^api\.redlisten\.com/);
    assert.ok(
      asked.some((a) => a.startsWith("www.newsblur.com")),
      "NewsBlur was not asked",
    );
    t.mock.restoreAll();
  }
  const asked = redlisten(t, () => listing(listed("ccc1")));
  await best("r=soccer&sort=top", signed);
  assert.ok(!asked.some((a) => a.includes("redlisten")), "asked with no key");
});
test("RedListen comments are the best ones, without bots' notices", async (t) => {
  const says = (body, more = {}) => ({
    kind: "t1",
    data: {
      author: "fan",
      created_utc: 1798671600,
      body,
      body_html: "&lt;p&gt;" + body + "&lt;/p&gt;",
      ...more,
    },
  });
  const asked = redlisten(t, () => [
    listing(listed("ddd1")),
    listing(
      says("Read the rules", { stickied: true }),
      says("What a goal"),
      says("[deleted]", { author: "[deleted]" }),
      { kind: "more", data: { children: ["x"] } },
    ),
  ]);
  const [status, body] = await best("r=soccer&id=ddd1&slug=a_post");
  assert.equal(status, 200);
  assert.deepEqual(asked, [
    "api.redlisten.com/comments/ddd1?sort=top&limit=40&depth=1",
  ]);
  assert.deepEqual(body.comments, [
    { by: "u/fan", date: 1798671600000, text: "What a goal" },
  ]);
});
const { check: listen } = await import("./redlisten.mjs");
test("The RedListen checker proves today's posts within six free requests", async () => {
  const key = "rl_live_0123456789abcdef",
    now = 1798671600500 + 36e5;
  const run = (plan, posts) => {
    const asked = [];
    return listen(key, {
      now,
      pause: 0,
      fetch: async (url, o) => {
        asked.push(String(url));
        assert.ok(String(url).startsWith("https://api.redlisten.com/"));
        assert.ok(!String(url).includes(key));
        return Response.json(
          String(url).endsWith("/v1/me")
            ? { plan, limits: { monthly_quota: 1000 }, usage: { requests: 4 } }
            : listing(...posts),
        );
      },
    }).then((r) => ({ ...r, asked }));
  };
  const good = await run("free", [listed("eee1", { title: key })]);
  assert.equal(good.ok, true);
  assert.equal(good.asked.length, 6);
  assert.match(good.lines.join("\n"), /996 of 1,000 free requests left/);
  assert.match(good.lines.join("\n"), /1 hour old/);
  assert.ok(!good.lines.join("\n").includes(key), "the key was shown");
  const paid = await run("pro", [listed("eee1")]);
  assert.equal(paid.ok, false);
  assert.equal(paid.asked.length, 1, "a paid plan must not be used");
  assert.equal((await run("free", [])).ok, false);
  assert.equal((await listen("nonsense", { fetch: null })).ok, false);
});
test("NewsBlur's posts are picked for today, photos and stories first", async (t) => {
  const now = Date.now() / 1000,
    at = (n, hours, body = "<p>Just words</p>") => ({
      ...story(n, body),
      story_timestamp: String(Math.round(now - hours * 3600)),
    }),
    photo = '<p><img src="https://i.redd.it/a.jpeg" /></p>',
    link = '<p><a href="https://example.com/s">https://example.com/s</a></p>';
  const stories = [
    at(1, 1),
    at(2, 2, photo),
    at(3, 5),
    at(4, 23, link),
    at(5, 25, photo),
    at(6, 26),
  ];
  let limit;
  t.mock.method(globalThis, "fetch", async (url) => {
    limit = Number(new URL(url).searchParams.get("limit"));
    return Response.json({ authenticated: true, stories });
  });
  const ids = async (sort) =>
    (await ask("r=psg&feed=42&sort=" + sort))[1].posts.map((p) => p.id);
  assert.deepEqual(await ids("top"), [
    "abc2",
    "abc4",
    "abc1",
    "abc3",
    "abc5",
    "abc6",
  ]);
  assert.ok(limit >= 40, "too few to pick from");
  assert.deepEqual(
    await ids("new"),
    stories.map((_, i) => "abc" + (i + 1)),
  );
  // More is read than sent, so the car still gets a short list.
  stories.push(...Array.from({ length: 40 }, (_, i) => at(10 + i, 3)));
  assert.equal((await ids("top")).length, 20);
});

// SportScore's real field names, checked on 31 December 2026.
const raw = (more = {}) => ({
  home: "RC Lens",
  away: "Paris Saint Germain",
  home_logo: "https://img.thesports.com/a.png",
  home_score: null,
  away_score: null,
  home_shootout_score: null,
  away_shootout_score: null,
  status: "upcoming",
  status_text: "Not started",
  live_minute: null,
  time: "2026-12-30T19:45:00+00:00",
  competition: "French Ligue 1",
  url: "/football/match/rc-lens-vs-paris-saint-germain/l5ergph4jn00r8k/",
  home_slug: "rc-lens",
  away_slug: "paris-saint-germain",
  competition_slug: "french-ligue-1",
  competition_popular: true,
  ...more,
});
const sports = async (query, code = secret[0]) => {
  const r = await request("/sports?" + query, code, { NEWS_KEY: "test" });
  return [r.status, await r.json().catch(() => null)];
};
test("Sports needs no code and only asks SportScore for well-formed things", async (t) => {
  const asked = t.mock.method(globalThis, "fetch", async () => {
    throw Error("no request expected");
  });
  const many = Array.from({ length: 21 }, (_, i) => "c" + i).join(",");
  for (const bad of [
    "",
    "sport=darts&live=1",
    "day=a/b&from=1&to=2",
    "day=a&from=0&to=999999999999",
    "day=a&from=x&to=2",
    "day=" + many + "&from=0&to=86400000",
    "match=../x",
    "table=A%20B",
    "team=a/../b",
    "h2h=a",
    "h2h=a,b,c",
    "find=x",
    "scorers=a&stat=cards",
  ])
    assert.equal((await sports(bad, {}))[0], 400, bad);
  assert.equal(asked.mock.callCount(), 0);
});
test("a day is asked for by competition across both UTC dates", async (t) => {
  const asked = [];
  t.mock.method(globalThis, "fetch", async (url, o) => {
    const u = new URL(url);
    asked.push(u);
    assert.equal(u.origin, "https://sportscore.com");
    assert.match(o.headers["User-Agent"], /^Atom/);
    const date = u.searchParams.get("date");
    if (u.searchParams.get("competition") === "bundesliga") throw Error("down");
    return Response.json({
      matches: [
        raw({
          time: date + "T12:59:00+00:00",
          url: "/football/match/early/e" + date.slice(-2) + "/",
        }),
        raw({
          time: date + "T19:45:00+00:00",
          status: "finished",
          status_text: "Finished",
          home_score: "1",
          away_score: "2",
          home_shootout_score: 4,
          away_shootout_score: 5,
        }),
      ],
    });
  });
  const from = Date.parse("2026-12-29T13:00:00Z");
  const [status, body] = await sports(
    "day=french-ligue-1,bundesliga&from=" + from + "&to=" + (from + 864e5),
  );
  assert.equal(status, 200);
  assert.equal(asked.length, 4);
  assert.deepEqual(body.failed, ["bundesliga"]);
  assert.deepEqual(
    body.matches.map((m) => new Date(m.at).toISOString()),
    ["2026-12-29T19:45:00.000Z", "2026-12-30T12:59:00.000Z"],
  );
  assert.deepEqual(body.matches[0], {
    id: "l5ergph4jn00r8k",
    h: "RC Lens",
    a: "Paris Saint Germain",
    hk: "rc-lens",
    ak: "paris-saint-germain",
    hs: "1",
    as: "2",
    pens: "4–5",
    s: "finished",
    t: "Finished",
    at: Date.parse("2026-12-29T19:45:00Z"),
    c: "french-ligue-1",
    cn: "French Ligue 1",
  });
  assert.ok(!("hs" in body.matches[1]), "a score for a match not played");
});
test("a busy day is paced, so SportScore's limit is not reached", async (t) => {
  let now = 0,
    most = 0;
  t.mock.method(globalThis, "fetch", async () => {
    most = Math.max(most, ++now);
    await new Promise((done) => setTimeout(done, 5));
    now--;
    return Response.json({ matches: [] });
  });
  const names = Array.from({ length: 15 }, (_, i) => "c" + i).join(",");
  const from = Date.parse("2026-12-29T13:00:00Z");
  const [status] = await sports(
    "day=" + names + "&from=" + from + "&to=" + (from + 864e5),
  );
  assert.equal(status, 200);
  assert.ok(most <= 3, most + " at once");
});
test("a refusal part-way through a day stops the rest", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () =>
    ++calls > 4
      ? new Response("", { status: 429 })
      : Response.json({ matches: [] }),
  );
  const names = Array.from({ length: 15 }, (_, i) => "c" + i).join(",");
  const from = Date.parse("2026-12-29T13:00:00Z");
  const [status, body] = await sports(
    "day=" + names + "&from=" + from + "&to=" + (from + 864e5),
  );
  assert.equal(status, 200);
  assert.equal(body.wait, 900);
  assert.ok(calls <= 7, calls + " calls");
  assert.ok(body.failed.length > 10);
});
test("a match keeps events, statistics and lines, and drops betting odds", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      match: {
        ...raw({ status: "finished", home_score: "1", away_score: "2" }),
        id: "l5ergph4jn00r8k",
        round: "Round 15",
        venue: "Stade Bollaert-Delelis",
        venue_city: "Lens",
        referee: "Someone",
        home_ht_score: 0,
        away_ht_score: 1,
        odds: { markets: [{ rows: [{ company: "Bet365" }] }] },
        incidents: [
          {
            time: 12,
            type: "Goal",
            side: "away",
            player: "A",
            is_goal: true,
            home_score: 0,
            away_score: 1,
          },
          {
            time: 60,
            type: "Substitution",
            side: "home",
            player: "",
            is_sub: true,
            player_in: "In",
            player_out: "Out",
          },
        ],
        stats: [
          {
            label: "Ball Possession",
            home: 44,
            away: 56,
            home_pct: 44,
            away_pct: 56,
            suffix: "%",
          },
        ],
        lineups: {
          home_formation: "4-3-3",
          away_formation: "",
          confirmed: false,
          home_xi: [
            { name: "Keeper", number: 1, position: "G", captain: true },
          ],
          home_subs: [],
          away_xi: [],
          away_subs: [],
        },
      },
    }),
  );
  const [, m] = await sports("match=l5ergph4jn00r8k");
  assert.equal(m.ht, "0–1");
  assert.equal(m.venue, "Stade Bollaert-Delelis, Lens");
  assert.deepEqual(m.events, [
    { m: 12, k: "Goal", side: "away", n: "A", sc: "0–1" },
    { m: 60, k: "Substitution", side: "home", in: "In", out: "Out" },
  ]);
  assert.deepEqual(m.stats, [
    { l: "Ball Possession", h: "44%", a: "56%", p: 44 },
  ]);
  assert.deepEqual(m.lineups.h, {
    f: "4-3-3",
    xi: [{ n: "Keeper", no: 1, p: "G", c: true }],
    subs: [],
  });
  assert.equal(m.lineups.sure, false);
  assert.ok(!/Bet365|odds/.test(JSON.stringify(m)));
});
test("an unplayed match has no half-time score", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      match: {
        ...raw(),
        id: "x1",
        home_ht_score: 0,
        away_ht_score: 0,
        incidents: [],
        stats: [],
        lineups: null,
      },
    }),
  );
  const [, m] = await sports("match=x1");
  assert.ok(!m.ht && !m.lineups && !("hs" in m));
});
test("Sports passes on a wait and says when something is missing", async (t) => {
  let reply = () =>
    new Response("", { status: 429, headers: { "Retry-After": "120" } });
  t.mock.method(globalThis, "fetch", async () => reply());
  assert.deepEqual(await sports("live=1"), [429, { wait: 900 }]);
  reply = () => Response.json({ error: "No standings data" }, { status: 404 });
  assert.equal((await sports("table=big-bash-league"))[0], 404);
  reply = () => new Response("<html>", { status: 403 });
  assert.equal((await sports("live=1"))[0], 502);
});
test("the Sports screen is its own small file and needs no other site", async () => {
  const packed = await pack();
  const js = await packed.fetch(new Request("https://localhost/sports.js"), {});
  assert.equal(js.status, 200);
  const total = gzipSync(await js.text()).length;
  console.log(total + " gzip bytes for Sports");
  assert.ok(total < 9000);
  const policy = (
    await packed.fetch(new Request("https://localhost/"), {})
  ).headers.get("content-security-policy");
  assert.doesNotMatch(policy, /instagram|sportscore|thesports/);
  assert.equal(
    (await packed.fetch(new Request("https://localhost/instagram"), {})).status,
    404,
  );
});

// Atom For You: Atom's own picks, never TikTok's For You.
const { choose, topics, creators } = await import("./public/foryou.js");
test("every interest has recent public videos behind it", () => {
  assert.deepEqual(Object.keys(topics), [
    "Football",
    "PSG",
    "Apple",
    "Technology",
    "Tesla",
    "Movies",
    "Gaming",
    "Comedy",
  ]);
  for (const name in topics)
    for (const who of topics[name]) {
      const ids = (creators[who] || [""])[0].split(" ");
      assert.ok(ids.length >= 7, who);
      for (const id of ids) assert.match(id, /^\d{19}$/);
      assert.equal(new Set(ids).size, ids.length, who);
    }
});
test("likes steer Atom For You without taking it over", () => {
  const pools = [
    { id: "@a", topic: "Football", all: [1] },
    { id: "@b", topic: "Football", all: [1] },
    { id: "@c", topic: "Tesla", all: [1] },
    { id: "@d", topic: "Movies", all: [1] },
  ];
  // An even spread of numbers stands in for chance, so this never flickers.
  const count = (likes) => {
    const n = {};
    for (let i = 0; i < 60; i++)
      for (let j = 0; j < 60; j++) {
        const spin = [(i + 0.5) / 60, (j + 0.5) / 60];
        const { id } = choose(pools, likes, () => spin.shift());
        n[id] = (n[id] || 0) + 1 / 3600;
      }
    return n;
  };
  const before = count([]),
    after = count(Array(30).fill({ who: "@a", topic: "Football" }));
  assert.ok(Math.abs(before["@c"] - 1 / 3) < 0.03);
  assert.ok(after["@a"] > before["@a"] * 1.8, "liking changed nothing");
  assert.ok(after["@b"] > 0.05 && after["@c"] > 0.15, "a like took over");
});
test("a TikTok export gives recent likes and favourites, and nothing else", async () => {
  const { likes, pack: squeeze } = await import("./tiktok.mjs");
  const link = (n) =>
    "https://www.tiktokv.com/share/video/77249663507683530" + n + "/";
  const found = likes({
    Activity: {
      "Like List": {
        ItemFavoriteList: [
          { date: "2026-10-01 10:00:00", link: link(10) },
          { date: "2026-12-01 10:00:00", link: link(11) },
        ],
      },
      "Favorite Videos": {
        FavoriteVideoList: [
          { Date: "2026-11-01 10:00:00", Link: link(12) },
          { Date: "2026-09-01 10:00:00", Link: link(11) },
        ],
      },
      "Video Browsing History": {
        VideoList: [{ Date: "2026-12-30 10:00:00", Link: link(13) }],
      },
    },
    "Direct Messages": {
      "Chat History": { a: [{ Date: "2026-12-30", Content: link(14) }] },
    },
  });
  assert.deepEqual(
    found,
    [11, 12, 10].map((n) => "77249663507683530" + n),
  );
  assert.ok(squeeze(Array(900).fill("7724966350768353010")).length <= 5000);
});
test("imported likes stay behind the access code", async () => {
  const { pack: squeeze } = await import("./tiktok.mjs");
  const ids = ["7724966350768353010", "6718335390845095173"],
    env = { NEWS_KEY: "test", TIKTOK_LIKES: squeeze(ids) };
  assert.equal((await request("/likes", {}, env)).status, 403);
  assert.deepEqual(await (await request("/likes", secret[0], env)).json(), {
    ids,
  });
  assert.deepEqual(
    await (await request("/likes", secret[0], { NEWS_KEY: "test" })).json(),
    { ids: [] },
  );
});
test("the X checker understands every way a token can be written", async () => {
  const { recipe } = await import("./xfeeds.mjs");
  const to = (text, lead) => recipe(text, lead).ask("x.com/PSG_English");
  const feed = "https://openrss.org/feed/x.com/PSG_English";
  // A whole address, whatever feed it was written for.
  for (const site of [
    "x.com/Tesla",
    "feed/x.com/Tesla",
    "www.reddit.com/r/psg",
  ])
    assert.equal(
      to("https://openrss.org/" + site + "?key=pretend123").url,
      feed + "?key=pretend123",
    );
  assert.equal(
    to(" openrss.org/pretend123/x.com/Tesla ").url,
    "https://openrss.org/pretend123/x.com/PSG_English",
  );
  assert.deepEqual(to("https://me:pretend123@openrss.org/x.com/Tesla"), {
    url: feed,
    headers: { Authorization: "Basic " + btoa("me:pretend123") },
  });
  // Only the part to add.
  assert.equal(to("?key=pretend123").url, feed + "?key=pretend123");
  assert.equal(to("key=pretend123").url, feed + "?key=pretend123");
  assert.deepEqual(to("Authorization: Bearer pretend123"), {
    url: feed,
    headers: { Authorization: "Bearer pretend123" },
  });
  // The token alone needs the words that go before it.
  assert.equal(recipe("pretend123"), null);
  assert.equal(to("pretend123", "?key=").url, feed + "?key=pretend123");
  assert.equal(to("pretend123", "X-Token:").headers["X-Token"], "pretend123");
  // No token, or another site: never sent.
  for (const bad of [
    "",
    "https://openrss.org/x.com/Tesla",
    "https://example.com/x.com/Tesla?key=pretend123",
    "http://openrss.org/x.com/Tesla?key=pretend123",
  ])
    assert.throws(() => recipe(bad));
});
test("the X checker reads dates honestly and never shows the token", async () => {
  const { recipe, read, check } = await import("./xfeeds.mjs");
  const now = Date.parse("2027-01-01T06:00:00Z");
  const atom =
    '<feed><link href="https://openrss.org/feed/x.com/a?key=pretend123"/><entry><title>Old &amp; gone</title><published>2024-01-01T00:00:00Z</published></entry><entry><title>New</title><updated>2027-01-01T05:00:00Z</updated></entry></feed>';
  assert.deepEqual(
    read(atom).map((p) => p.title),
    ["New", "Old & gone"],
  );
  assert.equal(
    read(
      "<rss><item><title><![CDATA[Hi]]></title><pubDate>Fri, 01 Jan 2027 05:00:00 GMT</pubDate></item></rss>",
    )[0].title,
    "Hi",
  );
  const asked = [];
  const run = (reply, names = ["a", "b"]) =>
    check(recipe("?key=pretend123"), names, {
      now,
      pause: 0,
      fetch: async (url, options) => {
        asked.push([url, options.redirect]);
        return reply();
      },
    });
  const good = await run(() => new Response(atom));
  assert.equal(good.recent, 2);
  assert.match(good.lines[0], /@a: 2 posts, newest 1 hour old/);
  assert(!JSON.stringify(good).includes("pretend123"));
  assert(asked.every(([, r]) => r === "manual"));
  // A refusal stops at once and is not reported as working.
  asked.length = 0;
  const no = await run(() => new Response("<html>", { status: 503 }));
  assert.equal(no.recent, 0);
  assert.equal(asked.length, 1);
  assert.match(no.lines[0], /503/);
  // The token never follows a redirect to another site.
  asked.length = 0;
  await run(
    () =>
      new Response(null, {
        status: 302,
        headers: { Location: "https://example.com/?key=pretend123" },
      }),
  );
  assert(asked.every(([u]) => u.startsWith("https://openrss.org/")));
  // Old posts count as old.
  const old = await run(() => new Response(atom.replace(/2027/g, "2025")));
  assert.equal(old.recent, 0);
});
test("the X checker needs only one hidden paste", async () => {
  const { guesses, find } = await import("./xfeeds.mjs");
  const urls = (text) => guesses(text).map((r) => r.ask("x.com/a").url);
  const token = "pretend0123456789abcdef";
  // The token alone, with or without other lines around it.
  for (const text of [
    token,
    "Your token\n\n" + token + "\n",
    "Token: " + token,
  ]) {
    assert.deepEqual(urls(text), [
      "https://openrss.org/feed/x.com/a?token=" + token,
    ]);
  }
  // A whole email: what it shows is tried first.
  assert.equal(
    urls(
      "Hi! Add it like this: https://openrss.org/x.com/Tesla?auth=" +
        token +
        ".\nThanks",
    )[0],
    "https://openrss.org/feed/x.com/a?auth=" + token,
  );
  assert.equal(
    urls("Add ?auth=" + token + " to the end of a feed.")[0],
    "https://openrss.org/feed/x.com/a?auth=" + token,
  );
  // Nothing that looks like a token, and no other site's links.
  assert.deepEqual(guesses("hello there"), []);
  assert(
    !urls("https://example.com/x.com/a?u=" + token).some((u) =>
      u.includes("example"),
    ),
  );
  // Each way is tried once on an account that needs the token.
  const asked = [];
  const both = "?auth=" + token + "\n" + token;
  const found = await find(guesses(both), "a", {
    pause: 0,
    fetch: async (url) => {
      asked.push(url);
      return url.includes("?token=")
        ? new Response(
            "<item><title>Hi</title><pubDate>Fri, 01 Jan 2027 05:00:00 GMT</pubDate></item>",
          )
        : new Response("", { status: 503 });
    },
  });
  assert.equal(
    found.ask("x.com/a").url,
    "https://openrss.org/feed/x.com/a?token=" + token,
  );
  assert.equal(asked.length, 2);
  assert.equal(
    await find(guesses(token), "a", {
      pause: 0,
      fetch: async () => new Response("", { status: 503 }),
    }),
    null,
  );
});
// X posts, in the shape Open RSS sends them.
const tweet = (n, html, by = "PSG_English") =>
  "<item><description><![CDATA[" +
  html +
  "]]></description><title><![CDATA[" +
  html.slice(0, 40) +
  "…]]></title><pubDate>Thu, 31 Dec 2026 1" +
  n +
  ":00:00 GMT</pubDate><link><![CDATA[https://x.com/" +
  by +
  "/status/21383670523394297" +
  n +
  "]]></link><dc:creator><![CDATA[" +
  by +
  "]]></dc:creator></item>";
const xFeed = (...items) =>
  '<rss version="2.0"><channel><title><![CDATA[Paris Saint-Germain (@PSG_English)]]></title><description><![CDATA[Official account &amp; news]]></description>' +
  items.join("") +
  "</channel></rss>";
const short = (id) =>
  '<a href="https://t.co/' + id + '">https://t.co/' + id + "</a>";
const photo = (id) =>
  '<br /><br /><img src="https://pbs.twimg.com/media/' + id + '.jpg" />';
const keyed = [secret[0], { ...secret[1], OPENRSS_TOKEN: "pretend" }];
test("X is private and only asks Open RSS for well-formed accounts", async (t) => {
  const asked = [];
  t.mock.method(globalThis, "fetch", async (url, o) => {
    asked.push(url);
    assert.equal(o.redirect, "manual");
    assert.match(
      o.headers["User-Agent"],
      /^AtomReader\/\S+ \(personal feed reader\)$/,
    );
    return new Response(xFeed(tweet(1, "Hi")));
  });
  assert.equal((await request("/x?u=PSG_English")).status, 403);
  for (const bad of [
    "",
    "?u=",
    "?u=a/b",
    "?u=../x",
    "?u=sixteen_letters_",
    "?u=a%26b",
  ])
    assert.equal((await request("/x" + bad, ...keyed)).status, 400, bad);
  assert.equal(asked.length, 0);
  assert.equal((await request("/x?u=PSG_English", ...keyed)).status, 200);
  assert.deepEqual(asked, [
    "https://openrss.org/feed/x.com/PSG_English?token=pretend",
  ]);
  // Without a token Open RSS refuses a hosted reader, so it is not asked.
  asked.length = 0;
  const r = await request("/x?u=PSG_English", ...secret);
  assert.deepEqual([r.status, await r.json()], [424, { setup: true }]);
  assert.equal(asked.length, 0);
});
test("X posts keep their words, photos and time, and nothing unsafe", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(
        xFeed(
          tweet(
            5,
            "Next goal wins &amp; more.<br /><br />&lt;b&gt;Really&lt;/b&gt; " +
              short("abc") +
              photo("Ha1") +
              photo("Ha-2_x"),
          ),
          tweet(4, "Watch this " + short("vid")),
          tweet(3, "@someone Holiday break"),
          tweet(
            2,
            "Read " +
              short("one") +
              " first" +
              '<img src="https://evil.example/a.jpg" /><script>bad()</script>',
          ),
          tweet(1, "Not theirs").replace(
            "https://x.com/",
            "https://evil.example/",
          ),
        ),
        { headers: { "cache-control": "public,max-age=22283", age: "283" } },
      ),
  );
  const body = await (await request("/x?u=PSG_English", ...keyed)).json();
  assert.equal(body.name, "Paris Saint-Germain");
  assert.equal(body.bio, "Official account & news");
  assert.equal(body.wait, 22000);
  assert.deepEqual(body.posts, [
    {
      id: "213836705233942975",
      by: "PSG_English",
      date: Date.parse("2026-12-31T15:00:00Z"),
      text: "Next goal wins & more.\n\n<b>Really</b>",
      images: [
        "https://pbs.twimg.com/media/Ha1.jpg",
        "https://pbs.twimg.com/media/Ha-2_x.jpg",
      ],
    },
    {
      id: "213836705233942974",
      by: "PSG_English",
      date: Date.parse("2026-12-31T14:00:00Z"),
      text: "Watch this",
      more: true,
    },
    {
      id: "213836705233942973",
      by: "PSG_English",
      date: Date.parse("2026-12-31T13:00:00Z"),
      text: "@someone Holiday break",
      reply: true,
    },
    {
      id: "213836705233942972",
      by: "PSG_English",
      date: Date.parse("2026-12-31T12:00:00Z"),
      text: "Read https://t.co/one first",
    },
  ]);
});
test("the Open RSS token goes only to Open RSS and never to the browser", async (t) => {
  const token = "pretend0123456789",
    asked = [];
  const env = { NEWS_KEY: "test", OPENRSS_TOKEN: token };
  let reply;
  t.mock.method(globalThis, "fetch", async (url) => {
    asked.push(url);
    return reply(url);
  });
  const ask = (path) => request(path, secret[0], env);
  reply = () =>
    new Response(
      xFeed(tweet(1, "Hi")).replace(
        "<channel>",
        "<channel><atom:link href='https://openrss.org/feed/x.com/a?token=" +
          token +
          "'/>",
      ),
    );
  let r = await ask("/x?u=PSG_English");
  assert.equal(
    asked[0],
    "https://openrss.org/feed/x.com/PSG_English?token=" + token,
  );
  assert(!(JSON.stringify([...r.headers]) + (await r.text())).includes(token));
  // Reddit's second provider is the same service.
  asked.length = 0;
  await ask("/reddit?r=soccer&sort=top");
  assert.equal(
    asked[0],
    "https://openrss.org/feed/www.reddit.com/r/soccer/top/?t=day&token=" +
      token,
  );
  // A corrected address keeps one token. Another site gets none.
  asked.length = 0;
  reply = (url) =>
    asked.length === 1
      ? new Response(null, {
          status: 301,
          headers: { Location: url.replace("psg_english", "PSG_English") },
        })
      : new Response(xFeed(tweet(1, "Hi")));
  assert.equal((await ask("/x?u=psg_english")).status, 200);
  assert.equal(
    asked[1],
    "https://openrss.org/feed/x.com/PSG_English?token=" + token,
  );
  for (const to of [
    "https://evil.example/",
    "https://openrss.org/feed/www.reddit.com/r/psg/",
  ]) {
    asked.length = 0;
    reply = () =>
      new Response(null, {
        status: 302,
        headers: { Location: to + "?token=" + token },
      });
    r = await ask("/x?u=PSG_English");
    assert.equal(r.status, 502);
    assert.equal(asked.length, 1);
  }
});
test("X says plainly when it must wait, needs the token or has nothing", async (t) => {
  let reply;
  t.mock.method(globalThis, "fetch", async () => reply);
  const ask = async () => {
    const r = await request("/x?u=PSG_English", ...keyed);
    return [r.status, await r.json()];
  };
  reply = new Response("", { status: 429, headers: { "Retry-After": "300" } });
  assert.deepEqual(await ask(), [429, { wait: 300 }]);
  reply = new Response("", { status: 503, headers: { "Retry-After": "3600" } });
  assert.deepEqual(await ask(), [429, { wait: 3600 }]);
  reply = new Response('<form action="/feed/token" method="POST">', {
    status: 503,
  });
  assert.deepEqual(await ask(), [424, {}]);
  reply = new Response("", { status: 404 });
  assert.deepEqual(await ask(), [404, {}]);
  reply = new Response("<rss><generating>true</generating></rss>", {
    headers: { "cache-control": "max-age=4" },
  });
  assert.deepEqual((await ask())[1].preparing, true);
  t.mock.method(globalThis, "fetch", async () => {
    throw Error("down");
  });
  assert.deepEqual(await ask(), [502, {}]);
});
const weirPost = (id, by, date, text = "Hello") => ({
    id,
    text,
    createdAt: date,
    author: { username: by, name: by },
    media: [],
    quotedPost: null,
  }),
  weirNow = Date.parse("2027-01-01T00:00:00Z"),
  weirUsage = (more = {}) =>
    Response.json({
      data: {
        available: 2000,
        freeGrant: { granted: 2000, remaining: 2000, resetsAt: "2027-02-01" },
        ...more,
      },
    });
test("The Weir checker proves recent posts within a small, fixed cost", async () => {
  const { check } = await import("./weir.mjs"),
    calls = [],
    key = "weir_live_pretend0000";
  const seen = await check(key, {
    now: weirNow,
    pause: 0,
    fetch: async (url, options) => {
      calls.push([url, options]);
      return url.endsWith("/usage")
        ? weirUsage()
        : Response.json({
            data: [
              weirPost("2", "PSG_English", "2026-12-31T23:00:00Z", key),
              weirPost("1", "Tesla", "2026-12-27T00:00:00Z"),
            ],
          });
    },
  });
  assert.equal(seen.ok, true);
  assert.equal(seen.posts.length, 4);
  const searches = calls.filter(([u]) => u.endsWith("/v1/x/search"));
  assert.equal(searches.length, 2);
  for (const [url, { headers, body, redirect }] of searches) {
    assert.equal(url, "https://api.weirapp.io/v1/x/search");
    assert.equal(redirect, "manual");
    assert.equal(headers.Authorization, "Bearer " + key);
    const asked = JSON.parse(body);
    assert.ok(asked.fromUsers.length <= 10 && asked.limit === 20);
    assert.equal(asked.sort, "latest");
  }
  assert.doesNotMatch(seen.lines.join("\n"), /pretend0000/);
  assert.match(seen.lines.join("\n"), /@PSG_English.*1 hour old/);
});
test("The Weir checker refuses sample keys, old posts and paid credits", async () => {
  const { check } = await import("./weir.mjs");
  let asked = 0;
  const run = (key, usage, posts) =>
    check(key, {
      now: weirNow,
      pause: 0,
      fetch: async (url) => {
        asked++;
        return url.endsWith("/usage") ? usage() : posts();
      },
    });
  const fresh = () =>
      Response.json({ data: [weirPost("2", "Tesla", "2026-12-31T23:00:00Z")] }),
    stale = () =>
      Response.json({ data: [weirPost("2", "Tesla", "2026-11-01T00:00:00Z")] });
  // Test keys answer with samples, which must never pass as live posts.
  assert.equal((await run("weir_test_abcdefgh", weirUsage, fresh)).ok, false);
  assert.equal((await run("hello", weirUsage, fresh)).ok, false);
  assert.equal(asked, 0);
  const live = "weir_live_pretend0000";
  assert.equal((await run(live, weirUsage, stale)).ok, false);
  asked = 0;
  const none = await run(live, () => weirUsage({ freeGrant: null }), fresh);
  assert.deepEqual([none.ok, asked], [false, 1]);
});
test("The Weir checker waits when told to, then gives up", async () => {
  const { check } = await import("./weir.mjs"),
    run = async (fails, status = 503) => {
      let searches = 0;
      const seen = await check("weir_live_pretend0000", {
        now: weirNow,
        pause: 0,
        fetch: async (url) =>
          url.endsWith("/usage")
            ? weirUsage()
            : ++searches <= fails
              ? new Response("{}", { status, headers: { "Retry-After": "0" } })
              : Response.json({
                  data: [weirPost("2", "Tesla", "2026-12-31T23:00:00Z")],
                }),
      });
      return [seen.ok, searches, seen.busy];
    };
  assert.deepEqual(await run(2), [true, 4, 2]);
  assert.deepEqual(await run(99), [false, 4, 4]);
  // Out of credits is final, so it is asked once.
  assert.deepEqual(await run(99, 402), [false, 1, 0]);
});

// The shape of a real answer from Weir, checked on 1 January 2027.
const found = (id, by, more = {}) => ({
    id,
    text: "Hello",
    createdAt: "2027-01-01T00:45:13.000Z",
    inReplyToId: null,
    author: { username: by, name: by + " Name" },
    media: [],
    entities: { hashtags: [], mentions: [], urls: [] },
    quotedPost: null,
    retweetedPost: null,
    ...more,
  }),
  weirEnv = [
    secret[0],
    { ...secret[1], WEIR_KEY: "weir_live_pretend0000", OPENRSS_TOKEN: "no" },
  ];
// Answers as Weir does, and keeps what was asked.
function weir(
  t,
  { used = 0, usage = {}, posts = [], next = null, search } = {},
) {
  const asked = [];
  t.mock.timers.enable({
    apis: ["Date"],
    now: Date.parse("2027-01-01T04:00Z"),
  });
  t.mock.method(globalThis, "fetch", async (url, o) => {
    asked.push({ url, ...o, body: o.body && JSON.parse(o.body) });
    if (url.endsWith("/v1/usage"))
      return Response.json({
        data: {
          balance: 2000 - used,
          available: 2000 - used,
          tier: "free",
          freeGrant: {
            granted: 2000,
            remaining: 2000 - used,
            resetsAt: "2027-02-01T00:00:00.000Z",
          },
          ...usage,
        },
      });
    return search
      ? search()
      : Response.json(
          { data: posts, meta: { nextCursor: next } },
          { headers: { "x-credits-charged": String(posts.length + 1) } },
        );
  });
  return asked;
}
const searched = (asked) => asked.filter((a) => a.url.endsWith("/x/search"));
test("X asks Weir for several accounts at once, and only for newer posts", async (t) => {
  const asked = weir(t, { used: 42, posts: [found("5", "Tesla")] });
  assert.equal((await request("/x?from=Tesla")).status, 403);
  for (const bad of [
    "from=",
    "from=a/b",
    "from=Tesla&since=x",
    "from=" + Array(11).fill("a"),
  ])
    assert.equal((await request("/x?" + bad, ...weirEnv)).status, 400, bad);
  assert.equal(asked.length, 0);
  const since = Date.parse("2026-12-31T23:00:00Z");
  const r = await request("/x?from=Tesla,MKBHD,gur&since=" + since, ...weirEnv),
    body = await r.json();
  assert.equal(r.status, 200);
  assert.deepEqual(
    asked.map((a) => a.url),
    ["https://api.weirapp.io/v1/usage", "https://api.weirapp.io/v1/x/search"],
  );
  assert.ok(asked.every((a) => a.redirect === "manual"));
  assert.deepEqual(asked[1].body, {
    fromUsers: ["Tesla", "MKBHD", "gur"],
    onlyOriginal: true,
    sort: "latest",
    limit: 20,
    since: "2026-12-31T22:59:00.000Z",
  });
  assert.deepEqual(body.use, {
    text: "Weir credits this month: 44 of 2,000",
    resets: Date.parse("2027-02-01"),
  });
  assert.equal(body.at, Date.parse("2027-01-01T04:00Z"));
  assert.deepEqual(Object.keys(body.found), ["Tesla", "MKBHD", "gur"]);
  assert.equal(body.found.Tesla.name, "Tesla Name");
  assert.equal(body.found.Tesla.posts.length, 1);
  assert.deepEqual(body.found.gur, { posts: [] });
  assert.ok(!JSON.stringify(body).includes("weir_live"));
  // A long break is not paid for in full.
  await request("/x?from=Tesla&since=1700000000000", ...weirEnv);
  assert.equal(asked[3].body.since, "2026-12-30T04:00:00.000Z");
  // Replies cost credits too, so they are fetched only when wanted.
  await request("/x?from=Tesla&since=0&replies=1", ...weirEnv);
  assert.equal(asked[5].body.onlyOriginal, undefined);
  assert.equal(asked[5].body.limit, 10);
});
test("a Weir post keeps its photos, video, quote and link, and nothing unsafe", async (t) => {
  const pic = "https://pbs.twimg.com/media/Ha6.jpg",
    thumb = "https://pbs.twimg.com/amplify_video_thumb/21/img/mLt.jpg";
  weir(t, {
    posts: [
      found("9", "Tesla", {
        text: "Two pics https://t.co/abc\n\nMore: https://t.co/def",
        media: [
          { type: "photo", url: pic + "?name=orig" },
          { type: "photo", url: "https://evil.example/a.jpg" },
        ],
        entities: {
          urls: ["https://x.com/a/status/1", "https://youtu.be/abc?si=1"],
        },
      }),
      found("8", "Tesla", {
        text: "Watch https://t.co/vid",
        media: [
          {
            type: "video",
            url: "https://video.twimg.com/a/3840x2160/b.mp4",
            previewImageUrl: thumb,
            durationMs: 59433,
          },
        ],
        quotedPost: found("7", "robotaxi", {
          text: "The future https://t.co/q",
        }),
      }),
      found("6", "Tesla", { text: "@you yes", inReplyToId: "5" }),
      found("4", "Tesla", { entities: { urls: ["javascript:alert(1)"] } }),
      found("3", "Tesla", { retweetedPost: found("2", "x") }),
      found("bad", "Tesla"),
      found("1", "a/b"),
    ],
  });
  const { posts } = (await (await request("/x?from=tesla", ...weirEnv)).json())
      .found.tesla,
    date = Date.parse("2027-01-01T00:45:13Z"),
    by = "Tesla";
  assert.deepEqual(posts, [
    {
      id: "9",
      by,
      date,
      text: "Two pics\n\nMore:",
      images: [pic],
      out: "https://youtu.be/abc?si=1",
    },
    {
      id: "8",
      by,
      date,
      text: "Watch",
      images: [thumb],
      video: "Video · 0:59",
      quote: { by: "robotaxi", text: "The future" },
    },
    { id: "6", by, date, text: "@you yes", reply: true },
    { id: "4", by, date, text: "Hello" },
  ]);
});
test("X stays inside Weir's free month and spreads it over the days", async (t) => {
  // 200 to start with, then an even share of the rest for each day.
  let asked = weir(t, { used: 250 });
  assert.equal((await request("/x?from=a,b,c", ...weirEnv)).status, 200);
  assert.equal(searched(asked)[0].body.limit, 8);
  t.mock.timers.reset();
  const spent = async (options) => {
    asked = weir(t, options);
    const r = await request("/x?from=a,b,c", ...weirEnv),
      body = await r.json();
    t.mock.timers.reset();
    assert.equal(searched(asked).length, 0);
    return [r.status, body.wait];
  };
  assert.deepEqual(await spent({ used: 258 }), [402, 72000]);
  // Anything bought is never touched, so a bill is impossible from here.
  assert.deepEqual(await spent({ usage: { tier: "t1" } }), [402, 72000]);
  assert.deepEqual(await spent({ usage: { freeGrant: null } }), [402, 72000]);
  // The last day may use what is left, and no more.
  asked = weir(t, { used: 1995 });
  t.mock.timers.setTime(Date.parse("2027-01-31T04:00Z"));
  await request("/x?from=a,b,c", ...weirEnv);
  assert.equal(searched(asked)[0].body.limit, 4);
});
test("X says when Weir left accounts out, is busy, or refuses the key", async (t) => {
  const many = Array.from({ length: 20 }, (_, i) =>
    found(String(i + 1), "IGN"),
  );
  weir(t, { posts: many, next: "more" });
  let r = await request("/x?from=IGN,gur,Tesla", ...weirEnv);
  assert.deepEqual(Object.keys((await r.json()).found), ["IGN"]);
  t.mock.timers.reset();
  weir(t, { posts: many.slice(0, 5), next: "more" });
  r = await request("/x?from=IGN,gur,Tesla", ...weirEnv);
  assert.deepEqual(Object.keys((await r.json()).found), [
    "IGN",
    "gur",
    "Tesla",
  ]);
  const answer = async (status, headers) => {
    t.mock.timers.reset();
    weir(t, { search: () => new Response("{}", { status, headers }) });
    const r = await request("/x?from=Tesla", ...weirEnv),
      { use, ...body } = await r.json();
    return [r.status, body];
  };
  assert.deepEqual(await answer(429, { "Retry-After": "7" }), [
    429,
    { wait: 7 },
  ]);
  assert.deepEqual(await answer(503), [429, { wait: 5 }]);
  assert.deepEqual(await answer(401), [424, { why: 3 }]);
  assert.deepEqual(await answer(402), [402, { wait: 72000 }]);
  assert.deepEqual(await answer(500), [502, {}]);
  // Without a key Weir is not asked at all.
  t.mock.timers.reset();
  const asked = weir(t);
  r = await request("/x?from=Tesla", ...secret);
  assert.deepEqual([r.status, await r.json()], [424, { why: 2 }]);
  assert.equal(asked.length, 0);
});
test("X asks Weir again when it only wants a second, without a new balance check", async (t) => {
  let turn = 0;
  const busy = () =>
      new Response("{}", { status: 429, headers: { "Retry-After": "1" } }),
    asked = weir(t, {
      search: () =>
        ++turn % 3
          ? busy()
          : Response.json({ data: [found("5", "Tesla")], meta: {} }),
    });
  let r = await request("/x?from=Tesla", ...weirEnv);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).found.Tesla.posts.length, 1);
  assert.equal(asked.length, 4);
  // It gives up after three, and the screen decides what comes next.
  t.mock.timers.reset();
  const again = weir(t, { search: busy });
  r = await request("/x?from=Tesla", ...weirEnv);
  assert.deepEqual([r.status, await r.json()], [429, { wait: 1 }]);
  assert.equal(again.length, 4);
});
