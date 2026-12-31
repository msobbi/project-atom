// Deterministic fault tests. Everything external is stubbed, so no provider is contacted.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright-core";
const origin = "https://atom.invalid",
  X = "https://platform.twitter.com",
  KEY = "local-test-only-key";
let browser, worker;
before(async () => {
  const code = execFileSync(process.execPath, ["pack.mjs"]);
  worker = (
    await import("data:text/javascript;base64," + code.toString("base64"))
  ).default;
  browser = await chromium.launch({ channel: "chrome" });
});
after(() => browser?.close());
const stories = (i, n = 16) =>
  Array.from({ length: n }, (_, k) => ({
    title: "Feed " + i + " story " + k,
    url: "https://www.theguardian.com/" + i + "/" + k,
    date: Date.parse("2026-12-30") - k * 60000 - i,
    summary: "Summary",
    source: i < 10 ? "The Guardian" : "BBC News",
  }));
// feeds(ids, call) returns {id: items|null}, or a promise that never settles.
async function atom(
  t,
  { store = {}, feeds, reddit, social = "<p>stub</p>", at = "13:42:00" } = {},
) {
  const context = await browser.newContext({
    viewport: { width: 1100, height: 660 },
    hasTouch: true,
    locale: "en-AU",
    timezoneId: "Australia/Sydney",
  });
  t.after(() => context.close());
  const page = await context.newPage(),
    log = { feeds: [], reddit: [], social: [], errors: [] };
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => log.errors.push(e.message));
  await page.clock.install({ time: new Date("2026-12-30T" + at + "+11:00") });
  await page.addInitScript((data) => {
    if (top !== window || sessionStorage.seeded) return;
    sessionStorage.seeded = 1;
    for (const k in data) localStorage.setItem("atom." + k, data[k]);
  }, store);
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      log.social.push(url.href);
      return route.fulfill({ contentType: "text/html", body: social });
    }
    if (url.pathname.startsWith("/feed")) {
      const ids = url.searchParams.get("i").split(",").map(Number);
      log.feeds.push(ids);
      const body = await feeds(ids, log.feeds.length);
      return route
        .fulfill({ json: url.pathname === "/feed" ? body[ids[0]] : body })
        .catch(() => {});
    }
    if (url.pathname === "/reddit" && reddit) {
      const q = Object.fromEntries(url.searchParams);
      log.reddit.push(q);
      const { status = 200, ...json } = await reddit(q, log.reddit.length);
      return route.fulfill({ status, json }).catch(() => {});
    }
    const r = await worker.fetch(new Request(url), {});
    return route.fulfill({
      status: r.status,
      headers: Object.fromEntries(r.headers),
      body: Buffer.from(await r.arrayBuffer()),
    });
  });
  const go = async (hash) => {
    await page.evaluate((h) => (location.hash = h), hash);
    await page.waitForSelector("body." + hash + " main > *");
  };
  await page.goto(origin + "/");
  return {
    page,
    log,
    go,
    context,
    // Quieter choices sit behind the three dots, so open those first.
    act: async (a) => {
      const it = page.locator('[data-act="' + a + '"]'),
        dots = page.locator('[data-act="wide"]');
      if (!(await it.isVisible()) && (await dots.count())) await dots.click();
      await it.click();
    },
    info: () => page.innerText("#info"),
    // Apps open on content. Return to the library, then choose an entry.
    play: async (n) => {
      await page.click('[data-act="close"]');
      log.social.length = 0;
      await page.clock.runFor(700);
      await page.click('[data-act="play' + n + '"]');
    },
  };
}
const all = (ids) => Object.fromEntries(ids.map((i) => [i, stories(i)]));
const settled = (page) =>
  page.waitForFunction(() =>
    /cached|unavailable/.test(document.querySelector("#info").textContent),
  );
const list = (app, ...urls) => ({ ["list." + app]: JSON.stringify(urls) });
// Behaves like TikTok's real player. Loaded with autoplay it starts muted and
// obeys commands. Loaded without, it stays silent and ignores them. Resuming a
// paused player mutes it once more, just after Atom has asked for sound.
const player = `<script>
  const p = (type, value) =>
    parent.postMessage({ "x-tiktok-player": true, type, value }, "*");
  let state = 0,
    refuse = false;
  if (/autoplay=1/.test(location)) {
    onmessage = (e) => {
      const t = e.data.type;
      if (t === "play") {
        refuse = true;
        p("onStateChange", (state = 1));
      }
      if (t === "pause") p("onStateChange", (state = 2));
      if (t === "unMute") {
        p("onMute", refuse);
        refuse = false;
      }
      if (t === "mute") p("onMute", true);
    };
    p("onPlayerReady");
    p("onMute", true);
    p("onStateChange", (state = 1));
  }
</script>`;
async function swipe(page, y = -200) {
  const box = await page.locator("#cover").boundingBox();
  const x = box.x + box.width / 2,
    from = box.y + box.height / 2;
  await page.mouse.move(x, from);
  await page.mouse.down();
  await page.mouse.move(x, from + y / 2);
  await page.mouse.move(x, from + y);
  await page.mouse.up();
}
const playingNow = (page) =>
  page.waitForFunction(
    () => document.querySelector("#loading")?.textContent === "Playing",
  );
const videoId = (page) =>
  page.evaluate(
    () => document.querySelector("#player iframe").src.match(/v1\/(\d+)/)[1],
  );
const tiktoks = Array.from({ length: 9 }, (_, i) => "671833539084509517" + i);

