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
  {
    store = {},
    feeds,
    reddit,
    sports,
    x,
    weir,
    social = "<p>stub</p>",
    at = "13:42:00",
  } = {},
) {
  const context = await browser.newContext({
    viewport: { width: 1100, height: 660 },
    hasTouch: true,
    locale: "en-AU",
    timezoneId: "Australia/Sydney",
  });
  t.after(() => context.close());
  const page = await context.newPage(),
    log = {
      feeds: [],
      reddit: [],
      sports: [],
      x: [],
      weir: [],
      social: [],
      errors: [],
    };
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
      const body = typeof social === "string" ? social : social(url.href);
      return route.fulfill({
        contentType: /^<svg/.test(body) ? "image/svg+xml" : "text/html",
        body,
      });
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
    if (url.pathname === "/sports" && sports) {
      const q = Object.fromEntries(url.searchParams);
      log.sports.push(q);
      const { status = 200, ...json } = await sports(q, log.sports.length);
      return route.fulfill({ status, json }).catch(() => {});
    }
    // Weir is asked first. Without a stub it has no key, as on a fresh Worker.
    if (url.pathname === "/x" && url.searchParams.has("from")) {
      const q = Object.fromEntries(url.searchParams);
      log.weir.push(q);
      const { status = 200, ...json } = weir
        ? await weir(q, log.weir.length)
        : { status: 424, why: 2 };
      return route.fulfill({ status, json }).catch(() => {});
    }
    if (url.pathname === "/x" && x) {
      const name = url.searchParams.get("u");
      log.x.push(name);
      const { status = 200, ...json } = await x(name, log.x.length);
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
test("every quick flick counts, even while the next video waits to load", async (t) => {
  const { page, go } = await atom(t, { store: list("tiktok", ...tiktoks) });
  await go("tiktok");
  await page.waitForSelector("#player iframe");
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  let who = await page.innerText("#who");
  for (let i = 0; i < 6; i++) {
    await swipe(page);
    const next = await page.innerText("#who");
    assert.notEqual(next, who, "flick " + (i + 1) + " was ignored");
    who = next;
    await page.clock.runFor(100);
  }
});
test("rapid swipes load only the video you stop on", async (t) => {
  const { page, log, go } = await atom(t, {
    store: list("tiktok", ...tiktoks),
  });
  await go("tiktok");
  await page.waitForSelector("#cover");
  // Only the clock below moves time, so a busy computer cannot slow the swipes.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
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
  // Sound comes on by itself just after the start. Then off, and on again.
  const label = (text) =>
    page.waitForFunction(
      (text) => document.querySelector("#mute").textContent === text,
      text,
    );
  await label("Mute");
  await act("mute");
  await label("Unmute");
  await act("mute");
  await label("Mute");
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
  const { page, go, act } = await atom(t, {
    store: list("x", "https://x.com/who/status/123456"),
    social: "<script>onmessage=e=>parent.postMessage(e.data,'*')</script>post",
  });
  await go("x");
  await act("library");
  await page.click('[data-act="play0"]');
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
    "sports",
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
  const { page, go, act } = await atom(t, {
    store: list("x", "https://x.com/who/status/123456"),
    social: "<!doctype html><p>post</p>",
  });
  await go("x");
  await act("library");
  await page.click('[data-act="play0"]');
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
test("saved X posts still play one after another from Post links", async (t) => {
  const { page, go, act } = await atom(t, {
    store: list("x", ...[1, 2, 3, 4].map((n) => "https://x.com/a/status/" + n)),
  });
  await go("x");
  await act("library");
  assert.equal(await page.locator("iframe").count(), 0);
  await page.click('[data-act="play1"]');
  assert.match(await page.innerText("aside small"), /· 2 \/ 4/);
  await act("next");
  assert.match(await page.innerText("aside small"), /· 3 \/ 4/);
});
test("several accounts can be added at once", async (t) => {
  const { page, go, act } = await atom(t, { store: { "list.x": "[]" } });
  await go("x");
  await act("library");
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
    { r: "soccer", sort: "top" },
    { r: "apple", sort: "top" },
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
    // A real picture, as Atom takes away one that does not load.
    social: '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>',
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
    /not answering/.test(document.querySelector("#info").textContent),
  );
  await act("refresh");
  await page.clock.runFor(200000);
  await page.waitForTimeout(100);
  assert.equal(log.reddit.length, 1);
  assert.match(await info(), /not answering/);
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
    social: '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>',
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
test("RedListen's posts stay in order of votes, with its credit and true choices", async (t) => {
  const { page, go, act, log } = await atom(t, {
    store: two,
    reddit: (q) => ({ by: "RedListen", posts: posts(q.r, 3), wait: 10800 }),
  });
  await go("reddit");
  await settle(page, log, 2);
  await act("wide");
  const more = await page.innerText("#options");
  assert.match(more, /Hot\s*New\s*Top today/);
  assert.match(more, /Posts by RedListen ↗/);
  // Free requests are not spent again within three hours, even by Refresh.
  await page.clock.runFor(3600000);
  await act("refresh");
  await page.clock.runFor(5000);
  assert.equal(log.reddit.length, 2);
  assert.deepEqual(log.errors, []);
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
test("Reddit remembers when it was asked to wait, even after a reload", async (t) => {
  const { page, go, act, log, info } = await atom(t, {
    store: two,
    reddit: () => ({ status: 429, wait: 3600 }),
  });
  await go("reddit");
  const waiting = () =>
    page.waitForFunction(() =>
      /after \d+:\d\d\s?[ap]m/i.test(
        document.querySelector("#info")?.textContent,
      ),
    );
  await waiting();
  await page.reload();
  await waiting();
  await act("refresh");
  await page.waitForTimeout(100);
  assert.equal(log.reddit.length, 1, "asked again during the wait");
  await page.clock.runFor(3601000);
  await act("refresh");
  await page.waitForTimeout(100);
  assert.equal(log.reddit.length, 2);
  assert.match(await info(), /not answering/);
});
test("Reddit passes on its feed number and leaves a resting provider alone", async (t) => {
  const { page, go, act, log } = await atom(t, {
    store: { ...unlocked, ...list("reddit", "https://www.reddit.com/r/psg/") },
    reddit: (q, n) =>
      n === 1
        ? {
            posts: posts(q.r),
            wait: 1800,
            by: "NewsBlur",
            feed: 42,
            newest: true,
            holds: { "Open RSS": 7200 },
          }
        : { posts: posts(q.r), wait: 1800, by: "NewsBlur", feed: 42 },
  });
  await go("reddit");
  await settle(page, log, 1);
  // There are no votes here, so Hot and Top would be false choices.
  await act("wide");
  assert.equal(await page.locator('[data-act="sort:hot"]').count(), 0);
  assert.match(await page.innerText("#options"), /NewsBlur/);
  await act("wide");
  await act("open:0");
  assert.match(await page.innerText(".story"), /via NewsBlur/);
  await act("back");
  await page.reload();
  await page.clock.runFor(1801000);
  await act("refresh");
  await settle(page, log, 2);
  assert.equal(log.reddit[1].feed, "42");
  assert.equal(log.reddit[1].no, "Open RSS");
  await page.clock.runFor(7200000);
  await act("refresh");
  await settle(page, log, 3);
  assert.equal(log.reddit[2].no, undefined);
});
test("saved Reddit posts say when they were last updated", async (t) => {
  let down = false;
  const { page, go, act, log, context, info } = await atom(t, {
    at: "13:42:00",
    store: { ...unlocked, ...list("reddit", "https://www.reddit.com/r/psg/") },
    reddit: (q) =>
      down
        ? { status: 502, signedOut: true }
        : { posts: posts(q.r), wait: 60, by: "NewsBlur" },
  });
  await go("reddit");
  await settle(page, log, 1);
  assert.equal(await page.locator("#info").isVisible(), false);
  down = true;
  await page.clock.runFor(3600000);
  await act("refresh");
  await settle(page, log, 2);
  assert.match(await info(), /saved posts, last updated 1:42\spm/i);
  assert.match(await info(), /connect NewsBlur again/i);
  // A failed try must not make old posts look new.
  await page.clock.runFor(3600000);
  await act("refresh");
  await settle(page, log, 3);
  assert.match(await info(), /saved posts, last updated 1:42\spm/i);
  await context.setOffline(true);
  await act("refresh");
  assert.match(await info(), /^Offline.*last updated 1:42\spm/i);
  await page.clock.runFor(86400000);
  await act("refresh");
  assert.match(await info(), /last updated 30 Dec, 1:42\spm/i);
});
test("a wait kept by the earlier version holds Open RSS only", async (t) => {
  const until = Date.parse("2026-12-30T13:42:00+11:00") + 3600000;
  const { page, go, log } = await atom(t, {
    store: {
      ...unlocked,
      ...list("reddit", "https://www.reddit.com/r/psg/"),
      "reddit.hold": JSON.stringify(until),
    },
    reddit: (q) => ({ posts: posts(q.r), wait: 1800, by: "NewsBlur" }),
  });
  await go("reddit");
  await settle(page, log, 1);
  assert.equal(log.reddit[0].no, "Open RSS");
  assert.ok((await titles(page)).length);
});
test("the mixed Reddit feed is today's posts, and New is one tap away", async (t) => {
  const { page, go, act, log } = await atom(t, {
    store: two,
    reddit: (q) => ({
      posts: posts(q.r, 4).map((p, i) => ({
        ...p,
        date: Date.parse("2026-12-30T13:00:00+11:00") - i * 10 * 3600000,
      })),
      wait: 1800,
      by: "NewsBlur",
      feed: q.r === "soccer" ? 1 : 2,
      newest: true,
    }),
  });
  await go("reddit");
  await settle(page, log, 2);
  assert.equal(log.reddit[0].sort, "top");
  // One of the four posts in each community is older than a day.
  assert.equal((await titles(page)).length, 6);
  await act("tab:soccer");
  assert.equal((await titles(page)).length, 4);
  await act("wide");
  assert.deepEqual(await page.locator('[data-act^="sort:"]').allInnerTexts(), [
    "Today",
    "New",
  ]);
  await act("wide");
  await act("tab:");
  await act("sort:new");
  await settle(page, log, 4);
  assert.equal(log.reddit[2].feed, "1", "looked the feed up again");
  assert.equal((await titles(page)).length, 8);
  // Nothing from today: older posts are better than an empty page.
  await act("sort:top");
  await page.clock.runFor(3 * 86400000);
  await act("tab:");
  assert.ok((await titles(page)).length > 0);
});

// Sports: scores come from SportScore through the Worker, already trimmed.
const psg = "paris-saint-germain";
const at = (iso) => Date.parse(iso);
const game = (more = {}) => ({
  id: "lens1",
  h: "RC Lens",
  a: "Paris Saint Germain",
  hk: "rc-lens",
  ak: psg,
  s: "upcoming",
  t: "Not started",
  at: at("2026-12-30T19:45:00Z"),
  c: "french-ligue-1",
  cn: "French Ligue 1",
  ...more,
});
const club = (more = {}) => ({
  name: "Paris Saint Germain",
  country: "France",
  matches: [
    game({ at: at("2027-01-03T19:45:00Z") }),
    game({
      id: "old1",
      h: "Marseille",
      hk: "marseille",
      s: "finished",
      t: "Finished",
      hs: "1",
      as: "2",
      at: at("2026-12-20T18:45:00Z"),
    }),
  ],
  squad: [{ n: "Lucas Chevalier", p: "Goalkeeper" }],
  ...more,
});
const eleven = (side) =>
  ["G", "D", "D", "D", "D", "M", "M", "M", "F", "F", "F"].map((p, i) => ({
    n: side + " Player" + i,
    no: i + 1,
    p,
    ...(i === 3 && { c: true }),
  }));
const detail = (more = {}) => ({
  ...game({ s: "finished", t: "Finished", hs: "1", as: "2" }),
  round: "Round 15",
  venue: "Stade Bollaert-Delelis, Lens",
  referee: "A Referee",
  ht: "0–1",
  events: [
    { m: 12, k: "Goal", side: "away", n: "Ferrán Torres", sc: "0–1" },
    { m: 60, k: "Substitution", side: "home", in: "New Man", out: "Old Man" },
    { m: 71, k: "Yellow card", side: "home", n: "Some One" },
  ],
  stats: [{ l: "Ball Possession", h: "44%", a: "56%", p: 44 }],
  lineups: {
    h: { f: "4-3-3", xi: eleven("Lens"), subs: [{ n: "Bench One", no: 20 }] },
    a: { f: "4-3-3", xi: eleven("Paris"), subs: [] },
    sure: true,
  },
  ...more,
});
const answers =
  (over = {}) =>
  (q) => {
    for (const k in over) if (k in q) return over[k](q);
    if ("day" in q) return { matches: [] };
    if ("live" in q) return { matches: [] };
    if ("team" in q)
      return club(
        q.team === psg
          ? {}
          : { name: q.team === "rc-lens" ? "RC Lens" : "Liverpool" },
      );
    if ("match" in q) return detail();
    if ("table" in q)
      return {
        name: "French Ligue 1",
        groups: [
          {
            g: "",
            rows: [
              {
                n: 1,
                t: "Paris Saint Germain",
                k: psg,
                p: 14,
                w: 11,
                d: 2,
                l: 1,
                gd: 19,
                pts: 35,
                f: "WWWWW",
                z: "Champions League",
              },
              {
                n: 2,
                t: "RC Lens",
                k: "rc-lens",
                p: 14,
                w: 9,
                d: 2,
                l: 3,
                gd: 9,
                pts: 29,
                f: "WLWWD",
                z: "",
              },
            ],
          },
        ],
      };
    if ("scorers" in q)
      return {
        list: [{ n: "Esteban Lepaul", t: "Stade Rennais FC", v: 12, p: 11 }],
      };
    if ("h2h" in q)
      return {
        one: 16,
        two: 3,
        draws: 1,
        matches: [
          game({
            id: "h1",
            s: "finished",
            hs: "0",
            as: "3",
            at: at("2026-04-01T19:00:00Z"),
          }),
        ],
      };
    if ("find" in q) return { teams: [{ n: "Liverpool", k: "liverpool" }] };
    return { status: 400 };
  };
const sport = (over, store = {}) => ({
  store: { ...unlocked, ...store },
  sports: answers(over),
});
test("Sports takes Instagram's place in the dock", async (t) => {
  const { page, go, log } = await atom(t, sport());
  assert.deepEqual(await page.locator(".apps a").allInnerTexts(), [
    "TikTok",
    "Sports",
    "X",
    "Reddit",
    "News",
  ]);
  await page.click(".apps a:nth-child(2)");
  await page.waitForSelector("body.sports #view .club");
  assert.ok(!log.social.length, "asked another site");
  assert.deepEqual(log.errors, []);
});
test("Sports pins PSG, in Australian time with am and pm", async (t) => {
  const { page, go } = await atom(t, sport());
  await go("sports");
  await page.waitForSelector(".club");
  const text = await page.innerText(".club");
  // 19:45 UTC on 3 January is 6:45 am on the 4th in Sydney.
  assert.match(text, /RC Lens/);
  assert.match(text, /Mon,? 4 Jan/);
  assert.match(text, /6:45\sam/);
  assert.match(text, /Marseille/);
});
test("a day of scores covers the Australian day, not the UTC one", async (t) => {
  const { page, go, act, log } = await atom(
    t,
    sport({
      day: (q) => ({
        matches:
          +q.from === at("2026-12-29T13:00:00Z")
            ? [game({ at: at("2026-12-29T19:45:00Z") })]
            : [],
      }),
    }),
  );
  await go("sports");
  await page.waitForSelector(".match");
  const q = log.sports.find((q) => "day" in q);
  assert.equal(+q.from, at("2026-12-29T13:00:00Z"));
  assert.equal(+q.to, at("2026-12-30T13:00:00Z"));
  for (const c of [
    "uefa-champions-league",
    "french-ligue-1",
    "english-premier-league",
    "spanish-la-liga",
    "bundesliga",
    "italian-serie-a",
    "international-friendly",
    "afc-asian-cup",
  ])
    assert.ok(q.day.split(",").includes(c), c);
  assert.match(await page.innerText("#view"), /Today/);
  await act("day:1");
  await page.waitForFunction(() =>
    /No matches/.test(document.querySelector("#view").innerText),
  );
  assert.equal(
    +log.sports.filter((q) => "day" in q)[1].from,
    at("2026-12-30T13:00:00Z"),
  );
  assert.match(await page.innerText("#view"), /Tomorrow/);
});
test("live scores update while Sports is open and stop when it is left", async (t) => {
  let score = "0";
  const now = {
    s: "live",
    t: "1st half",
    min: "20",
    hs: "0",
    as: "0",
    at: at("2026-12-30T02:20:00Z"),
  };
  const { page, go, log } = await atom(
    t,
    sport({
      day: () => ({ matches: [game(now)] }),
      live: () => ({ matches: [game({ ...now, as: score, min: "31" })] }),
    }),
  );
  await go("sports");
  await page.waitForSelector("#day .match");
  const polls = () => log.sports.filter((q) => "live" in q).length;
  score = "1";
  await page.clock.runFor(61000);
  await page.waitForFunction(
    () =>
      /31/.test(document.querySelector("#day .match").innerText) &&
      /1/.test(document.querySelector("#day .match .score").innerText),
  );
  const seen = polls();
  assert.ok(seen >= 1 && seen <= 2, seen + " polls in a minute");
  await go("home");
  await page.clock.runFor(300000);
  assert.equal(polls(), seen, "kept asking after leaving");
  await go("sports");
  await page.waitForSelector("#day .match");
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      value: true,
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const before = polls();
  await page.clock.runFor(300000);
  assert.equal(polls(), before, "kept asking while hidden");
});
test("a day with nothing on does not poll", async (t) => {
  const { page, go, log } = await atom(t, sport());
  await go("sports");
  await page.waitForSelector(".club");
  const before = log.sports.length;
  await page.clock.runFor(600000);
  assert.equal(log.sports.length, before);
});
test("the match centre shows events, statistics and line-ups", async (t) => {
  const { page, go, act, log } = await atom(
    t,
    sport({
      day: () => ({
        matches: [game({ s: "finished", t: "Finished", hs: "1", as: "2" })],
      }),
    }),
  );
  await go("sports");
  await page.click(".match");
  await page.waitForSelector(".event");
  let text = await page.innerText("#view");
  for (const part of [
    /Ferrán Torres/,
    /0–1/,
    /New Man/,
    /Old Man/,
    /Yellow card/,
    /Possession/i,
    /44%/,
    /56%/,
    /Round 15/,
    /Stade Bollaert/,
    /A Referee/,
  ])
    assert.match(text, part);
  await act("part:lineups");
  assert.equal(await page.locator(".pitch .man").count(), 22);
  text = await page.innerText("#view");
  assert.match(text, /4-3-3/);
  assert.match(text, /Bench One/);
  // Each line is SportScore's. The exact spot is not known, and that is said.
  assert.match(text, /exact spot/);
  const x = await page
    .locator(".pitch .man")
    .evaluateAll((all) =>
      all.map((m) => Math.round(m.getBoundingClientRect().left)),
    );
  assert.ok(
    x[0] < x[1] && x[1] < x[5] && x[5] < x[8] && x[8] < x[11 + 8],
    x.join(),
  );
  await act("part:h2h");
  await page.waitForSelector(".match");
  assert.match(await page.innerText("#view"), /16/);
  assert.equal(log.sports.filter((q) => "h2h" in q).length, 1);
  await act("back");
  await page.waitForSelector(".club");
  assert.deepEqual(log.errors, []);
});
test("on the pitch each name sits under its shirt number", async (t) => {
  const { page, go, act } = await atom(
    t,
    sport({ day: () => ({ matches: [game()] }) }),
  );
  await go("sports");
  await page.click("#day .match");
  await page.waitForSelector(".event");
  await act("part:lineups");
  const tall = await page
    .locator(".man")
    .evaluateAll((all) => all.map((m) => m.getBoundingClientRect().height));
  assert.ok(Math.max(...tall) < 80, tall.join());
});
test("SportScore's credit is on screen without scrolling", async (t) => {
  const { page, go } = await atom(
    t,
    sport({
      day: () => ({
        matches: Array.from({ length: 20 }, (_, i) => game({ id: "m" + i })),
      }),
    }),
  );
  await go("sports");
  await page.waitForSelector(".club");
  const box = await page.locator(".credit a").boundingBox();
  assert.ok(
    box.y + box.height <= page.viewportSize().height && box.height >= 44,
    JSON.stringify(box),
  );
});
test("missing match details are said, never made up", async (t) => {
  const { page, go, act } = await atom(
    t,
    sport({
      day: () => ({ matches: [game()] }),
      match: () =>
        detail({
          s: "upcoming",
          t: "Not started",
          hs: undefined,
          as: undefined,
          ht: "",
          events: [],
          stats: [],
          lineups: null,
        }),
    }),
  );
  await go("sports");
  await page.click(".match");
  await page.waitForFunction(() =>
    /not started/i.test(document.querySelector("#view").innerText),
  );
  assert.doesNotMatch(await page.innerText("#view"), /0\s*–\s*0/);
  await act("part:lineups");
  assert.match(await page.innerText("#view"), /No line-ups yet/);
  assert.equal(await page.locator(".man").count(), 0);
});
test("spoiler-free hides every score until it is asked for", async (t) => {
  const played = game({ s: "finished", t: "Finished", hs: "1", as: "7" });
  const { page, go, act } = await atom(
    t,
    sport({
      day: () => ({ matches: [played] }),
      match: () => detail({ hs: "1", as: "7" }),
    }),
  );
  await go("sports");
  await page.waitForSelector(".match");
  await act("hide");
  assert.doesNotMatch(await page.innerText("#view"), /7/);
  assert.doesNotMatch(await page.innerText(".club"), /1\s*–\s*2/);
  await page.locator("#day .match").click();
  await page.waitForSelector('[data-act="reveal"]');
  assert.doesNotMatch(await page.innerText("#view"), /7|Ferrán/);
  await act("reveal");
  assert.match(await page.innerText("#view"), /7/);
  await page.reload();
  await page.waitForSelector("#day .match");
  assert.doesNotMatch(
    await page.innerText("#day"),
    /7/,
    "forgotten after a reload",
  );
  await act("tab:tables");
  assert.match(await page.innerText("#view"), /give away/i);
  assert.equal(await page.locator("tr").count(), 0);
});
test("tables, scorers and clubs", async (t) => {
  const { page, go, act, log } = await atom(t, sport());
  await go("sports");
  await act("tab:tables");
  await page.waitForSelector("tbody tr");
  assert.ok(
    log.sports.some((q) => q.table === "french-ligue-1"),
    "PSG's league first",
  );
  await page.waitForFunction(() =>
    /Lepaul/.test(document.querySelector("#view").innerText),
  );
  assert.match(
    await page.innerText("tbody tr >> nth=0"),
    /Paris Saint Germain/,
  );
  await page.click('tbody tr >> nth=1 >> [data-act^="team"]');
  await page.waitForFunction(() =>
    /Chevalier/.test(document.querySelector("#view").innerText),
  );
  assert.equal(log.sports.at(-1).team, "rc-lens");
  await act("follow");
  await act("back");
  await act("tab:clubs");
  await page.waitForFunction(() =>
    /RC Lens/.test(document.querySelector("#view").innerText),
  );
  await page.fill("#find input", "liver");
  await page.click("#find button");
  await page.click('[data-act="team:liverpool"]');
  await page.waitForSelector('[data-act="follow"]');
  await page.reload();
  await act("tab:clubs");
  assert.match(await page.innerText("#view"), /RC Lens|rc-lens/);
});
test("SportScore is credited with a real link on every Sports view", async (t) => {
  const { page, go, act } = await atom(
    t,
    sport({ day: () => ({ matches: [game()] }) }),
  );
  await go("sports");
  await page.waitForSelector(".match");
  const credit = async () => {
    const a = page.locator('a[href="https://sportscore.com/"]');
    assert.equal(await a.count(), 1);
    assert.equal(await a.innerText(), "Powered by SportScore");
    assert.ok(await a.isVisible());
  };
  await credit();
  await page.click(".match");
  await page.waitForSelector(".event");
  await credit();
  await act("back");
  for (const tab of ["tables", "clubs"]) {
    await act("tab:" + tab);
    await credit();
  }
});
test("Sports keeps the last scores when offline or told to wait", async (t) => {
  let down = false;
  const good = answers({
    day: () => ({
      matches: [game({ s: "finished", t: "Finished", hs: "1", as: "2" })],
    }),
  });
  const { page, go, info, log } = await atom(t, {
    store: unlocked,
    sports: (q) => (down ? { status: 429, wait: 900 } : good(q)),
  });
  await go("sports");
  await page.waitForSelector("#day .match");
  down = true;
  await page.clock.runFor(120000);
  await page.reload();
  await page.waitForFunction(() =>
    /last updated 1:42\spm/i.test(document.querySelector("#info")?.textContent),
  );
  assert.equal(await page.locator("#day .match").count(), 1);
  const asked = log.sports.length;
  await go("home");
  await go("sports");
  await page.clock.runFor(60000);
  assert.equal(log.sports.length, asked, "asked again during the wait");
});
test("a match opens Reddit's discussion and comes back to the match", async (t) => {
  const post = (r, id, title) => ({
    id,
    r,
    title,
    by: "u/a",
    date: at("2026-12-30T01:00:00Z"),
    slug: "x",
    text: "Body",
  });
  const { page, go, act, log } = await atom(t, {
    ...sport({ day: () => ({ matches: [game()] }) }),
    reddit: (q) => ({
      by: "NewsBlur",
      wait: 900,
      posts:
        q.r === "soccer"
          ? [
              post(
                "soccer",
                "aa1",
                "Match Thread: RC Lens vs Paris Saint-Germain",
              ),
              post("soccer", "aa2", "Chelsea sign a striker"),
            ]
          : [post("psg", "bb1", "PSG squad for Lens")],
    }),
  });
  await go("sports");
  await page.click(".match");
  await page.waitForSelector('[data-act="part:talk"]');
  assert.equal(log.reddit.length, 0, "Reddit asked before it was wanted");
  await act("part:talk");
  await page.waitForFunction(() =>
    /squad for Lens/.test(document.querySelector("#view").innerText),
  );
  assert.doesNotMatch(await page.innerText("#view"), /Chelsea/);
  await page.click(".line >> nth=0");
  await page.waitForSelector("body.reddit .story");
  assert.match(await page.innerText(".story"), /Match Thread/);
  await act("back");
  await page.waitForSelector("body.sports #view");
  await page.waitForFunction(() =>
    /squad for Lens/.test(document.querySelector("#view").innerText),
  );
  assert.deepEqual(log.errors, []);
});
test("other sports use the same screen", async (t) => {
  const { page, go, act, log } = await atom(
    t,
    sport({
      day: (q) => ({
        matches:
          q.sport === "cricket"
            ? [
                game({
                  id: "",
                  slug: "sixers-vs-heat",
                  h: "Sydney Sixers",
                  a: "Brisbane Heat",
                  hs: "169/7",
                  as: "142/6",
                  s: "finished",
                  t: "Finished",
                  r: "Sydney Sixers won by 27 runs",
                  cn: "Big Bash League",
                }),
              ]
            : [],
      }),
    }),
  );
  await go("sports");
  await act("sport:cricket");
  await page.waitForSelector("#day .match");
  assert.match(await page.innerText("#day"), /169\/7/);
  assert.match(await page.innerText("#day"), /won by 27 runs/);
  assert.equal(
    await page.locator(".club").count(),
    0,
    "a football club under cricket",
  );
  await page.reload();
  await page.waitForSelector("#day .match");
  assert.equal(log.sports.at(-1).sport, "cricket");
});
test("Sports opens with no access code", async (t) => {
  const { page, go, log } = await atom(t, {
    sports: answers({ day: () => ({ matches: [game()] }) }),
  });
  await go("sports");
  await page.waitForSelector("#view .match");
  assert.equal(await page.locator("#access").count(), 0);
  assert.ok(log.sports.length > 0);
  // Its Reddit posts still need the code, and say so instead of blaming Reddit.
  await page.click("#view .match");
  await page.click('[data-act="part:talk"]');
  await page.waitForFunction(() =>
    /access code in Reddit/.test(document.querySelector("#view").textContent),
  );
  assert.equal(log.reddit.length, 0);
  assert.deepEqual(log.errors, []);
});
test("another game between the same teams is never shown as this one", async (t) => {
  const one = {
    id: "",
    slug: "a-vs-b",
    h: "South Africa",
    a: "India",
    hs: "179/6",
    as: "150/9",
    s: "finished",
    t: "Finished",
    cn: "T20 Series",
  };
  const { page, go, act } = await atom(
    t,
    sport(
      {
        day: () => ({
          matches: [game({ ...one, at: at("2026-12-30T01:00:00Z") })],
        }),
        match: () =>
          detail({
            ...one,
            hs: "136/3",
            as: "134/7",
            r: "won by 7 wickets",
            at: at("2026-12-29T01:00:00Z"),
          }),
      },
      { "sports.sport": '"cricket"' },
    ),
  );
  await go("sports");
  await page.click("#day .match");
  await page.waitForFunction(() =>
    /no details for this exact game/.test(
      document.querySelector("#view").innerText,
    ),
  );
  const text = await page.innerText("#view");
  assert.match(text, /179\/6/);
  assert.doesNotMatch(text, /136\/3|7 wickets/);
});
// Atom For You
const only = (...on) => ({ interests: JSON.stringify(on) });
test("the feed says it is Atom's, and the real For You is one tap away", async (t) => {
  const { page, go } = await atom(t, { social: player });
  await go("tiktok");
  await page.waitForSelector("#player iframe");
  const text = await page.innerText("aside");
  assert.match(text, /Atom For You/);
  assert.match(text, /not TikTok/);
  assert.equal(
    await page.locator('aside a[href="https://www.tiktok.com/foryou"]').count(),
    1,
  );
});
test("signing in to TikTok only ever happens on TikTok", async (t) => {
  const { page, go, act } = await atom(t);
  await go("tiktok");
  await act("close");
  assert.equal(
    await page.locator('a[href="https://www.tiktok.com/login/qrcode"]').count(),
    1,
  );
  assert.equal(await page.locator("main input[type=password]").count(), 0);
});
test("interests decide what Atom For You plays, and are remembered", async (t) => {
  const { page, go, act } = await atom(t, {
    social: player,
    store: { "list.tiktok": "[]", ...only("Tesla") },
  });
  await go("tiktok");
  await page.waitForSelector("#player iframe");
  for (let i = 0; i < 5; i++) {
    assert.equal(await page.innerText("#who"), "@teslaxplored");
    await swipe(page);
    await page.clock.runFor(700);
  }
  await act("close");
  await act("like:Tesla");
  await act("like:PSG");
  await page.reload();
  await page.waitForSelector("#player iframe");
  assert.equal(await page.innerText("#who"), "@psg");
});
test("with every interest off, only your own channels play", async (t) => {
  const { page, go } = await atom(t, {
    social: player,
    store: { ...only(), ...list("tiktok", "@sydneyfoodboy") },
  });
  await go("tiktok");
  await page.waitForSelector("#player iframe");
  for (let i = 0; i < 4; i++) {
    assert.equal(await page.innerText("#who"), "@sydneyfoodboy");
    await swipe(page);
    await page.clock.runFor(700);
  }
});
test("likes and saves stay on this device and can be undone", async (t) => {
  const { page, go, act } = await atom(t, {
    social: player,
    store: { "list.tiktok": "[]", ...only("PSG") },
  });
  await go("tiktok");
  await page.waitForSelector("#player iframe");
  const src = await page.getAttribute("#player iframe", "src");
  await act("heart");
  await act("keep");
  assert.equal(await page.innerText('[data-act="heart"]'), "Liked");
  const stored = JSON.parse(
    await page.evaluate(() => localStorage["atom.taste"]),
  );
  assert.equal(stored.likes[0].who, "@psg");
  await act("heart");
  assert.equal(await page.innerText('[data-act="heart"]'), "Like");
  await page.reload();
  await page.waitForSelector("#player iframe");
  await act("close");
  await act("saved");
  await page.waitForSelector("#player iframe");
  assert.equal(
    (await page.getAttribute("#player iframe", "src")).split("?")[0],
    src.split("?")[0],
  );
});
test("if Atom's picks cannot load, your own videos still play", async (t) => {
  const { page, go, context } = await atom(t, {
    social: player,
    store: list(
      "tiktok",
      "https://www.tiktok.com/@a/video/7724966350768353010",
    ),
  });
  await context.route("**/foryou.js", (r) => r.abort());
  await go("tiktok");
  await page.waitForSelector("#player iframe");
  assert.match(
    await page.getAttribute("#player iframe", "src"),
    /7724966350768353010/,
  );
});
// X, drawn by Atom from chosen accounts. Nothing here contacts X or Open RSS.
const hour = 3600000,
  noon = Date.parse("2026-12-30T00:00:00Z");
const said = (by, k, more) => ({
  id: String(1000 + k) + by.length,
  by,
  date: noon - k * hour - by.length * 60000,
  text: by + " says " + k,
  ...more,
});
const says = (by, n = 4, more) => ({
  posts: Array.from({ length: n }, (_, k) => said(by, k, more)),
  name: by + " Name",
  bio: "About " + by,
  wait: 21600,
});
const pair = {
  ...unlocked,
  "x.groups": JSON.stringify({ PSG: ["PSG_English"], Apple: ["gur"] }),
};
const settleX = async (page, log, n) => {
  for (let i = 0; i < 60 && log.x.length < n; i++) {
    await page.clock.runFor(500);
    await page.waitForTimeout(10);
  }
  assert.equal(log.x.length, n);
  await page.waitForFunction(
    () => !/^Loading/.test(document.querySelector("#info").textContent),
  );
};
test("X opens on one feed, newest first, and says it is not For You", async (t) => {
  const { page, log, go, act } = await atom(t, {
    store: pair,
    x: (n) => says(n),
  });
  await go("x");
  await settleX(page, log, 2);
  assert.deepEqual(log.x, ["PSG_English", "gur"]);
  assert.deepEqual((await titles(page)).slice(0, 4), [
    "gur says 0",
    "PSG_English says 0",
    "gur says 1",
    "PSG_English says 1",
  ]);
  assert.match(await page.innerText("#posts"), /Not X’s For You/);
  await act("tab:Apple");
  assert.ok((await titles(page)).every((s) => s.startsWith("gur")));
  // A current copy is never asked for twice, even when told to refresh.
  await act("refresh");
  assert.match(
    await page.innerText("#info"),
    /nothing newer until about .*(am|pm)/,
  );
  await go("home");
  await go("x");
  await page.clock.runFor(5000);
  assert.equal(log.x.length, 2);
  assert.equal(log.social.length, 0, "X itself was contacted");
  assert.deepEqual(log.errors, []);
});
test("X spaces its requests and stops when it is closed", async (t) => {
  const { page, log, go } = await atom(t, { store: pair, x: (n) => says(n) });
  await go("x");
  await page.waitForFunction(() => document.querySelector("#posts .line"));
  assert.equal(log.x.length, 1);
  await go("home");
  await page.clock.runFor(20000);
  await page.waitForTimeout(100);
  assert.equal(log.x.length, 1);
  assert.deepEqual(log.errors, []);
});
test("an X post opens alone with its photos, saves, and returns to its place", async (t) => {
  const pics = [1, 2, 3].map(
    (n) => "https://pbs.twimg.com/media/A" + n + ".jpg",
  );
  const { page, log, go, act } = await atom(t, {
    store: pair,
    x: (n) => says(n, 12, { images: pics }),
  });
  await go("x");
  await settleX(page, log, 2);
  assert.equal(log.social.length, 0, "photos loaded before they were wanted");
  await page.evaluate(() => scrollTo(0, 250));
  const at = await page.evaluate(() => scrollY);
  await page.evaluate(() =>
    document.querySelector('[data-act="open:3"]').click(),
  );
  assert.equal(await page.innerText(".story h2"), "PSG_English Name");
  await page.waitForFunction(() => !document.querySelector(".story img"));
  assert.deepEqual(log.social, [pics[0] + "?name=small"]);
  assert.match(await page.innerText("#body"), /Photo unavailable here/);
  await act("photo:1");
  await page.waitForTimeout(100);
  assert.equal(log.social.length, 3);
  await act("save");
  assert.equal(await page.innerText('[data-act="save"]'), "Saved ✓");
  await act("back");
  assert.equal(await page.evaluate(() => scrollY), at);
  await act("tab:Saved");
  assert.deepEqual(await titles(page), ["PSG_English says 1"]);
  assert.deepEqual(log.errors, []);
});
test("a full X post is X's own frame, sized by X, and gone when left", async (t) => {
  const { page, log, go, act } = await atom(t, {
    store: pair,
    x: (n) => says(n, 2, { more: true }),
    social: "<script>onmessage=e=>parent.postMessage(e.data,'*')</script>post",
  });
  await go("x");
  await settleX(page, log, 2);
  await act("open:0");
  assert.equal(await page.locator("iframe").count(), 0);
  await act("full");
  const frame = page.locator("#body iframe");
  await page.waitForFunction(
    () => !document.querySelector("#loading").textContent,
  );
  assert.ok(
    (await frame.getAttribute("src")).startsWith(X + "/embed/Tweet.html?"),
  );
  assert.doesNotMatch(
    await frame.getAttribute("sandbox"),
    /top-navigation|forms/,
  );
  const size = {
    "twttr.embed": {
      method: "twttr.private.resize",
      params: [{ height: 612 }],
    },
  };
  const height = () =>
    page.evaluate(() => document.querySelector("#body iframe").style.height);
  // Only X's frame may set the size.
  await page.evaluate((m) => postMessage(m, "*"), size);
  await page.waitForTimeout(50);
  assert.equal(await height(), "420px");
  await page.evaluate(
    ([m, o]) =>
      document.querySelector("#body iframe").contentWindow.postMessage(m, o),
    [size, X],
  );
  await page.waitForFunction(
    () => document.querySelector("#body iframe").style.height === "612px",
  );
  await act("back");
  assert.equal(await page.locator("iframe").count(), 0);
  assert.ok((await titles(page)).length);
  assert.deepEqual(log.errors, []);
});
test("X keeps saved posts, dated, when Open RSS cannot answer", async (t) => {
  let down = false;
  const { page, log, go, act } = await atom(t, {
    store: pair,
    x: (n) => (down ? { status: 429, wait: 3600 } : { ...says(n), wait: 900 }),
  });
  await go("x");
  await settleX(page, log, 2);
  down = true;
  await go("home");
  await page.clock.fastForward(1000000);
  await go("x");
  await settleX(page, log, 3);
  assert.match(
    await page.innerText("#info"),
    /asked Atom to wait until .*(am|pm).*last updated/,
  );
  assert.equal((await titles(page)).length, 8);
  // The wait survives a reload.
  await page.reload();
  await page.waitForSelector("#posts .line");
  await page.clock.runFor(5000);
  assert.equal(log.x.length, 3);
  assert.deepEqual(log.errors, []);
});
test("X names the accounts that failed, and the rest still show", async (t) => {
  const { page, log, go } = await atom(t, {
    store: {
      ...unlocked,
      "x.groups": JSON.stringify({ A: ["good", "locked", "gone", "broken"] }),
    },
    x: (n) =>
      ({
        locked: { status: 424 },
        gone: { status: 404 },
        broken: { status: 502 },
      })[n] || says(n),
  });
  await go("x");
  await settleX(page, log, 4);
  const info = await page.innerText("#info");
  assert.match(info, /Unavailable now: @broken/);
  assert.match(info, /Needs the Open RSS token: @locked/);
  assert.match(info, /Not found: @gone/);
  assert.equal((await titles(page)).length, 4);
});
test("X hides spoilers and replies until asked", async (t) => {
  const { page, log, go, act } = await atom(t, {
    store: pair,
    x: (n) => ({
      ...says(n, 0),
      posts:
        n === "gur"
          ? [
              said(n, 0, { text: "@you maybe", reply: true }),
              said(n, 1, { text: "Dune twist explained" }),
            ]
          : [
              said(n, 0, { text: "Full time in Lens: 2️⃣-1️⃣" }),
              said(n, 1, { text: "Training at 6:45 pm" }),
            ],
    }),
  });
  await go("x");
  await settleX(page, log, 2);
  assert.equal((await titles(page)).length, 3, "a reply was shown");
  await act("accounts");
  await page.fill("#hide input", "dune, marvel");
  await page.click("#hide button");
  await act("scores");
  await act("replies");
  await act("back");
  const all = await titles(page);
  assert.deepEqual(all, [
    "@you maybe",
    "Hidden, may be a spoiler. Tap to read.",
    "Hidden, may be a spoiler. Tap to read.",
    "Training at 6:45 pm",
  ]);
  assert.doesNotMatch(await page.innerText("#posts"), /Dune|Lens/);
  await act("open:1");
  assert.match(await page.innerText("#body"), /Full time in Lens/);
  assert.deepEqual(log.errors, []);
});
test("X's short links become one button, not part of the words", async (t) => {
  const { page, log, go, act } = await atom(t, {
    store: pair,
    x: (n) =>
      says(n, 1, {
        text: "All goals https://t.co/HxxryOI0pE here",
        images: ["https://pbs.twimg.com/media/A.jpg"],
      }),
  });
  await go("x");
  await settleX(page, log, 2);
  assert.equal((await titles(page))[0], "All goals here");
  await act("open:0");
  assert.doesNotMatch(await page.innerText("#body"), /t\.co/);
  assert.equal(
    await page.locator('.story a:text("Link")').getAttribute("href"),
    "https://t.co/HxxryOI0pE",
  );
});
test("X accounts and categories can be changed", async (t) => {
  const { page, log, go, act } = await atom(t, {
    store: pair,
    x: (n) => says(n, 1),
  });
  await go("x");
  await settleX(page, log, 2);
  await act("accounts");
  const add = async (text) => {
    await page.fill("#add input", text);
    await page.click("#add button");
  };
  await add("Cooking");
  await add(
    "@chef, https://x.com/baker?s=20 @bad/one https://x.com/a/status/20",
  );
  assert.match(
    await page.innerText("#msg"),
    /Not accounts: @bad\/one, https:\/\/x\.com\/a\/status\/20/,
  );
  await act("remove:chef");
  await add("just @ <b>");
  assert.equal(await page.locator("#posts b").count(), 0);
  await act("back");
  await settleX(page, log, 3);
  assert.equal(log.x[2], "baker");
  assert.match(await page.innerText("#tabs"), /Cooking/);
  // Tapping a name shows that account, and Back returns to the feed.
  await act("tab:Cooking");
  await act("open:0");
  await act("who:baker");
  assert.match(await page.innerText("#posts"), /About baker/);
  await act("back");
  assert.match(await page.innerText("#tabs .active"), /Cooking/);
  assert.deepEqual(log.errors, []);
});
test("X starts with its own topics and keeps accounts saved earlier", async (t) => {
  const { page, log, go } = await atom(t, {
    store: {
      ...unlocked,
      ...list("x", "https://x.com/older", "https://x.com/a/status/20"),
    },
    x: (n) => says(n, 1),
  });
  await go("x");
  assert.equal(
    (await page.innerText("#tabs div")).split(/\s+/).join(" "),
    "All Yours Football PSG Apple Tesla Tech Gaming Movies News",
  );
  await page.waitForSelector("#posts .line");
  assert.equal(log.x[0], "older");
  assert.deepEqual(log.errors, []);
});
test("X without the code, offline or in Data Saver asks for nothing", async (t) => {
  const locked = await atom(t, {
    store: { "x.groups": pair["x.groups"] },
    x: (n) => says(n),
  });
  await locked.go("x");
  await locked.page.clock.runFor(5000);
  assert.equal(locked.log.x.length, 0);
  assert.match(await locked.page.innerText("#info"), /access code/);
  const saver = await atom(t, {
    store: { ...pair, mode: '"Data Saver"' },
    x: (n) => says(n, 1, { images: ["https://pbs.twimg.com/media/A.jpg"] }),
  });
  await saver.go("x");
  await saver.page.clock.runFor(5000);
  assert.equal(saver.log.x.length, 0);
  await saver.act("refresh");
  await settleX(saver.page, saver.log, 2);
  await saver.act("open:0");
  assert.equal(saver.log.social.length, 0);
  await saver.act("photo:0");
  await saver.page.waitForTimeout(100);
  assert.equal(saver.log.social.length, 1);
});
test("X shows one row of words and headlines, nothing else", async (t) => {
  const { page, log, go } = await atom(t, { store: pair, x: (n) => says(n) });
  await go("x");
  await settleX(page, log, 2);
  const { first, rows } = await page.evaluate(() => ({
    first: document.querySelector("main .line").offsetTop,
    rows: new Set(
      Array.from(document.querySelectorAll("main .bar *"))
        .filter((e) => e.offsetParent && /^(A|BUTTON)$/.test(e.tagName))
        .map((e) => e.getBoundingClientRect().top),
    ).size,
  }));
  assert.equal(rows, 1);
  assert.ok(first < 240, String(first));
  assert.equal(await page.locator("#options").isVisible(), false);
  assert.equal(await page.locator("#info").isVisible(), false);
});
test("X tries locked accounts again on Refresh, once the token is added", async (t) => {
  let token = false;
  const { page, log, go, act } = await atom(t, {
    store: pair,
    x: (n) => (n === "gur" && !token ? { status: 424 } : says(n)),
  });
  await go("x");
  await settleX(page, log, 2);
  assert.match(await page.innerText("#info"), /Needs the Open RSS token: @gur/);
  token = true;
  await act("refresh");
  await settleX(page, log, 3);
  assert.equal(log.x[2], "gur");
  assert.equal((await titles(page))[0], "gur says 0");
  assert.equal(await page.locator("#info").isVisible(), false);
});

test("X says when the token is missing, asks once, and starts when it is there", async (t) => {
  let token = false;
  const { page, log, go, act } = await atom(t, {
    // A wait from before the token must not hold it back.
    store: { ...pair, "x.wait": String(noon + 9e9) },
    x: (n) => (token ? says(n) : { status: 424, setup: true }),
  });
  await go("x");
  await settleX(page, log, 1);
  await page.clock.runFor(5000);
  assert.equal(log.x.length, 1);
  assert.match(await page.innerText("#info"), /Add the Open RSS token/);
  token = true;
  await act("refresh");
  await settleX(page, log, 3);
  assert.equal((await titles(page)).length, 8);
  assert.equal(await page.locator("#info").isVisible(), false);
});

// One Weir answer: n posts from each account asked for, newest first.
const finds = (q, n = 2, more) => ({
  found: Object.fromEntries(
    q.from.split(",").map((by) => [
      by,
      {
        name: by + " Name",
        posts: Array.from({ length: n }, (_, k) => said(by, k, more)),
      },
    ]),
  ),
  at: noon + 1e7,
  use: {
    text: "Weir credits this month: 83 of 2,000",
    resets: Date.parse("2027-02-01"),
  },
});
const idle = async (page, log, n) => {
  for (let i = 0; i < 80 && log.weir.length < n; i++) {
    await page.clock.runFor(500);
    await page.waitForTimeout(10);
  }
  assert.equal(log.weir.length, n);
  await page.waitForFunction(
    () =>
      !/^(Loading|Weir is busy)/.test(
        document.querySelector("#info").textContent,
      ),
  );
};
test("X fills several accounts with one Weir search, then asks only for newer posts", async (t) => {
  const { page, log, go, act } = await atom(t, {
    store: pair,
    weir: (q, call) =>
      call === 1
        ? finds(q)
        : {
            ...finds(q, 1),
            found: {
              PSG_English: { posts: [] },
              gur: {
                posts: [
                  {
                    ...said("gur", 0),
                    id: "99",
                    date: noon + hour,
                    text: "Brand new",
                  },
                  said("gur", 0),
                ],
              },
            },
          },
    x: (n) => says(n),
  });
  await go("x");
  await idle(page, log, 1);
  assert.deepEqual(log.weir, [{ from: "PSG_English,gur", since: "0" }]);
  assert.equal((await titles(page)).length, 4);
  assert.equal(await page.locator("#info").isVisible(), false);
  // Another look within the half hour costs nothing.
  await act("tab:Apple");
  await go("home");
  await go("x");
  await page.clock.runFor(5000);
  assert.equal(log.weir.length, 1);
  await go("home");
  await page.clock.fastForward(1900000);
  await go("x");
  await idle(page, log, 2);
  assert.equal(log.weir[1].since, String(noon + 1e7));
  // The post already here is not shown twice, and the older ones stay.
  assert.deepEqual(await titles(page), [
    "Brand new",
    "gur says 0",
    "PSG_English says 0",
    "gur says 1",
    "PSG_English says 1",
  ]);
  assert.equal(log.x.length, 0, "Open RSS was asked without need");
  await page.click('[data-act="wide"]');
  const more = await page.innerText("#options");
  assert.match(more, /Weir credits this month: 83 of 2,000/);
  assert.match(more, /Posts by Weir/);
  await act("refresh");
  await idle(page, log, 2);
  assert.match(await page.innerText("#info"), /Up to date/);
  assert.deepEqual(log.errors, []);
});
test("X says nothing odd when a tab with no accounts is refreshed", async (t) => {
  const { page, log, go, act } = await atom(t, {
    store: { ...unlocked, "x.groups": JSON.stringify({ Empty: [] }) },
  });
  await go("x");
  await act("refresh");
  await page.waitForTimeout(100);
  assert.doesNotMatch(await page.innerText("main"), /Invalid|nothing newer/);
  assert.match(await page.innerText("#posts"), /Add an account/);
  assert.equal(log.weir.length, 0);
});
test("X asks again for the accounts a busy one pushed out", async (t) => {
  const { page, log, go } = await atom(t, {
    store: {
      ...unlocked,
      "x.groups": JSON.stringify({ A: ["IGN", "gur", "quiet"] }),
    },
    weir: (q, call) =>
      call === 1
        ? finds({ from: "IGN" }, 8)
        : { ...finds(q), ...finds({ from: "gur,quiet" }) },
  });
  await go("x");
  await idle(page, log, 2);
  await page.clock.runFor(5000);
  assert.deepEqual(
    log.weir.map((q) => q.from),
    ["IGN,gur,quiet", "gur,quiet"],
  );
  assert.equal((await titles(page)).filter((s) => /^gur/.test(s)).length, 2);
  assert.deepEqual(log.errors, []);
});
test("X turns to Open RSS when Weir cannot answer", async (t) => {
  const { page, log, go } = await atom(t, {
    store: pair,
    weir: () => ({ status: 502 }),
    x: (n) => says(n),
  });
  await go("x");
  await settleX(page, log, 2);
  assert.equal(log.weir.length, 1);
  assert.equal((await titles(page)).length, 8);
  await page.click('[data-act="wide"]');
  assert.match(
    await page.innerText("#options"),
    /Posts by Weir ↗\s*and Open RSS ↗/,
  );
  assert.deepEqual(log.errors, []);
});
test("X waits out a busy Weir a few times before it turns away", async (t) => {
  const { page, log, go } = await atom(t, {
    store: pair,
    weir: (q, call) => (call < 3 ? { status: 429, wait: 4 } : finds(q)),
    x: (n) => says(n),
  });
  await go("x");
  await idle(page, log, 3);
  assert.equal(log.x.length, 0);
  assert.equal((await titles(page)).length, 4);
  assert.deepEqual(log.errors, []);
});
test("X stops at the day's share of free credits, and says when more come", async (t) => {
  let spent = false;
  const { page, log, go, act } = await atom(t, {
    store: pair,
    weir: (q) => (spent ? { status: 402, wait: 36000 } : finds(q)),
    x: () => ({ status: 429, wait: 3600 }),
  });
  await go("x");
  await idle(page, log, 1);
  spent = true;
  await page.clock.fastForward(1900000);
  await act("refresh");
  await idle(page, log, 2);
  assert.match(
    await page.innerText("#info"),
    /Today’s free credits are used\. More after .*(am|pm)/,
  );
  assert.equal((await titles(page)).length, 4, "saved posts were lost");
  // Neither Refresh nor a reload asks again before then.
  await act("refresh");
  await page.reload();
  await page.waitForSelector("#posts .line");
  await page.clock.runFor(5000);
  assert.equal(log.weir.length, 2);
  assert.deepEqual(log.errors, []);
});
test("X says when its Weir key has run out", async (t) => {
  const { page, log, go } = await atom(t, {
    store: pair,
    weir: () => ({ status: 424, why: 3 }),
    x: () => ({ status: 429, wait: 3600 }),
  });
  await go("x");
  await settleX(page, log, 1);
  assert.match(await page.innerText("#info"), /needs a new Weir key/);
});
test("an X video waits behind its picture, with the quoted post as text", async (t) => {
  const poster = "https://pbs.twimg.com/amplify_video_thumb/1/img/a.jpg";
  const { page, log, go, act } = await atom(t, {
    store: pair,
    weir: (q) =>
      finds(q, 1, {
        video: "Video · 1:19",
        images: [poster],
        quote: { by: "robotaxi", text: "The <b>future</b>" },
        out: "https://youtu.be/abc?si=1",
      }),
    social: (url) =>
      /pbs\.twimg/.test(url)
        ? '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'
        : "post",
  });
  await go("x");
  await idle(page, log, 1);
  assert.match(await page.innerText("#posts .line"), /Video · 1:19/);
  assert.equal(log.social.length, 0);
  await act("open:0");
  await page.waitForTimeout(100);
  assert.deepEqual(log.social, [poster + "?name=small"]);
  assert.match(await page.innerText("#body"), /@robotaxi: The <b>future<\/b>/);
  assert.equal(
    await page.locator('.story a:text("Link")').getAttribute("href"),
    "https://youtu.be/abc?si=1",
  );
  assert.equal(await page.innerText('button[data-act="full"]'), "Watch video");
  // The picture plays it too, as anyone would expect.
  await page.click("#body img");
  assert.match(
    await page.getAttribute("#body iframe", "src"),
    /platform\.twitter\.com\/embed\/Tweet\.html/,
  );
  assert.deepEqual(log.errors, []);
});
test("X starts with DiscussingFilm, and without accounts that post too often", async (t) => {
  const { page, log, go } = await atom(t, {
    store: unlocked,
    weir: (q) => finds(q, 1),
  });
  await go("x");
  await idle(page, log, 2);
  const asked = log.weir.flatMap((q) => q.from.split(","));
  assert.ok(asked.includes("DiscussingFilm"));
  // Left out on purpose.
  assert.ok(!asked.includes("verge") && !asked.includes("IGN"));
  assert.equal(asked.length, 13);
});