test("News opens on Today and loads only its ten feeds, two trips at a time", async (t) => {
  let active = 0,
    peak = 0;
  const { page, log, go } = await atom(t, {
    store: { key: JSON.stringify(KEY) },
    feeds: async (ids) => {
      peak = Math.max(peak, ++active);
      await new Promise((r) => setTimeout(r, 60));
      active--;
      return all(ids);
    },
  });
  await go("news");
  await settled(page);
  assert.deepEqual(
    log.feeds.flat().sort((a, b) => a - b),
    [13, 14, 15, 16, 17, 18, 19, 20, 21, 22],
  );
  assert.ok(log.feeds.length <= 3, log.feeds.length + " requests");
  assert.ok(peak <= 2, "peak " + peak);
  assert.deepEqual(await page.locator("#stories h2").allTextContents(), [
    "Breaking & latest",
    "Melbourne",
    "Sydney",
    "Technology",
  ]);
  assert.ok((await page.locator("#stories .line").count()) <= 20);
});
test("a stalled feed cannot lock News refresh", async (t) => {
  const { page, go, act, info } = await atom(t, {
    store: { key: JSON.stringify(KEY) },
    feeds: (ids, call) => (call === 1 ? new Promise(() => {}) : all(ids)),
  });
  await go("news");
  await page.waitForSelector("#stories .line");
  await page.clock.fastForward(30000);
  await settled(page);
  assert.match(await info(), /feeds? unavailable/);
  await act("refresh");
  await page.waitForFunction(() =>
    /^Showing cached/.test(document.querySelector("#info").textContent),
  );
});
test("leaving News keeps feeds that already arrived", async (t) => {
  const { page, go } = await atom(t, {
    store: { key: JSON.stringify(KEY) },
    feeds: (ids, call) => (call === 1 ? all(ids) : new Promise(() => {})),
  });
  await go("news");
  await page.waitForSelector("#stories .line");
  await go("home");
  const kept = await page.evaluate(() =>
    Object.keys(JSON.parse(localStorage.getItem("atom.cache") || "{}")),
  );
  assert.ok(kept.length >= 1, "nothing kept");
});
test("News pages stay bounded and usable offline", async (t) => {
  const { page, go, act, context, info, log } = await atom(t, {
    store: { key: JSON.stringify(KEY) },
    feeds: all,
  });
  await go("news");
  await settled(page);
  await act("wide");
  await act("filter:All");
  await page.waitForFunction(() =>
    /^Showing cached headlines • 23/.test(
      document.querySelector("#info").textContent,
    ),
  );
  await context.setOffline(true);
  const seen = new Set();
  for (;;) {
    const titles = await page.locator("#stories .line b").allTextContents();
    assert.ok(titles.length <= 20);
    titles.forEach((x) => seen.add(x));
    if (!(await page.locator('[data-act="more"]').count())) break;
    await act("more");
  }
  assert.equal(seen.size, 23 * 16);
  const before = log.feeds.length;
  await act("refresh");
  assert.match(await info(), /^Offline/);
  assert.equal(log.feeds.length, before);
  await go("home");
  await go("news");
  // The stub gives one technology source, which is capped at two stories.
  assert.equal(await page.locator("#stories .line").count(), 11);
  assert.deepEqual(log.errors, []);
});
test("rapid swipes load only the video you stop on", async (t) => {
  const { page, log, go } = await atom(t, {
    store: list("tiktok", ...tiktoks),
  });
  await go("tiktok");
  await page.waitForSelector("#cover");
  for (let i = 0; i < 7; i++) {
    await swipe(page);
    await page.clock.runFor(100);
  }
  await page.clock.runFor(1000);
  await page.waitForSelector("#player iframe");
  assert.equal(await page.locator("iframe").count(), 1);
  // Eight videos passed: the first, one immediate swipe, and the last.
  assert.ok(log.social.length <= 3, log.social.length + " players loaded");
  await go("home");
  assert.equal(page.frames().length, 1);
});
test("swiping up moves on at once and swiping down goes back", async (t) => {
  const { page, go } = await atom(t, {
    store: list("tiktok", ...tiktoks),
    social: player,
  });
  await go("tiktok");
  assert.equal(await page.locator('[data-act="next"]').count(), 0);
  const first = await videoId(page);
  await page.clock.runFor(700);
  await swipe(page);
  const second = await videoId(page);
  assert.notEqual(second, first);
  await page.clock.runFor(700);
  await swipe(page, 200);
  assert.equal(await videoId(page), first);
  await page.clock.runFor(700);
  await swipe(page, 200);
  assert.equal(await videoId(page), first, "nothing before the first");
  await page.clock.runFor(700);
  await swipe(page);
  assert.equal(await videoId(page), second);
});
test("the feed shuffles creators and repeats nothing until all are seen", async (t) => {
  const { page, go } = await atom(t);
  await go("tiktok");
  const who = [],
    seen = [];
  for (let i = 0; i < 40; i++) {
    who.push(await page.innerText("#who"));
    await page.clock.runFor(700);
    await page.waitForSelector("#player iframe");
    seen.push(await page.getAttribute("#player iframe", "src"));
    await swipe(page);
  }
  assert.equal(new Set(seen).size, 40);
  for (let i = 1; i < who.length; i++) assert.notEqual(who[i], who[i - 1]);
  assert.ok(new Set(who).size >= 8, new Set(who).size + " creators");
  await go("home");
  await go("tiktok");
  assert.ok(!seen.includes(await page.getAttribute("#player iframe", "src")));
  const small = await atom(t, {
    store: list("tiktok", ...tiktoks.slice(0, 3)),
  });
  await small.go("tiktok");
  const ids = [];
  for (let i = 0; i < 9; i++) {
    await small.page.clock.runFor(700);
    await small.page.waitForSelector("#player iframe");
    ids.push(await videoId(small.page));
    await swipe(small.page);
  }
  for (let i = 1; i < 9; i++) assert.notEqual(ids[i], ids[i - 1]);
  assert.equal(new Set(ids.slice(0, 3)).size, 3);
});
test("sound stays on from one video to the next", async (t) => {
  const { page, act } = await atom(t, { social: player });
  await page.click(".apps a:nth-child(1)");
  await playingNow(page);
  assert.equal(await page.innerText("#mute"), "Unmute");
  await act("mute");
  await page.waitForFunction(
    () => document.querySelector("#mute").textContent === "Mute",
  );
  await page.clock.runFor(1600);
  await page.waitForFunction(
    () => document.querySelectorAll("#player iframe").length === 2,
  );
  await page.waitForTimeout(200);
  await swipe(page);
  await playingNow(page);
  for (let i = 0; i < 6; i++) {
    await page.clock.runFor(300);
    await page.waitForTimeout(30);
  }
  await page.waitForFunction(
    () =>
      document.querySelector("#loading")?.textContent === "Playing" &&
      document.querySelector("#mute").textContent === "Mute",
  );
});
test("the next video is ready before the swipe, except in lighter modes", async (t) => {
  const { page, log } = await atom(t, { social: player });
  await page.click(".apps a:nth-child(1)");
  await playingNow(page);
  assert.equal(log.social.length, 1);
  await page.clock.runFor(1600);
  await page.waitForFunction(
    () => document.querySelectorAll("#player iframe").length === 2,
  );
  await page.waitForTimeout(200);
  assert.equal(log.social.length, 2);
  const waiting = page.frames().find((f) => f.url() === log.social[1]);
  assert.equal(await waiting.evaluate("state"), 2, "it waits paused");
  assert.equal(await page.innerText("#loading"), "Playing");
  await swipe(page);
  await playingNow(page);
  assert.equal(log.social.length, 2, "the waiting player was reused");
  assert.equal(await page.locator("#player iframe").count(), 1);
  assert.equal(await page.getAttribute("#player iframe", "src"), log.social[1]);
  const light = await atom(t, {
    social: player,
    store: { mode: '"Performance"' },
  });
  await light.page.click(".apps a:nth-child(1)");
  await playingNow(light.page);
  await light.page.clock.runFor(5000);
  assert.equal(await light.page.locator("#player iframe").count(), 1);
});
test("tapping the video pauses and resumes it", async (t) => {
  const { page } = await atom(t, { social: player });
  await page.click(".apps a:nth-child(1)");
  await playingNow(page);
  await page.click("#cover");
  await page.waitForFunction(
    () => document.querySelector("#loading")?.textContent === "Paused",
  );
  await page.click("#cover");
  await playingNow(page);
});
test("TikTok opens with sound on", async (t) => {
  const { page } = await atom(t, { social: player });
  await page.click(".apps a:nth-child(1)");
  await playingNow(page);
  for (let i = 0; i < 4; i++) {
    await page.clock.runFor(200);
    await page.waitForTimeout(30);
  }
  assert.equal(await page.innerText("#mute"), "Mute");
});
test("tapping a video that was refused sound turns it on", async (t) => {
  // The first request is refused, as in Safari. The one behind a tap is not.
  const { page } = await atom(t, {
    social: player.replace(
      'p("onMute", refuse);',
      'p("onMute", false); if (!window.asked) { window.asked = 1; p("onStateChange", (state = 2)); }',
    ),
  });
  await page.click(".apps a:nth-child(1)");
  await playingNow(page);
  for (let i = 0; i < 4; i++) {
    await page.clock.runFor(200);
    await page.waitForTimeout(30);
  }
  assert.match(await page.innerText("#loading"), /tap for sound/);
  await page.click("#cover");
  await page.waitForFunction(
    () => document.querySelector("#mute")?.textContent === "Mute",
  );
  assert.equal(await page.innerText("#loading"), "Playing");
  assert.equal(await page.innerText("#toggle"), "Pause");
  // With sound on, a tap pauses as usual.
  await page.click("#cover");
  await page.waitForFunction(
    () => document.querySelector("#loading")?.textContent === "Paused",
  );
});
test("a browser that refuses sound keeps playing, muted", async (t) => {
  // Safari pauses the video when a script turns its sound on.
  const { page, act } = await atom(t, {
    social: player.replace(
      'p("onMute", refuse);',
      'p("onMute", false); p("onStateChange", (state = 2));',
    ),
  });
  await page.click(".apps a:nth-child(1)");
  await playingNow(page);
  await act("mute");
  await page.waitForFunction(() =>
    /without sound/.test(document.querySelector("#loading")?.textContent),
  );
  assert.equal(await page.innerText("#mute"), "Unmute");
  assert.equal(await page.innerText("#toggle"), "Pause");
  await page.clock.runFor(700);
  await swipe(page);
  // The next video tries for sound again and must also keep playing.
  await page.waitForFunction(() =>
    /^Playing/.test(document.querySelector("#loading")?.textContent),
  );
  for (let i = 0; i < 6; i++) {
    await page.clock.runFor(200);
    await page.waitForTimeout(30);
  }
  assert.match(await page.innerText("#loading"), /^Playing without sound/);
  // A pause the driver asked for is still a pause.
  await act("toggle");
  await page.waitForFunction(
    () => document.querySelector("#loading")?.textContent === "Paused",
  );
});
test("a video opened without a tap starts at the first tap", async (t) => {
  const { context, page, log } = await atom(t, { social: player });
  await context.addInitScript(() => (location.hash = "tiktok"));
  await page.reload();
  await page.waitForSelector("#player iframe");
  assert.match(log.social[0], /autoplay=0/);
  await page.click("#cover");
  await page.clock.runFor(700);
  await playingNow(page);
  assert.equal(
    log.social[1],
    log.social[0].replace("autoplay=0", "autoplay=1"),
  );
});
test("a removed creator never appears in the feed", async (t) => {
  const { page, go } = await atom(t, {
    store: list(
      "tiktok",
      "https://www.tiktok.com/@carterpcs",
      "https://www.tiktok.com/@meimuks",
      "https://www.tiktok.com/@nobody.known",
    ),
  });
  await go("tiktok");
  for (let i = 0; i < 12; i++) {
    assert.match(await page.innerText("#who"), /^@(carterpcs|meimuks)$/);
    await page.clock.runFor(700);
    await swipe(page);
  }
});
test("the offline notice is not replaced by a slow-load notice", async (t) => {
  const { page, go, context, play } = await atom(t, {
    store: list("tiktok", ...tiktoks),
  });
  await go("tiktok");
  await context.setOffline(true);
  await play(0);
  await page.clock.fastForward(25000);
  assert.match(await page.innerText("#loading"), /^Offline/);
});
test("X shows an unavailable post only on word from the active X frame", async (t) => {
  const { page, go, play } = await atom(t, {
    store: list("x", "https://x.com/who/status/123456"),
    social: "<script>onmessage=e=>parent.postMessage(e.data,'*')</script>post",
  });
  await go("x");
  await play(0);
  const frame = page.locator("#player iframe");
  assert.ok((await frame.getAttribute("src")).startsWith(X + "/"));
  const sandbox = (await frame.getAttribute("sandbox")) || "";
  assert.match(sandbox, /allow-scripts/);
  assert.doesNotMatch(sandbox, /allow-top-navigation|allow-forms/);
  await page.waitForFunction(() =>
    /^Use Open/.test(document.querySelector("#loading")?.textContent),
  );
  const missing = { "twttr.embed": { method: "twttr.private.no_results" } };
  await page.evaluate((m) => postMessage(m, "*"), missing);
  await page.clock.runFor(200);
  assert.match(await page.innerText("#loading"), /^Use Open/, "spoofed");
  await page.evaluate(
    ([m, o]) =>
      document.querySelector("#player iframe").contentWindow.postMessage(m, o),
    [missing, X],
  );
  await page.waitForFunction(
    () =>
      document.querySelector("#loading")?.textContent ===
      "This post is unavailable.",
  );
  assert.equal(
    await page.locator('#player a:text("Open")').getAttribute("href"),
    "https://x.com/who/status/123456",
  );
});
test("full or damaged storage does not break any screen", async (t) => {
  const { page, go, log } = await atom(t, {
    store: { "list.tiktok": '["trunc', cache: "{", saved: "nope", mode: "" },
    feeds: all,
  });
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  for (const s of [
    "tiktok",
    "instagram",
    "x",
    "reddit",
    "news",
    "settings",
    "diagnostics",
  ]) {
    await go(s);
    assert.doesNotMatch(await page.innerText("main"), /Unable to open/, s);
  }
  await go("tiktok");
  await page.click('[data-act="close"]');
  const start = await page.locator(".entry").count();
  assert.ok(start > 0);
  await page.fill("#add input", "@someone");
  await page.click("#add button");
  await go("home");
  await go("tiktok");
  // The starting channels stand in for the damaged list, plus the new one.
  assert.equal(await page.locator(".entry").count(), start + 1);
  assert.deepEqual(log.errors, []);
});
test("a stalled network probe releases Diagnostics", async (t) => {
  const { page, go, act } = await atom(t);
  await page.route("**/probe**", () => {});
  await go("diagnostics");
  await act("run");
  await page
    .waitForFunction(
      () => /RAF intervals/.test(document.querySelector("#report").value),
      null,
      { timeout: 15000 },
    )
    .catch(() => page.clock.runFor(3000));
  await page.clock.fastForward(61000);
  await page.waitForFunction(() =>
    /^Checks finished/.test(document.querySelector("#status").textContent),
  );
  assert.match(
    await page.inputValue("#report"),
    /Network: failed or interrupted/,
  );
});
test("the X panel keeps its RC2 colour behind a light-scheme post", async (t) => {
  const { page, go, play } = await atom(t, {
    store: list("x", "https://x.com/who/status/123456"),
    social: "<!doctype html><p>post</p>",
  });
  await go("x");
  await play(0);
  await page.waitForFunction(() =>
    /^Use Open/.test(document.querySelector("#loading")?.textContent),
  );
  const box = await page.locator("#player iframe").boundingBox();
  const shot = await page.screenshot({
    clip: {
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
      width: 4,
      height: 4,
    },
  });
  const pixel = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = "data:image/png;base64," + src;
    await img.decode();
    const c = document.createElement("canvas").getContext("2d");
    c.drawImage(img, 0, 0);
    return [...c.getImageData(1, 1, 1, 1).data].slice(0, 3);
  }, shot.toString("base64"));
  assert.deepEqual(pixel, [8, 14, 22]);
});
test("city sections lead with stories about that city", async (t) => {
  const now = Date.parse("2026-12-30T13:00:00+11:00");
  const story = (title, age, n) => ({
    title,
    url: "https://www.theage.com.au/" + n,
    date: now - age * 3600000,
    summary: "",
    source: "The Age",
  });
  const { page, go } = await atom(t, {
    store: { key: JSON.stringify(KEY) },
    feeds: (ids) =>
      Object.fromEntries(
        ids.map((i) => [
          i,
          i === 16
            ? [
                story("A letter about Cuba", 1, 1),
                story("Melbourne trains return", 5, 2),
                story("Old Melbourne story", 80, 3),
              ]
            : [],
        ]),
      ),
  });
  await go("news");
  await settled(page);
  assert.deepEqual(
    await page
      .locator('#stories section:has-text("Melbourne trains") .line b')
      .allTextContents(),
    ["Melbourne trains return", "A letter about Cuba", "Old Melbourne story"],
  );
});
test("TikTok opens on a playing video and names its site to TikTok", async (t) => {
  const { page, log } = await atom(t);
  const referers = [];
  page.on("request", (r) => {
    if (r.url().includes("tiktok.com/player"))
      referers.push(r.headers().referer);
  });
  await page.click(".apps a:nth-child(1)");
  await page.waitForSelector(".viewing #player iframe");
  await page.waitForFunction(() => document.querySelector("iframe").src);
  await page.waitForTimeout(200);
  assert.equal(log.social.length, 1);
  assert.match(log.social[0], /\/player\/v1\/\d+\?autoplay=1/);
  assert.deepEqual(referers, [origin + "/"]);
  await page.click('#player a[href="#home"]');
  await page.waitForSelector(".apps");
  assert.equal(await page.locator("iframe").count(), 0);
});
test("a player joins the page only once it has its address", async (t) => {
  // Safari sends no referrer, so TikTok refuses to play, when an empty frame is
  // placed first and pointed at TikTok afterwards. Chrome does not show this.
  const { context, page } = await atom(t);
  await context.addInitScript(() => {
    window.placed = [];
    const append = Element.prototype.append;
    Element.prototype.append = function (...nodes) {
      for (const n of nodes)
        if (n.tagName === "IFRAME")
          window.placed.push([n.getAttribute("src"), n.referrerPolicy]);
      return append.apply(this, nodes);
    };
  });
  await page.reload();
  await page.click(".apps a:nth-child(1)");
  await page.waitForSelector("iframe[src]");
  await page.clock.runFor(700);
  await swipe(page);
  await page.waitForTimeout(300);
  const placed = await page.evaluate(() => window.placed);
  assert.equal(placed.length, 2);
  for (const [src, policy] of placed) {
    assert.match(src || "", /^https:\/\/www\.tiktok\.com\/player/);
    assert.equal(policy, "origin");
  }
});
test("nothing starts by itself without a tap, or in Data Saver", async (t) => {
  const quiet = await atom(t);
  // A fresh load straight into TikTok, as when it is the startup app.
  await quiet.context.addInitScript(() => (location.hash = "tiktok"));
  await quiet.page.reload();
  await quiet.page.waitForSelector("iframe");
  await quiet.page.waitForTimeout(300);
  assert.match(quiet.log.social[0], /autoplay=0/);
  const saver = await atom(t, { store: { mode: '"Data Saver"' } });
  await saver.page.click(".apps a:nth-child(1)");
  await saver.page.waitForSelector("#queue .entry");
  assert.equal(await saver.page.locator("iframe").count(), 0);
  assert.equal(saver.log.social.length, 0);
});
test("a finished video continues to the next one", async (t) => {
  const { page, log } = await atom(t, {
    store: list("tiktok", ...tiktoks.slice(0, 2)),
    social:
      "<script>setTimeout(()=>parent.postMessage({'x-tiktok-player':true,type:'onStateChange',value:0},'*'),300)</script>",
  });
  await page.click(".apps a:nth-child(1)");
  await page.clock.runFor(1000);
  for (let i = 0; i < 20 && log.social.length < 2; i++) {
    await page.clock.runFor(500);
    await page.waitForTimeout(50);
  }
  assert.ok(log.social.length >= 2);
  assert.notEqual(log.social[0], log.social[1]);
});
test("a removed channel stays removed", async (t) => {
  const { page, go, act } = await atom(t);
  await go("tiktok");
  await act("close");
  const count = await page.locator("#queue .entry").count();
  assert.ok(count >= 10 && count <= 24);
  for (let i = count; i; i--) await act("remove0");
  await go("home");
  await go("tiktok");
  assert.equal(await page.locator("iframe, #queue .entry").count(), 0);
  await act("suggest");
  assert.equal(await page.locator("#queue .entry").count(), count);
});
test("an unavailable video is skipped, without looping forever", async (t) => {
  const { page, log } = await atom(t, {
    store: list("tiktok", ...tiktoks.slice(0, 2)),
    social:
      "<script>setTimeout(()=>parent.postMessage({'x-tiktok-player':true,type:'onPlayerError',value:{errorCode:1001}},'*'),50)</script>",
  });
  await page.click(".apps a:nth-child(1)");
  for (let i = 0; i < 8; i++) {
    await page.clock.runFor(1000);
    await page.waitForTimeout(100);
  }
  assert.equal(log.social.length, 2);
  assert.match(await page.innerText("#loading"), /unavailable/);
});
test("a busy TikTok is explained and never retried by itself", async (t) => {
  const { page, log } = await atom(t, {
    store: list("tiktok", ...tiktoks.slice(0, 2)),
    social:
      "<script>setTimeout(()=>parent.postMessage({'x-tiktok-player':true,type:'onPlayerError',value:{errorCode:2005}},'*'),50)</script>",
  });
  await page.click(".apps a:nth-child(1)");
  await page.waitForFunction(() =>
    /busy/.test(document.querySelector("#loading")?.textContent),
  );
  await page.clock.runFor(5000);
  assert.equal(log.social.length, 1);
});
test("Instagram reopens where it was left", async (t) => {
  const { page, go, act } = await atom(t);
  await go("instagram");
  await act("next");
  await go("home");
  await go("instagram");
  assert.match(await page.innerText("aside small"), /· 2 \/ 4/);
});
test("several accounts can be added at once", async (t) => {
  const { page, go, act } = await atom(t, {
    store: { "list.instagram": "[]" },
  });
  await go("instagram");
  await page.fill("#add input", "@one, two\nthree  bad/link/here");
  await page.click("#add button");
  assert.equal(await page.locator("#queue .entry").count(), 3);
  assert.match(await page.innerText("#msg"), /bad\/link\/here/);
  assert.match(await page.innerText("#queue .entry >> nth=0"), /@one/);
});
test("Reddit starts with five communities", async (t) => {
  const { page, go, act, log } = await atom(t);
  await go("reddit");
  await act("library");
  const text = await page.innerText("#queue");
  for (const name of ["soccer", "apple", "psg", "movies", "teslaaustralia"])
    assert.ok(text.toLowerCase().includes("r/" + name), name);
  assert.equal(log.social.length, 0);
});
test("personal news topics load only when opened", async (t) => {
  const { page, go, act, log } = await atom(t, {
    store: { key: JSON.stringify(KEY) },
    feeds: (ids) => Object.fromEntries(ids.map((i) => [i, stories(i)])),
  });
  await go("news");
  await page.waitForFunction(() =>
    /Showing/.test(document.querySelector("#info").textContent),
  );
  assert.ok(log.feeds.flat().every((i) => i >= 13 && i <= 22));
  assert.equal(await page.locator("#stories section").count(), 4);
  log.feeds.length = 0;
  await act("filter:PSG");
  await page.waitForSelector("#stories .line");
  assert.deepEqual(log.feeds, [[25]]);
});
const face = (page) =>
  page.evaluate(() =>
    document.querySelector("#face time").textContent.replace(/\s/g, " "),
  );
for (const [at, shown] of [
  ["00:05:00", "12:05 am"],
  ["09:07:00", "9:07 am"],
  ["12:30:00", "12:30 pm"],
  ["13:42:00", "1:42 pm"],
  ["23:59:00", "11:59 pm"],
])
  test("the home clock shows " + at + " as " + shown, async (t) => {
    const { page } = await atom(t, { at });
    assert.equal(await face(page), shown);
  });
test("the clock turns over on the minute, repeatedly", async (t) => {
  const { page, go } = await atom(t, { at: "13:42:40" });
  assert.equal(await face(page), "1:42 pm");
  await page.clock.runFor(21000);
  assert.equal(await face(page), "1:43 pm");
  await page.clock.runFor(60000);
  assert.equal(await face(page), "1:44 pm");
  await go("settings");
  await page.clock.runFor(60000);
  assert.match(await page.innerText("header time"), /^1:45\spm$/);
});
test("the clock is right as soon as the screen wakes", async (t) => {
  const { page } = await atom(t, { at: "13:42:10" });
  const hide = (hidden) =>
    page.evaluate((h) => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => h,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await hide(true);
  await page.clock.runFor(305000);
  await hide(false);
  assert.equal(await face(page), "1:47 pm");
});

// Reddit posts as the Worker returns them.
const post = (r, k, more) => ({
  id: r.slice(0, 3) + k,
  slug: "a_post",
  r,
  title: r + " post " + k,
  by: "u/someone",
  date: Date.parse("2026-12-30T00:00:00Z") - k * 3600000,
  text: "Body of " + r + " " + k,
  ...more,
});
const posts = (r, n = 5, more) =>
  Array.from({ length: n }, (_, k) => post(r, k, more));
const unlocked = { key: JSON.stringify(KEY) };
const two = {
  ...unlocked,
  ...list(
    "reddit",
    "https://www.reddit.com/r/soccer/",
    "https://www.reddit.com/r/apple/",
  ),
};
const ready = (page) =>
  page.waitForFunction(() =>
    /^(Updated|Showing)/.test(document.querySelector("#info")?.textContent),
  );
// Requests are spaced out, so the clock has to move for the next to start.
const settle = async (page, log, n) => {
  for (let i = 0; i < 40 && log.reddit.length < n; i++) {
    await page.clock.runFor(500);
    await page.waitForTimeout(10);
  }
  assert.equal(log.reddit.length, n);
  await ready(page);
};
const titles = (page) => page.locator("#posts .line b").allInnerTexts();
test("Reddit opens on one feed mixed from every community", async (t) => {
  const { page, go, act, log } = await atom(t, {
    store: two,
    reddit: (q) => ({ posts: posts(q.r), wait: 9000 }),
  });
  await go("reddit");
  await settle(page, log, 2);
  assert.deepEqual(log.reddit, [
    { r: "soccer", sort: "hot" },
    { r: "apple", sort: "hot" },
  ]);
  assert.deepEqual((await titles(page)).slice(0, 4), [
    "soccer post 0",
    "apple post 0",
    "soccer post 1",
    "apple post 1",
  ]);
  await act("tab:apple");
  assert.ok((await titles(page)).every((s) => s.startsWith("apple")));
  // A current copy is never asked for twice.
  assert.equal(log.reddit.length, 2);
  assert.equal(log.social.length, 0);
  assert.deepEqual(log.errors, []);
});
test("Reddit spaces its requests and waits for the stated expiry", async (t) => {
  const { page, go, act, log } = await atom(t, {
    store: two,
    reddit: (q) => ({ posts: posts(q.r), wait: 9000 }),
  });
  await go("reddit");
  await page.waitForSelector("#posts .line");
  await page.waitForTimeout(150);
  assert.equal(log.reddit.length, 1);
  await settle(page, log, 2);
  await act("refresh");
  await go("home");
  await go("reddit");
  await page.clock.runFor(5000);
  await page.waitForTimeout(100);
  assert.equal(log.reddit.length, 2);
  await page.clock.runFor(9000000);
  await act("refresh");
  await settle(page, log, 4);
});
test("a Reddit post opens inside Atom with its photo, text and comments", async (t) => {
  const image = "https://preview.redd.it/a.jpeg?s=1";
  const { page, go, act, log } = await atom(t, {
    store: two,
    reddit: (q) =>
      q.id
        ? {
            comments: [
              { by: "u/other", date: 1, text: "<b>Nice</b>\nSecond line" },
            ],
            wait: 9000,
          }
        : {
            posts: posts(q.r, 3, { image, out: "https://example.com/story" }),
            wait: 9000,
          },
  });
  await go("reddit");
  await settle(page, log, 2);
  assert.equal(log.social.length, 0, "photos wait until a post is opened");
  await act("open:1");
  assert.match(
    await page.innerText(".story"),
    /apple post 0[\s\S]*Body of apple 0/,
  );
  assert.equal(await page.locator(".story img").getAttribute("src"), image);
  assert.equal(
    await page.locator('.story a:text("Article")').getAttribute("href"),
    "https://example.com/story",
  );
  assert.equal(
    await page.locator('.story a:text("Reddit")').getAttribute("href"),
    "https://www.reddit.com/r/apple/comments/app0/a_post/",
  );
  assert.equal(log.reddit.length, 2, "comments load only when asked for");
  await act("comments");
  await page.clock.runFor(2000);
  await page.waitForFunction(() =>
    /Nice/.test(document.querySelector("#comments").textContent),
  );
  assert.deepEqual(log.reddit[2], { r: "apple", id: "app0", slug: "a_post" });
  assert.match(await page.innerText("#comments"), /<b>Nice<\/b>/);
  await act("back");
  assert.equal(await page.locator(".story img").count(), 0);
  assert.equal((await titles(page)).length, 6);
  assert.deepEqual(log.errors, []);
});
test("a missing Reddit photo is explained, not left broken", async (t) => {
  const { page, go, act, log } = await atom(t, {
    store: two,
    reddit: (q) => ({
      posts: posts(q.r, 1, { image: "https://i.redd.it/gone.jpeg" }),
      wait: 9000,
    }),
  });
  await go("reddit");
  await settle(page, log, 2);
  await act("open:0");
  await page.waitForFunction(() =>
    /Photo unavailable/.test(document.querySelector(".story").textContent),
  );
  assert.equal(await page.locator(".story img").count(), 0);
});
test("Reddit keeps showing saved posts when its feed service fails", async (t) => {
  let down = false;
  const { page, go, act, log, context, info } = await atom(t, {
    store: two,
    reddit: (q) => (down ? { status: 502 } : { posts: posts(q.r), wait: 60 }),
  });
  await go("reddit");
  await settle(page, log, 2);
  down = true;
  await page.clock.runFor(120000);
  await act("refresh");
  await settle(page, log, 4);
  assert.match(await info(), /saved posts/i);
  assert.equal((await titles(page)).length, 10);
  await context.setOffline(true);
  await act("refresh");
  assert.match(await info(), /^Offline/);
  assert.equal((await titles(page)).length, 10);
});
test("Reddit stops asking when told to slow down", async (t) => {
  const { page, go, act, log, info } = await atom(t, {
    store: two,
    reddit: () => ({ status: 429, wait: 300 }),
  });
  await go("reddit");
  await page.waitForFunction(() =>
    /busy/.test(document.querySelector("#info").textContent),
  );
  await act("refresh");
  await page.clock.runFor(200000);
  await page.waitForTimeout(100);
  assert.equal(log.reddit.length, 1);
  assert.match(await info(), /busy/);
  await page.clock.runFor(110000);
  await act("refresh");
  await page.waitForTimeout(100);
  assert.equal(log.reddit.length, 2);
});
test("a community being prepared is tried again a few times only", async (t) => {
  let after = 1;
  const { page, go, act, log } = await atom(t, {
    store: { ...unlocked, ...list("reddit", "https://www.reddit.com/r/psg/") },
    reddit: (q, n) =>
      n > after
        ? { posts: posts(q.r), wait: 9000 }
        : { posts: [], wait: 4, preparing: true },
  });
  await go("reddit");
  await settle(page, log, 2);
  assert.equal((await titles(page)).length, 5);
  after = 99;
  await page.clock.runFor(9100000);
  await act("refresh");
  for (let i = 0; i < 30; i++) {
    await page.clock.runFor(2000);
    await page.waitForTimeout(5);
  }
  assert.ok(log.reddit.length <= 8, String(log.reddit.length));
  assert.equal((await titles(page)).length, 5, "saved posts stay");
});
test("Reddit asks for the access code, and communities still open without it", async (t) => {
  const { page, go, act, log } = await atom(t, {
    reddit: () => ({ status: 403 }),
  });
  await go("reddit");
  assert.ok(await page.locator("#access input").isVisible());
  assert.equal(log.reddit.length, 0);
  await page.fill("#access input", "wrong");
  await page.click("#access button");
  await page.waitForFunction(() =>
    /access code/.test(document.querySelector("#info").textContent),
  );
  assert.equal(log.reddit.length, 1);
  assert.ok(await page.locator("#access input").isVisible());
  await act("library");
  assert.equal(await page.locator("#queue .entry").count(), 5);
});
test("adding and removing communities changes the Reddit feed", async (t) => {
  const { page, go, act, log } = await atom(t, {
    store: two,
    reddit: (q) => ({ posts: posts(q.r), wait: 9000 }),
  });
  await go("reddit");
  await settle(page, log, 2);
  await act("library");
  await act("remove0");
  await page.fill("#add input", "r/movies");
  await page.click("#add button");
  await act("feed");
  await settle(page, log, 3);
  assert.equal(log.reddit[2].r, "movies");
  const seen = await titles(page);
  assert.ok(seen.some((s) => s.startsWith("movies")));
  assert.ok(!seen.some((s) => s.startsWith("soccer")));
});
test("Reddit pages stay bounded, and Data Saver waits to be asked", async (t) => {
  const { page, go, act, log } = await atom(t, {
    store: { ...two, mode: JSON.stringify("Data Saver") },
    reddit: (q) => ({
      posts: posts(q.r, 20, { image: "https://i.redd.it/a.jpeg" }),
      wait: 9000,
    }),
  });
  await go("reddit");
  await page.clock.runFor(5000);
  assert.equal(log.reddit.length, 0);
  await act("refresh");
  await settle(page, log, 2);
  assert.equal((await titles(page)).length, 8);
  const first = (await titles(page))[0];
  await act("more");
  assert.equal((await titles(page)).length, 8);
  assert.notEqual((await titles(page))[0], first);
  await act("prev");
  assert.equal((await titles(page))[0], first);
  await act("open:0");
  assert.equal(await page.locator(".story img").count(), 0);
  await act("photo");
  assert.equal(await page.locator(".story img").count(), 1);
});
test("leaving Reddit stops its requests", async (t) => {
  const { page, go, log } = await atom(t, {
    store: two,
    reddit: (q) => ({ posts: posts(q.r), wait: 9000 }),
  });
  await go("reddit");
  await page.waitForSelector("#posts .line");
  await go("home");
  await page.clock.runFor(20000);
  await page.waitForTimeout(100);
  assert.equal(log.reddit.length, 1);
  assert.deepEqual(log.errors, []);
});

test("a Reddit reader that cannot load leaves the library working", async (t) => {
  const { page, go, log } = await atom(t, { store: two });
  await page.route("**/reddit.js", (route) => route.abort());
  await go("reddit");
  await page.waitForSelector("#queue .entry");
  assert.equal(await page.locator("#queue .entry").count(), 2);
  assert.deepEqual(log.errors, []);
});

for (const app of ["news", "reddit"])
  test(
    app + " shows one row of words and headlines, nothing else",
    async (t) => {
      const { page, go, act, log } = await atom(t, {
        store: two,
        feeds: all,
        reddit: (q) => ({ posts: posts(q.r), wait: 9000 }),
      });
      await go(app);
      if (app === "news") await settled(page);
      else await settle(page, log, 2);
      const rows = () =>
        page.evaluate(() => {
          const list = document.querySelector("main .line").offsetTop;
          const tops = Array.from(document.querySelectorAll("main .bar *"))
            .filter((e) => e.offsetParent && /^(A|BUTTON)$/.test(e.tagName))
            .map((e) => e.getBoundingClientRect().top);
          return { list, one: new Set(tops).size };
        });
      const before = await rows();
      assert.equal(before.one, 1);
      // Headlines start near the top. The status speaks only when needed.
      assert.ok(before.list < 720 / 3, "list starts at " + before.list);
      assert.equal(await page.locator("#options").isVisible(), false);
      assert.equal(await page.locator("#info").isVisible(), false);
      await act("wide");
      assert.ok(await page.locator('[data-act="refresh"]').isVisible());
      await act("wide");
      assert.deepEqual(await rows(), before);
      assert.deepEqual(log.errors, []);
    },
  );
test("a News story opens alone, saves, and returns to the same place", async (t) => {
  const { page, go, act, log } = await atom(t, {
    store: { key: JSON.stringify(KEY) },
    feeds: all,
  });
  await go("news");
  await settled(page);
  await act("filter:PSG");
  await page.waitForFunction(
    () => document.querySelectorAll("#stories .line").length === 16,
  );
  await page.evaluate(() => scrollTo(0, 300));
  const at = await page.evaluate(() => scrollY),
    title = await page.locator('[data-act="open:6"] b').innerText();
  await page.evaluate(() =>
    document.querySelector('[data-act="open:6"]').click(),
  );
  assert.equal(await page.innerText(".story h2"), title);
  assert.equal(await page.locator("#stories .line").count(), 0);
  await act("save");
  assert.equal(await page.innerText('[data-act="save"]'), "Saved ✓");
  await act("back");
  assert.equal(await page.evaluate(() => scrollY), at);
  assert.equal(await page.locator("#stories .line.read").count(), 1);
  await act("filter:Saved");
  assert.deepEqual(await page.locator("#stories .line b").allInnerTexts(), [
    title,
  ]);
  assert.deepEqual(log.errors, []);
});
test("closing the News options clears a search", async (t) => {
  const { page, go, act } = await atom(t, {
    store: { key: JSON.stringify(KEY) },
    feeds: all,
  });
  await go("news");
  await settled(page);
  const count = () => page.locator("#stories .line").count();
  const full = await count();
  await act("wide");
  await page.fill("#query", "nothing matches this");
  await page.clock.runFor(200);
  assert.equal(await count(), 0);
  await act("wide");
  assert.equal(await count(), full);
});
